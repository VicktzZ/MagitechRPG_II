/**
 * A física da sinuca: bolas iguais, atrito constante, tabelas e seis caçapas. Pura e sem sorteio: a mesma tacada dá o mesmo
 * resultado, então o servidor decide e o navegador repete a conta para animar. A mesa mede 200 × 100.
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

function bounce(ball: Moving): void {
    if (ball.x < BALL_RADIUS || ball.x > TABLE_WIDTH - BALL_RADIUS) {
        ball.x = Math.min(Math.max(ball.x, BALL_RADIUS), TABLE_WIDTH - BALL_RADIUS)
        ball.vx *= -WALL_BOUNCE
    }
    if (ball.y < BALL_RADIUS || ball.y > TABLE_HEIGHT - BALL_RADIUS) {
        ball.y = Math.min(Math.max(ball.y, BALL_RADIUS), TABLE_HEIGHT - BALL_RADIUS)
        ball.vy *= -WALL_BOUNCE
    }
}

const inPocket = (ball: Ball): boolean => POCKETS.some(([x, y]) => (ball.x - x) ** 2 + (ball.y - y) ** 2 < POCKET_RADIUS ** 2)

const stopped = (ball: Moving): boolean => ball.pocketed || (ball.vx === 0 && ball.vy === 0)

/** As bolas no instante da tacada: só a branca anda */
const launch = (balls: readonly Ball[], angle: number, power: number): Moving[] =>
    balls.map(ball => ({
        ...ball,
        vx: ball.id === 0 ? Math.cos(angle) * power * MAX_SPEED : 0,
        vy: ball.id === 0 ? Math.sin(angle) * power * MAX_SPEED : 0
    }))

/**
 * Anda passo a passo até todas as bolas pararem (ou `after` pedir para parar), mudando `moving`. A cada passo entrega as batidas
 * entre bolas; devolve quem caiu, na ordem.
 */
function run(moving: Moving[], after: (step: number, hits: ReadonlyArray<readonly [Moving, Moving]>) => boolean): number[] {
    const pocketed: number[] = []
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
        for (const ball of onTable) {
            if (inPocket(ball)) {
                ball.pocketed = true
                ball.vx = 0
                ball.vy = 0
                pocketed.push(ball.id)
            } else bounce(ball)
        }
        if (after(step, hits)) break
    }
    return pocketed
}

/** Bate na branca com o ângulo (radianos) e a força (0 a 1) e roda até tudo parar */
export function simulateShot(balls: readonly Ball[], angle: number, power: number, record = false): ShotResult {
    const moving = launch(balls, angle, power)
    const frames: Ball[][] = []
    const pocketed = run(moving, step => {
        if (record && step % STEPS_PER_FRAME === 0) frames.push(moving.map(still))
        return false
    })
    const result = moving.map(still)
    if (record) frames.push(result)
    return { balls: result, pocketed, frames }
}

export interface Point {
    x: number
    y: number
}

export interface Prediction {
    /** O caminho da branca */
    cue: Point[]
    /** A primeira bola que ela toca e o caminho que essa bola faz */
    target: { id: number; path: Point[] } | null
}

const at = ({ x, y }: Moving): Point => ({ x, y })

/**
 * A mira: o caminho da branca, com os ricochetes, e o da primeira bola em que ela encostar, na mesma física da tacada. Cada
 * caminho termina quando a bola para, cai ou encosta em outra de novo: o que vem depois da segunda batida não se mostra.
 */
export function predictShot(balls: readonly Ball[], angle: number, power: number): Prediction {
    const moving = launch(balls, angle, power)
    const cue = moving.find(ball => ball.id === 0 && !ball.pocketed)
    if (!cue) return { cue: [], target: null }
    const path = [at(cue)]
    let target: { ball: Moving; path: Point[]; open: boolean } | null = null
    let open = true

    run(moving, (_, hits) => {
        if (open) path.push(at(cue))
        if (target?.open) target.path.push(at(target.ball))
        for (const [one, other] of hits) {
            const withCue = one === cue || other === cue
            if (!target) {
                if (withCue) {
                    const ball = one === cue ? other : one
                    // até aqui ela estava parada: o caminho sai de onde estava, antes do empurrão que desfaz a sobreposição
                    const rest = balls.find(item => item.id === ball.id)!
                    target = { ball, path: [{ x: rest.x, y: rest.y }, at(ball)], open: true }
                }
                continue
            }
            if (withCue) open = false
            if (one === target.ball || other === target.ball) target.open = false
        }
        open &&= !stopped(cue)
        if (target) target.open &&= !stopped(target.ball)
        return !open && !target?.open
    })

    const hit = target as { ball: Moving; path: Point[] } | null
    return { cue: path, target: hit ? { id: hit.ball.id, path: hit.path } : null }
}
