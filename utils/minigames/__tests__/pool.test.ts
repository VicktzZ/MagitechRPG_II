/** Sinuca: a física da tacada (caçapas, tabelas, batidas) e as regras da partida */
import { applyPoolShot, removePoolSeat, skipPoolTurn, startPool, type PoolMatch } from '../pool'
import { BALL_RADIUS, simulateShot, TABLE_HEIGHT, TABLE_WIDTH, type Ball } from '../poolPhysics'

const ball = (id: number, x: number, y: number): Ball => ({ id, x, y, pocketed: false })
const find = (balls: readonly Ball[], id: number) => balls.find(item => item.id === id)!
const angleTo = (from: Ball, x: number, y: number) => Math.atan2(y - from.y, x - from.x)
const players = [
    { id: 'ana', name: 'Aria' },
    { id: 'bia', name: 'Borin' }
]

describe('simulateShot', () => {
    it('a branca mirada na caçapa cai nela', () => {
        const cue = ball(0, 40, 40)
        const result = simulateShot([cue], angleTo(cue, 0, 0), 0.5)
        expect(result.pocketed).toEqual([0])
        expect(find(result.balls, 0).pocketed).toBe(true)
    })

    it('a batida de frente leva a bola para a caçapa', () => {
        const cue = ball(0, 100, 50)
        const result = simulateShot([cue, ball(1, 150, 75)], angleTo(cue, 150, 75), 0.6)
        expect(result.pocketed).toEqual([1])
    })

    it('bate na tabela e nunca sai da mesa; o último quadro é o resultado', () => {
        const result = simulateShot([ball(0, 50, 30)], 0.7, 1, true)
        expect(result.frames.length).toBeGreaterThan(10)
        for (const item of result.frames.flat().filter(one => !one.pocketed)) {
            expect(item.x).toBeGreaterThanOrEqual(BALL_RADIUS)
            expect(item.x).toBeLessThanOrEqual(TABLE_WIDTH - BALL_RADIUS)
            expect(item.y).toBeGreaterThanOrEqual(BALL_RADIUS)
            expect(item.y).toBeLessThanOrEqual(TABLE_HEIGHT - BALL_RADIUS)
        }
        expect(result.frames[result.frames.length - 1]).toEqual(result.balls)
    })

    it('é a mesma conta toda vez e não muda as bolas recebidas', () => {
        const balls = startPool('m', players, () => 0).table.balls
        const copy = JSON.parse(JSON.stringify(balls))
        expect(simulateShot(balls, 0.02, 1)).toEqual(simulateShot(balls, 0.02, 1))
        expect(balls).toEqual(copy)
    })

    it('a tacada de abertura espalha as bolas sem as sobrepor', () => {
        const balls = startPool('m', players, () => 0).table.balls
        const after = simulateShot(balls, 0, 1).balls.filter(item => !item.pocketed)
        expect(find(after, 1).x).not.toBe(find(balls, 1).x)
        for (const [index, one] of after.entries()) {
            for (const other of after.slice(index + 1)) expect(Math.hypot(one.x - other.x, one.y - other.y)).toBeGreaterThan(BALL_RADIUS * 1.9)
        }
    })
})

const start = (balls?: Ball[]): PoolMatch => {
    const match = startPool('m1', players, () => 0)
    return balls ? { ...match, table: { ...match.table, balls } } : match
}
const shootAt = (match: PoolMatch, id: string, x: number, y: number, power = 0.6) =>
    applyPoolShot(match, id, { type: 'shoot', angle: angleTo(find(match.table.balls, 0), x, y), power })

describe('partida de sinuca', () => {
    it('é de dois, com a branca e sete bolas', () => {
        expect(() => startPool('m', [players[0]!], () => 0)).toThrow('2 jogadores')
        const match = start()
        expect(match.table.balls.map(item => item.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
        expect(match.table).toMatchObject({ status: 'playing', turnId: 'ana', version: 1, last: null })
    })

    it('quem encaçapa marca ponto e joga de novo', () => {
        const match = start([ball(0, 100, 50), ball(1, 150, 75), ball(2, 30, 80)])
        const next = shootAt(match, 'ana', 150, 75)
        expect(next.table.seats[0]!.score).toBe(1)
        expect(next.table.turnId).toBe('ana')
        expect(next.table.last).toMatchObject({ seatId: 'ana', pocketed: [1], foul: false })
        expect(next.table.last!.from).toEqual(match.table.balls)
    })

    it('quem erra passa a vez', () => {
        const next = applyPoolShot(start([ball(0, 100, 50), ball(1, 150, 75)]), 'ana', { type: 'shoot', angle: Math.PI / 2, power: 0.05 })
        expect(next.table).toMatchObject({ turnId: 'bia', version: 2 })
    })

    it('branca na caçapa é falta: ela volta e a vez passa', () => {
        const next = shootAt(start([ball(0, 40, 40), ball(1, 150, 75)]), 'ana', 0, 0)
        expect(next.table.last).toMatchObject({ foul: true, pocketed: [] })
        expect(find(next.table.balls, 0).pocketed).toBe(false)
        expect(next.table.turnId).toBe('bia')
    })

    it('acabadas as bolas, vence quem tem mais pontos', () => {
        const next = shootAt(start([ball(0, 100, 50), ball(1, 150, 75)]), 'ana', 150, 75)
        expect(next.table).toMatchObject({ status: 'finished', winnerId: 'ana' })
        expect(() => shootAt(next, 'ana', 0, 0)).toThrow('terminou')
    })

    it('só joga quem tem a vez, com mira e força válidas', () => {
        expect(() => shootAt(start(), 'bia', 0, 0)).toThrow('Não é a sua vez')
        expect(() => shootAt(start(), 'ana', 0, 0, 2)).toThrow('Força')
        expect(() => applyPoolShot(start(), 'ana', { type: 'shoot', angle: Number.NaN, power: 0.5 })).toThrow('Mira')
    })

    it('quem sai perde; pular passa a vez', () => {
        // sem `last`: o navegador não repete a tacada anterior
        expect(removePoolSeat(start(), 'ana').table).toMatchObject({ status: 'finished', winnerId: 'bia', last: null })
        const shot = applyPoolShot(start(), 'ana', { type: 'shoot', angle: Math.PI / 2, power: 0.05 })
        expect(removePoolSeat(shot, 'ana').table.last).toBeNull()
        expect(skipPoolTurn(start()).table.turnId).toBe('bia')
        expect(() => removePoolSeat(start(), 'zeca')).toThrow('não está na mesa')
    })
})
