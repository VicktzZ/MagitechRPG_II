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

function collide(one: Moving, other: Moving): void {
    const dx = other.x - one.x
    const dy = other.y - one.y
    const distance = Math.sqrt(dx * dx + dy * dy)
    if (distance === 0 || distance >= BALL_RADIUS * 2) return
    const nx = dx / distance
    const ny = dy / distance

    const overlap = BALL_RADIUS * 2 - distance
    one.x -= (nx * overlap) / 2
    one.y -= (ny * overlap) / 2
    other.x += (nx * overlap) / 2
    other.y += (ny * overlap) / 2

    const closing = (one.vx - other.vx) * nx + (one.vy - other.vy) * ny
    if (closing <= 0) return
    const impulse = (closing * (1 + BALL_BOUNCE)) / 2
    one.vx -= impulse * nx
    one.vy -= impulse * ny
    other.vx += impulse * nx
    other.vy += impulse * ny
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

/** Bate na branca com o ângulo (radianos) e a força (0 a 1) e roda até tudo parar */
export function simulateShot(balls: readonly Ball[], angle: number, power: number, record = false): ShotResult {
    const moving: Moving[] = balls.map(ball => ({
        ...ball,
        vx: ball.id === 0 ? Math.cos(angle) * power * MAX_SPEED : 0,
        vy: ball.id === 0 ? Math.sin(angle) * power * MAX_SPEED : 0
    }))
    const pocketed: number[] = []
    const frames: Ball[][] = []

    for (let step = 0; step < MAX_STEPS; step++) {
        const onTable = moving.filter(ball => !ball.pocketed)
        if (onTable.every(ball => ball.vx === 0 && ball.vy === 0)) break
        onTable.forEach(advance)
        onTable.forEach((one, index) => {
            for (const other of onTable.slice(index + 1)) collide(one, other)
        })
        for (const ball of onTable) {
            if (inPocket(ball)) {
                ball.pocketed = true
                ball.vx = 0
                ball.vy = 0
                pocketed.push(ball.id)
            } else bounce(ball)
        }
        if (record && step % STEPS_PER_FRAME === 0) frames.push(moving.map(still))
    }

    const result = moving.map(still)
    if (record) frames.push(result)
    return { balls: result, pocketed, frames }
}
