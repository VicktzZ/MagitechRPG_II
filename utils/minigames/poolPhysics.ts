/**
 * A física do 8 Ball Pool: bolas iguais, atrito constante, tabelas e seis caçapas. Pura e sem sorteio: a mesma tacada dá o mesmo
 * resultado, então o servidor decide e o navegador repete a conta para animar. A mesa mede 200 × 100. Além de onde as bolas
 * param, a tacada diz o que as regras precisam: a primeira bola que a branca tocou, quem bateu na tabela e em qual caçapa
 * cada bola caiu.
 */

export const TABLE_WIDTH = 200
export const TABLE_HEIGHT = 100
export const BALL_RADIUS = 2.5
export const POCKET_RADIUS = 5
export const POCKETS: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [TABLE_WIDTH / 2, 0],
    [TABLE_WIDTH, 0],
    [0, TABLE_HEIGHT],
    [TABLE_WIDTH / 2, TABLE_HEIGHT],
    [TABLE_WIDTH, TABLE_HEIGHT]
]

/** Velocidade da branca com força 1 */
const MAX_SPEED = 300
/**
 * A abertura bate mais forte (medido em 120 aberturas com força total: a 300 só 4% valiam, a 600 são 93%, com 0,6 bola
 * encaçapada em média): 15 bolas juntas dividem a pancada e, na velocidade das tacadas comuns, quase nenhuma chega à tabela
 */
export const BREAK_SPEED = 600
const FRICTION = 70
const WALL_BOUNCE = 0.85
const BALL_BOUNCE = 0.95
/** A branca vem rolando: depois de uma batida o giro lhe devolve esta parte do que andava (2/7, a bola em rolamento puro) */
const CUE_FOLLOW = 2 / 7
// passo pequeno o bastante para a bola mais rápida não atravessar outra
const STEP = 1 / 240
const MAX_STEPS = 240 * 20
/** Um quadro da animação a cada tantos passos (60 por segundo) */
const STEPS_PER_FRAME = 4

export interface Ball {
    /** 0 é a branca */
    id: number
    x: number
    y: number
    pocketed: boolean
}

interface Moving extends Ball {
    vx: number
    vy: number
}

export interface ShotResult {
    balls: Ball[]
    /** Quem caiu, na ordem */
    pocketed: number[]
    /** Em qual caçapa (índice de `POCKETS`) caiu cada uma de `pocketed`, na mesma ordem */
    pockets: number[]
    /** A primeira bola em que a branca bateu; `null` se ela não tocou em nenhuma */
    firstHit: number | null
    /** As bolas (sem a branca) que bateram numa tabela, sem repetir */
    railed: number[]
    /** Alguma bola, a branca inclusive, bateu numa tabela depois de a branca tocar em outra */
    railAfterContact: boolean
    /** As posições ao longo da tacada, só quando pedidas */
    frames: Ball[][]
}

const still = ({ id, x, y, pocketed }: Moving): Ball => ({ id, x, y, pocketed })

/** Separa duas bolas que se tocam e troca a velocidade entre elas; `true` se houve batida */
function collide(one: Moving, other: Moving): boolean {
    const dx = other.x - one.x
    const dy = other.y - one.y
    const distance = Math.sqrt(dx * dx + dy * dy)
    if (distance === 0 || distance >= BALL_RADIUS * 2) return false
    const nx = dx / distance
    const ny = dy / distance

    const overlap = BALL_RADIUS * 2 - distance
    one.x -= (nx * overlap) / 2
    one.y -= (ny * overlap) / 2
    other.x += (nx * overlap) / 2
    other.y += (ny * overlap) / 2

    const closing = (one.vx - other.vx) * nx + (one.vy - other.vy) * ny
    if (closing <= 0) return false
    const cue = [one, other].find(ball => ball.id === 0)
    const rolling = cue ? { vx: cue.vx, vy: cue.vy } : null
    const impulse = (closing * (1 + BALL_BOUNCE)) / 2
    one.vx -= impulse * nx
    one.vy -= impulse * ny
    other.vx += impulse * nx
    other.vy += impulse * ny
    if (cue && rolling) {
        cue.vx += (rolling.vx - cue.vx) * CUE_FOLLOW
        cue.vy += (rolling.vy - cue.vy) * CUE_FOLLOW
    }
    return true
}

function advance(ball: Moving): void {
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy)
    if (speed === 0) return
    const slower = Math.max(speed - FRICTION * STEP, 0) / speed
    ball.vx *= slower
    ball.vy *= slower
    ball.x += ball.vx * STEP
    ball.y += ball.vy * STEP
}

/** Devolve a bola para dentro da mesa; `true` se ela bateu numa tabela */
function bounce(ball: Moving): boolean {
    const offX = ball.x < BALL_RADIUS || ball.x > TABLE_WIDTH - BALL_RADIUS
    const offY = ball.y < BALL_RADIUS || ball.y > TABLE_HEIGHT - BALL_RADIUS
    if (offX) {
        ball.x = Math.min(Math.max(ball.x, BALL_RADIUS), TABLE_WIDTH - BALL_RADIUS)
        ball.vx *= -WALL_BOUNCE
    }
    if (offY) {
        ball.y = Math.min(Math.max(ball.y, BALL_RADIUS), TABLE_HEIGHT - BALL_RADIUS)
        ball.vy *= -WALL_BOUNCE
    }
    return offX || offY
}

/** O índice da caçapa em que a bola está; -1 se não está em nenhuma */
const pocketAt = (ball: Ball): number => POCKETS.findIndex(([x, y]) => (ball.x - x) ** 2 + (ball.y - y) ** 2 < POCKET_RADIUS ** 2)

const stopped = (ball: Moving): boolean => ball.pocketed || (ball.vx === 0 && ball.vy === 0)

/** As bolas no instante da tacada: só a branca anda */
const launch = (balls: readonly Ball[], angle: number, power: number, speed: number): Moving[] =>
    balls.map(ball => ({
        ...ball,
        vx: ball.id === 0 ? Math.cos(angle) * power * speed : 0,
        vy: ball.id === 0 ? Math.sin(angle) * power * speed : 0
    }))

/**
 * Anda passo a passo até todas as bolas pararem (ou `after` pedir para parar), mudando `moving`. A cada passo entrega as batidas
 * entre bolas e quem bateu numa tabela; devolve quem caiu, na ordem, e em qual caçapa.
 */
function run(
    moving: Moving[],
    after: (step: number, hits: ReadonlyArray<readonly [Moving, Moving]>, railed: readonly Moving[]) => boolean
): { pocketed: number[]; pockets: number[] } {
    const pocketed: number[] = []
    const pockets: number[] = []
    for (let step = 0; step < MAX_STEPS; step++) {
        const onTable = moving.filter(ball => !ball.pocketed)
        if (onTable.every(stopped)) break
        onTable.forEach(advance)
        const hits: Array<[Moving, Moving]> = []
        onTable.forEach((one, index) => {
            for (const other of onTable.slice(index + 1)) {
                if (collide(one, other)) hits.push([one, other])
            }
        })
        const railed: Moving[] = []
        for (const ball of onTable) {
            const pocket = pocketAt(ball)
            if (pocket >= 0) {
                ball.pocketed = true
                ball.vx = 0
                ball.vy = 0
                pocketed.push(ball.id)
                pockets.push(pocket)
            } else if (bounce(ball)) railed.push(ball)
        }
        if (after(step, hits, railed)) break
    }
    return { pocketed, pockets }
}

/** Bate na branca com o ângulo (radianos) e a força (0 a 1) e roda até tudo parar */
export function simulateShot(balls: readonly Ball[], angle: number, power: number, record = false, speed = MAX_SPEED): ShotResult {
    const moving = launch(balls, angle, power, speed)
    const frames: Ball[][] = []
    let firstHit: number | null = null
    let railAfterContact = false
    const railed = new Set<number>()
    const { pocketed, pockets } = run(moving, (step, hits, rails) => {
        for (const [one, other] of hits) {
            if (firstHit === null && (one.id === 0 || other.id === 0)) firstHit = one.id === 0 ? other.id : one.id
        }
        for (const ball of rails) {
            if (ball.id !== 0) railed.add(ball.id)
            if (firstHit !== null) railAfterContact = true
        }
        if (record && step % STEPS_PER_FRAME === 0) frames.push(moving.map(still))
        return false
    })
    const result = moving.map(still)
    if (record) frames.push(result)
    return { balls: result, pocketed, pockets, firstHit, railed: [...railed], railAfterContact, frames }
}

export interface Point {
    x: number
    y: number
}

export interface Prediction {
    /** O caminho da branca até a primeira batida, numa tabela ou numa bola */
    cue: Point[]
    /** Para onde a branca sai dessa batida; vazio se ela não bate em nada ao alcance */
    after: Point[]
    /** A bola em que ela bate primeiro, sem passar por tabela, e o caminho que essa bola faz */
    target: { id: number; path: Point[] } | null
}

/** Até onde a mira enxerga, em unidades da mesa: curta de propósito, senão a tacada fica fácil demais */
export const CUE_PREVIEW = 80
export const CUE_AFTER_PREVIEW = 8
export const TARGET_PREVIEW = 45

const at = ({ x, y }: Moving): Point => ({ x, y })

/** Um caminho que ainda pode crescer `left` unidades; com zero está encerrado */
interface Trace {
    path: Point[]
    left: number
}

function extend(trace: Trace, to: Point): void {
    if (!trace.left) return
    const from = trace.path[trace.path.length - 1]!
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    const part = length > trace.left ? trace.left / length : 1
    trace.path.push({ x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part })
    trace.left = Math.max(trace.left - length, 0)
}

/**
 * A mira, na mesma física da tacada. A branca é seguida até a primeira batida (tabela ou bola) e dali só um trecho curto, que diz
 * para onde ela sai. Quando a primeira batida é numa bola, o caminho dela vai até a tabela. Cada trecho termina também quando a
 * bola para, cai, bate de novo ou gasta o seu alcance; uma batida além do alcance da branca não aparece.
 */
export function predictShot(balls: readonly Ball[], angle: number, power: number, speed = MAX_SPEED): Prediction {
    const moving = launch(balls, angle, power, speed)
    const cue = moving.find(ball => ball.id === 0 && !ball.pocketed)
    if (!cue) return { cue: [], after: [], target: null }
    const white: Trace = { path: [at(cue)], left: CUE_PREVIEW }
    let after: Trace | null = null
    let target: (Trace & { ball: Moving }) | null = null

    run(moving, (_, hits, railed) => {
        extend(after ?? white, at(cue))
        if (target) extend(target, at(target.ball))
        let struck = railed.includes(cue)
        if (after && struck) after.left = 0
        for (const [one, other] of hits) {
            const withCue = one === cue || other === cue
            if (target && (one === target.ball || other === target.ball)) target.left = 0
            if (!withCue) continue
            if (after) after.left = 0
            else if (white.left) {
                struck = true
                if (target) continue
                const ball = one === cue ? other : one
                // até aqui ela estava parada: o caminho sai de onde estava, antes do empurrão que desfaz a sobreposição
                const rest = balls.find(item => item.id === ball.id)!
                target = { ball, path: [{ x: rest.x, y: rest.y }], left: TARGET_PREVIEW }
                extend(target, at(ball))
            }
        }
        if (!after && struck && white.left) {
            white.left = 0
            after = { path: [at(cue)], left: CUE_AFTER_PREVIEW }
        }
        if (stopped(cue)) {
            white.left = 0
            if (after) after.left = 0
        }
        if (target && (stopped(target.ball) || railed.includes(target.ball))) target.left = 0
        return !white.left && !after?.left && !target?.left
    })

    const tail = after as Trace | null
    const hit = target as (Trace & { ball: Moving }) | null
    return { cue: white.path, after: tail?.path ?? [], target: hit ? { id: hit.ball.id, path: hit.path } : null }
}
