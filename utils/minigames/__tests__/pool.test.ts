/** Sinuca: a física da tacada (caçapas, tabelas, batidas) e as regras da partida */
import { applyPoolShot, removePoolSeat, skipPoolTurn, startPool, teamOf, teamScore, type PoolMatch } from '../pool'
import { BALL_RADIUS, CUE_AFTER_PREVIEW, CUE_PREVIEW, predictShot, simulateShot, TABLE_HEIGHT, TABLE_WIDTH, TARGET_PREVIEW, type Ball } from '../poolPhysics'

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

    it('a branca segue em frente depois da batida, como bola que vem rolando', () => {
        const cue = ball(0, 100, 50)
        const result = simulateShot([cue, ball(1, 150, 75)], angleTo(cue, 150, 75), 0.8, true)
        expect(result.pocketed).toEqual([1])
        // bateu perto de (146, 73) e continua na mesma linha
        expect(find(result.balls, 0).x).toBeGreaterThan(160)
        // a tacada só acaba com tudo parado: a branca ainda anda depois de a outra cair
        const fell = result.frames.findIndex(frame => find(frame, 1).pocketed)
        expect(result.frames.length - fell).toBeGreaterThan(30)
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

describe('predictShot', () => {
    const last = (path: ReadonlyArray<{ x: number; y: number }>) => path[path.length - 1]!
    const near = (point: { x: number; y: number }, item: Ball) => {
        expect(point.x).toBeCloseTo(item.x, 6)
        expect(point.y).toBeCloseTo(item.y, 6)
    }

    it('sem bola no caminho, a trajetória da branca é a tacada inteira', () => {
        const balls = [ball(0, 50, 50), ball(1, 150, 90)]
        const guess = predictShot(balls, Math.PI, 0.2)
        expect(guess.target).toBeNull()
        expect(guess.cue[0]).toEqual({ x: 50, y: 50 })
        expect(guess.after).toEqual([])
        near(last(guess.cue), find(simulateShot(balls, Math.PI, 0.2).balls, 0))
    })

    const length = (path: ReadonlyArray<{ x: number; y: number }>) =>
        path.slice(1).reduce((total, point, index) => total + Math.hypot(point.x - path[index]!.x, point.y - path[index]!.y), 0)

    it('segue a branca até a primeira tabela e dali só mostra um traço curto de saída', () => {
        const guess = predictShot([ball(0, 170, 30)], 0.3, 1)
        expect(last(guess.cue).x).toBeCloseTo(TABLE_WIDTH - BALL_RADIUS, 6)
        expect(guess.after[0]).toEqual(last(guess.cue))
        expect(length(guess.after)).toBeCloseTo(CUE_AFTER_PREVIEW, 6)
        expect(last(guess.after).x).toBeLessThan(guess.after[0]!.x)
    })

    it('depois da tabela não mostra o caminho de nenhuma bola atingida', () => {
        const guess = predictShot([ball(0, 170, 30), ball(1, 190, 45)], 0.3, 1)
        expect(guess.target).toBeNull()
        expect(length(guess.after)).toBeLessThan(CUE_AFTER_PREVIEW)
    })

    it('numa batida fraca mostra a saída da branca e o caminho da bola atingida até onde cada uma para', () => {
        const balls = [ball(0, 60, 40), ball(1, 100, 52)]
        const angle = angleTo(balls[0]!, 100, 50)
        const guess = predictShot(balls, angle, 0.26)
        const shot = simulateShot(balls, angle, 0.26)
        expect(guess.target!.id).toBe(1)
        near(guess.target!.path[0]!, balls[1]!)
        near(last(guess.target!.path), find(shot.balls, 1))
        expect(guess.after[0]).toEqual(last(guess.cue))
        near(last(guess.after), find(shot.balls, 0))
    })

    it('mesmo com força total os traços são curtos: a saída da branca é o menor', () => {
        const guess = predictShot([ball(0, 40, 50), ball(1, 70, 50)], 0, 1)
        expect(CUE_AFTER_PREVIEW).toBeLessThan(TARGET_PREVIEW)
        expect(TARGET_PREVIEW).toBeLessThan(CUE_PREVIEW)
        expect(length(guess.cue)).toBeLessThan(26)
        expect(length(guess.after)).toBeCloseTo(CUE_AFTER_PREVIEW, 6)
        expect(length(guess.target!.path)).toBeCloseTo(TARGET_PREVIEW, 6)
    })

    it('não revela a batida em uma bola além do alcance da mira', () => {
        const guess = predictShot([ball(0, 20, 50), ball(1, 150, 50)], 0, 1)
        expect(guess.target).toBeNull()
        expect(guess.after).toEqual([])
        expect(last(guess.cue).x).toBeCloseTo(20 + CUE_PREVIEW, 6)
    })

    it('o caminho da bola atingida acaba na tabela, sem o ricochete', () => {
        const guess = predictShot([ball(0, 170, 50), ball(1, 185, 50)], 0, 1)
        const path = guess.target!.path
        expect(last(path).x).toBeCloseTo(TABLE_WIDTH - BALL_RADIUS, 6)
        expect(length(path)).toBeLessThan(TARGET_PREVIEW)
    })

    it('não mostra o que vem depois da segunda batida, nem uma terceira bola', () => {
        const balls = [ball(0, 40, 50), ball(1, 80, 50), ball(2, 110, 50)]
        const guess = predictShot(balls, 0, 0.8)
        expect(guess.target!.id).toBe(1)
        // a atingida para de ser desenhada ao encostar na bola 2
        expect(last(guess.target!.path).x).toBeLessThanOrEqual(110 - BALL_RADIUS * 2 + 0.5)
        expect(Object.keys(guess)).toEqual(['cue', 'after', 'target'])
        const free = predictShot(balls.slice(0, 2), 0, 0.8)
        expect(last(free.target!.path).x).toBeGreaterThan(last(guess.target!.path).x)
    })

    it('é a mesma física da tacada e não muda as bolas recebidas', () => {
        const balls = startPool('m', players, () => 0).table.balls
        const copy = JSON.parse(JSON.stringify(balls))
        predictShot(balls, 0.02, 1)
        expect(balls).toEqual(copy)
        expect(predictShot(balls.map(item => (item.id === 0 ? { ...item, pocketed: true } : item)), 0, 1)).toEqual({ cue: [], after: [], target: null })
    })
})

const start = (balls?: Ball[]): PoolMatch => {
    const match = startPool('m1', players, () => 0)
    return balls ? { ...match, table: { ...match.table, balls } } : match
}
const shootAt = (match: PoolMatch, id: string, x: number, y: number, power = 0.6) =>
    applyPoolShot(match, id, { type: 'shoot', angle: angleTo(find(match.table.balls, 0), x, y), power })

describe('sinuca em duplas', () => {
    // na ordem dos assentos: Aria e Caio contra Borin e Dana
    const four = [...players, { id: 'caio', name: 'Caio' }, { id: 'dana', name: 'Dana' }]
    const balls = [ball(0, 100, 50), ball(1, 150, 75), ball(2, 30, 80)]
    const start4 = (table: Ball[] = balls): PoolMatch => {
        const match = startPool('m4', [four[0]!, four[1]!, four[2]!, four[3]!], () => 0)
        return { ...match, table: { ...match.table, balls: table } }
    }
    const miss = (match: PoolMatch) => applyPoolShot(match, match.table.turnId, { type: 'shoot', angle: -Math.PI / 2, power: 0.05 })

    it('é de dois ou de quatro; três não joga', () => {
        expect(start4().table.seats).toHaveLength(4)
        expect(() => startPool('m', four.slice(0, 3), () => 0)).toThrow('duplas')
    })

    it('a vez alterna entre as duplas e roda os quatro', () => {
        let match = start4()
        const order = [match.table.turnId]
        for (let turn = 0; turn < 4; turn++) {
            match = miss(match)
            order.push(match.table.turnId)
        }
        expect(order).toEqual(['ana', 'bia', 'caio', 'dana', 'ana'])
    })

    it('vence a dupla com mais pontos somados, mesmo que o melhor jogador seja da outra', () => {
        const scored = start4([ball(0, 100, 50), ball(1, 150, 75)])
        const seats = scored.table.seats.map(seat => ({ ...seat, score: { ana: 0, bia: 3, caio: 3, dana: 0 }[seat.id] ?? 0 }))
        const done = shootAt({ ...scored, table: { ...scored.table, seats } }, 'ana', 150, 75, 0.5).table
        expect(done.status).toBe('finished')
        expect(teamScore(done, 0)).toBe(4)
        expect(teamScore(done, 1)).toBe(3)
        expect(teamOf(done, done.winnerId!)).toBe(0)
    })

    it('falta conta para a outra dupla', () => {
        const next = shootAt(start4([ball(0, 40, 40), ball(1, 150, 75)]), 'ana', 0, 0)
        expect(next.table.last!.foul).toBe(true)
        expect(next.table.turnId).toBe('bia')
    })

    it('quem sai deixa o parceiro com as duas vezes; a dupla inteira fora, a outra vence', () => {
        let match = removePoolSeat(start4(), 'bia')
        expect(match.table).toMatchObject({ status: 'playing', turnId: 'ana' })
        const order = []
        for (let turn = 0; turn < 4; turn++) {
            match = miss(match)
            order.push(match.table.turnId)
        }
        expect(order).toEqual(['dana', 'caio', 'dana', 'ana'])
        expect(() => removePoolSeat(match, 'bia')).toThrow('não está na mesa')
        const done = removePoolSeat(match, 'dana').table
        expect(done.status).toBe('finished')
        expect(teamOf(done, done.winnerId!)).toBe(0)
    })

    it('quem sai na própria vez passa a tacada ao parceiro; pular vai para a outra dupla', () => {
        expect(removePoolSeat(start4(), 'ana').table.turnId).toBe('caio')
        expect(skipPoolTurn(start4()).table.turnId).toBe('bia')
    })
})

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
