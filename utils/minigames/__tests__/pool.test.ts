/** Sinuca (8 Ball Pool): a física da tacada (caçapas, tabelas, batidas) e as regras da partida */
import { applyPoolShot, canPlaceCue, groupOf, removePoolSeat, skipPoolTurn, startPool, targetOf, teamOf, type PoolMatch, type PoolTable } from '../pool'
import { BALL_RADIUS, BREAK_SPEED, CUE_AFTER_PREVIEW, CUE_PREVIEW, predictShot, simulateShot, TABLE_HEIGHT, TABLE_WIDTH, TARGET_PREVIEW, type Ball } from '../poolPhysics'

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

describe('o que a tacada informa às regras', () => {
    it('diz a primeira bola tocada e a caçapa em que cada bola caiu', () => {
        const cue = ball(0, 100, 50)
        const shot = simulateShot([cue, ball(1, 150, 75), ball(2, 120, 20)], angleTo(cue, 150, 75), 0.6)
        expect(shot.firstHit).toBe(1)
        expect(shot.pocketed).toEqual([1])
        // (200, 100) é a caçapa de baixo à direita, a de índice 5
        expect(shot.pockets).toEqual([5])
    })

    it('sem tocar em nada não há primeira bola, e a tabela só conta como batida depois do contato', () => {
        const alone = simulateShot([ball(0, 50, 30), ball(1, 150, 90)], 0.7, 1)
        expect(alone.firstHit).toBeNull()
        expect(alone.railAfterContact).toBe(false)
        const cue = ball(0, 100, 50)
        const bounced = simulateShot([cue, ball(1, 140, 50)], 0, 1)
        expect(bounced.firstHit).toBe(1)
        expect(bounced.railAfterContact).toBe(true)
        expect(bounced.railed).toEqual([1])
    })
})

describe('a velocidade da abertura', () => {
    it('é maior e leva as mesmas bolas mais longe; sem ela vale a das tacadas comuns', () => {
        const balls = [ball(0, 100, 50), ball(1, 120, 50)]
        const slow = simulateShot(balls, 0, 0.5)
        const fast = simulateShot(balls, 0, 0.5, false, BREAK_SPEED)
        expect(find(fast.balls, 1).x).toBeGreaterThan(find(slow.balls, 1).x)
        expect(simulateShot(balls, 0, 0.5, false, undefined)).toEqual(slow)
        expect(predictShot(balls, 0, 0.5, BREAK_SPEED).cue).not.toEqual(predictShot(balls, 0, 0.5).cue)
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

const players4 = [...players, { id: 'caio', name: 'Caio' }, { id: 'dana', name: 'Dana' }]
/** Uma mesa já aberta (sem a abertura), com as bolas dadas; por padrão sem grupos */
const table = (balls: Ball[], patch: Partial<PoolTable> = {}, seats = players): PoolMatch => {
    const match = startPool('m1', seats, () => 0)
    return { ...match, table: { ...match.table, breaking: false, ballInHand: null, balls, ...patch } }
}
const GROUPS: PoolTable['groups'] = ['solids', 'stripes']
const shootAt = (match: PoolMatch, id: string, x: number, y: number, power = 0.6, extra: { pocket?: number; cue?: { x: number; y: number } } = {}) =>
    applyPoolShot(match, id, { type: 'shoot', angle: angleTo(find(match.table.balls, 0), x, y), power, ...extra })
const lob = (match: PoolMatch, id = match.table.turnId, extra: { cue?: { x: number; y: number } } = {}) =>
    applyPoolShot(match, id, { type: 'shoot', angle: -Math.PI / 2, power: 0.05, ...extra })

describe('a abertura', () => {
    it('é de dois ou de quatro, com a branca e 15 bolas: a 8 no centro e uma lisa e uma listrada nos cantos de trás', () => {
        expect(() => startPool('m', [players[0]!], () => 0)).toThrow('2 jogadores')
        expect(() => startPool('m', players4.slice(0, 3), () => 0)).toThrow('duplas')
        const { table: start } = startPool('m', players, () => 0)
        expect(start.balls.map(item => item.id).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
        expect(start).toMatchObject({ status: 'playing', turnId: 'ana', version: 1, last: null, breaking: true, groups: [null, null], ballInHand: 'kitchen' })
        // a 8 é a quinta do triângulo (o meio da terceira fileira) e a ponta de trás tem uma de cada grupo
        const [, ...rack] = start.balls
        expect(rack[4]!.id).toBe(8)
        expect(new Set([groupOf(rack[10]!.id), groupOf(rack[14]!.id)])).toEqual(new Set(['solids', 'stripes']))
        for (const [index, one] of start.balls.entries()) {
            for (const other of start.balls.slice(index + 1)) expect(Math.hypot(one.x - other.x, one.y - other.y)).toBeGreaterThan(BALL_RADIUS * 2 - 0.01)
        }
    })

    it('sorteia a ordem das bolas, mas nunca a da 8 nem a dos cantos', () => {
        const orders = new Set<string>()
        for (let seed = 0; seed < 8; seed++) {
            let n = seed + 1
            const { table: start } = startPool('m', players, limit => {
                n = (Math.imul(n, 1103515245) + 12345) & 0x7fffffff
                return (n >> 8) % limit
            })
            const rack = start.balls.slice(1)
            orders.add(rack.map(item => item.id).join())
            expect(rack[4]!.id).toBe(8)
            expect(new Set([groupOf(rack[10]!.id), groupOf(rack[14]!.id)])).toEqual(new Set(['solids', 'stripes']))
        }
        expect(orders.size).toBeGreaterThan(1)
    })

    it('a abertura com força total costuma valer, sem derrubar a branca nem a 8 com frequência', () => {
        let n = 11
        const pick = (limit: number): number => {
            n = (Math.imul(n, 1103515245) + 12345) & 0x7fffffff
            return (n >> 8) % limit
        }
        const total = 40
        let legal = 0
        let scratches = 0
        for (let index = 0; index < total; index++) {
            const match = startPool('m', players, pick)
            const next = applyPoolShot(match, 'ana', { type: 'shoot', angle: (pick(100) - 50) / 2500, power: 1 }).table
            if (!next.last!.foul) legal++
            if (next.last!.reason === 'scratch') scratches++
            expect(next.last!.opening).toBe(true)
        }
        expect(legal / total).toBeGreaterThan(0.75)
        expect(scratches / total).toBeLessThan(0.2)
    })

    it('só a abertura bate com a velocidade dela; a tacada seguinte volta à comum', () => {
        const match = table([ball(0, 100, 50), ball(1, 150, 75), ball(9, 30, 80)], { breaking: true, ballInHand: 'kitchen' })
        const first = shootAt(match, 'ana', 150, 75, 0.3)
        expect(first.table.last!.opening).toBe(true)
        expect(first.table.breaking).toBe(false)
        expect(shootAt({ table: { ...first.table, balls: match.table.balls, turnId: 'ana' }, hands: {} }, 'ana', 150, 75, 0.6).table.last!.opening).toBe(false)
    })

    it('a branca só se põe atrás da linha de saída e sem tocar em outra bola', () => {
        const { balls } = startPool('m', players, () => 0).table
        expect(canPlaceCue(balls, { x: 30, y: 40 }, true)).toBe(true)
        expect(canPlaceCue(balls, { x: 80, y: 50 }, true)).toBe(false)
        expect(canPlaceCue(balls, { x: 80, y: 50 }, false)).toBe(true)
        expect(canPlaceCue(balls, { x: 1, y: 50 }, false)).toBe(false)
        expect(canPlaceCue(balls, { x: 4, y: 4 }, false)).toBe(false)
        expect(canPlaceCue(balls, { x: 145, y: 50 }, false)).toBe(false)
        expect(canPlaceCue(balls, { x: Number.NaN, y: 50 }, false)).toBe(false)
        const match = startPool('m', players, () => 0)
        expect(() => lob(match, 'ana', { cue: { x: 80, y: 50 } })).toThrow('não cabe')
        const placed = lob(match, 'ana', { cue: { x: 30, y: 40 } })
        expect(find(placed.table.last!.from, 0)).toMatchObject({ x: 30, y: 40 })
    })

    it('abertura sem encaçapar e sem 4 bolas na tabela é falta: o adversário joga com a branca na mão', () => {
        const next = shootAt(table([ball(0, 100, 50), ball(1, 110, 50), ball(2, 30, 80)], { breaking: true, ballInHand: 'kitchen' }), 'ana', 110, 50, 0.15)
        expect(next.table.last).toMatchObject({ foul: true, reason: 'weakBreak' })
        expect(next.table).toMatchObject({ turnId: 'bia', ballInHand: 'anywhere', breaking: false, groups: [null, null] })
    })

    it('abertura que encaçapa vale, deixa a mesa aberta e quem abriu joga de novo', () => {
        const next = shootAt(table([ball(0, 100, 50), ball(1, 150, 75), ball(2, 30, 80)], { breaking: true, ballInHand: 'kitchen' }), 'ana', 150, 75, 0.3)
        expect(next.table.last).toMatchObject({ foul: false, pocketed: [1] })
        expect(next.table).toMatchObject({ turnId: 'ana', groups: [null, null], breaking: false, ballInHand: null })
    })

    it('a 8 que cai na abertura volta ao meio da mesa e o jogo segue', () => {
        const next = shootAt(table([ball(0, 100, 50), ball(8, 150, 75), ball(2, 30, 80)], { breaking: true, ballInHand: 'kitchen' }), 'ana', 150, 75, 0.3)
        expect(next.table.status).toBe('playing')
        expect(next.table.last!.pocketed).toContain(8)
        expect(find(next.table.balls, 8)).toMatchObject({ pocketed: false, x: 154, y: 50 })
        expect(next.table.turnId).toBe('ana')
    })
})

describe('mesa aberta e grupos', () => {
    it('a primeira bola encaçapada define o grupo de quem jogou e o outro fica com o resto', () => {
        const next = shootAt(table([ball(0, 100, 50), ball(9, 150, 75), ball(1, 30, 80)]), 'ana', 150, 75)
        expect(next.table.groups).toEqual(['stripes', 'solids'])
        expect(next.table.turnId).toBe('ana')
        const other = shootAt(table([ball(0, 100, 50), ball(1, 150, 75), ball(9, 30, 80)], { turnId: 'bia', slot: 1 }), 'bia', 150, 75)
        expect(other.table.groups).toEqual(['stripes', 'solids'])
    })

    it('com a mesa aberta tocar na 8 primeiro é falta', () => {
        const next = shootAt(table([ball(0, 100, 50), ball(8, 110, 50), ball(1, 30, 80)]), 'ana', 110, 50)
        expect(next.table.last).toMatchObject({ foul: true, reason: 'wrongBall' })
        expect(next.table).toMatchObject({ turnId: 'bia', ballInHand: 'anywhere' })
    })

    it('encaçapar a 8 com a mesa aberta perde', () => {
        const next = shootAt(table([ball(0, 100, 50), ball(8, 150, 75), ball(1, 30, 80)]), 'ana', 150, 75)
        expect(next.table).toMatchObject({ status: 'finished', winnerId: 'bia', ending: 'earlyEight' })
    })

    it('falta não define grupo, mesmo encaçapando uma bola', () => {
        // a 9 cai, mas a primeira bola tocada é a 8, o que é falta com a mesa aberta
        const next = shootAt(table([ball(0, 100, 50), ball(8, 140, 70), ball(9, 190, 95)]), 'ana', 140, 70)
        expect(next.table.last).toMatchObject({ foul: true, reason: 'wrongBall', pocketed: [9] })
        expect(next.table.groups).toEqual([null, null])
        expect(next.table.turnId).toBe('bia')
    })
})

describe('tacada com grupos definidos', () => {
    const sets = (balls: Ball[]) => table(balls, { groups: GROUPS })

    it('encaçapar uma bola do próprio grupo dá outra tacada e as bolas ficam fora', () => {
        const match = sets([ball(0, 100, 50), ball(1, 150, 75), ball(2, 30, 80), ball(9, 30, 20)])
        const next = shootAt(match, 'ana', 150, 75)
        expect(next.table.last).toMatchObject({ seatId: 'ana', pocketed: [1], foul: false, reason: null })
        expect(next.table.turnId).toBe('ana')
        expect(find(next.table.balls, 1).pocketed).toBe(true)
        expect(next.table.last!.from).toEqual(match.table.balls)
    })

    it('tocar primeiro numa bola do adversário é falta', () => {
        const next = shootAt(sets([ball(0, 100, 50), ball(9, 110, 50), ball(1, 30, 80)]), 'ana', 110, 50)
        expect(next.table.last).toMatchObject({ foul: true, reason: 'wrongBall' })
        expect(next.table).toMatchObject({ turnId: 'bia', ballInHand: 'anywhere' })
    })

    it('sem tocar em nenhuma bola é falta', () => {
        const next = lob(sets([ball(0, 100, 50), ball(1, 150, 75), ball(9, 30, 80)]))
        expect(next.table.last).toMatchObject({ foul: true, reason: 'noContact' })
    })

    it('tocar numa bola e nada cair nem bater na tabela é falta', () => {
        const next = shootAt(sets([ball(0, 100, 50), ball(1, 110, 50), ball(9, 30, 80)]), 'ana', 110, 50, 0.15)
        expect(next.table.last).toMatchObject({ foul: true, reason: 'noRail' })
    })

    it('com contato e uma bola na tabela não é falta, mas sem encaçapar a vez passa', () => {
        const next = shootAt(sets([ball(0, 100, 50), ball(1, 140, 50), ball(9, 30, 80)]), 'ana', 140, 50, 1)
        expect(next.table.last).toMatchObject({ foul: false, pocketed: [] })
        expect(next.table).toMatchObject({ turnId: 'bia', ballInHand: null })
    })

    it('branca na caçapa é falta: ela volta ao lugar de saída e o adversário joga com ela na mão', () => {
        const next = shootAt(sets([ball(0, 40, 40), ball(1, 150, 75), ball(9, 30, 80)]), 'ana', 0, 0)
        expect(next.table.last).toMatchObject({ foul: true, reason: 'scratch' })
        expect(find(next.table.balls, 0)).toMatchObject({ pocketed: false, x: 50, y: 50 })
        expect(next.table).toMatchObject({ turnId: 'bia', ballInHand: 'anywhere' })
    })

    it('encaçapar só a bola do adversário, sem falta, passa a vez e a bola continua fora', () => {
        // a 1 bate de frente na 9, que cai no canto; a 1 fica
        const next = shootAt(sets([ball(0, 100, 50), ball(1, 140, 70), ball(9, 190, 95), ball(2, 30, 20)]), 'ana', 140, 70)
        expect(next.table.last!.pocketed).toEqual([9])
        expect(next.table.last!.foul).toBe(false)
        expect(next.table.turnId).toBe('bia')
        expect(find(next.table.balls, 9).pocketed).toBe(true)
    })

    it('na falta, a bola do adversário que caiu continua fora', () => {
        const next = shootAt(sets([ball(0, 100, 50), ball(9, 150, 75), ball(1, 30, 80)]), 'ana', 150, 75)
        expect(next.table.last).toMatchObject({ foul: true, reason: 'wrongBall', pocketed: [9] })
        expect(find(next.table.balls, 9).pocketed).toBe(true)
    })
})

describe('a bola 8', () => {
    // a equipe de Aria (lisas) já encaçapou todas; só falta a 8
    const last = (extra: Ball[] = []) => table([ball(0, 100, 50), ball(8, 150, 75), ball(9, 30, 80), ...extra], { groups: GROUPS })

    it('é a bola da vez, e a caçapa precisa ser cantada', () => {
        expect(targetOf(last().table, 'ana')).toBe('eight')
        expect(targetOf(last().table, 'bia')).toBe('stripes')
        expect(() => shootAt(last(), 'ana', 150, 75)).toThrow('Cante a caçapa')
        expect(() => shootAt(last(), 'ana', 150, 75, 0.6, { pocket: 9 })).toThrow('Cante a caçapa')
    })

    it('na caçapa cantada, sem falta, vence', () => {
        // a caçapa 5 é a de baixo à direita
        const next = shootAt(last(), 'ana', 150, 75, 0.6, { pocket: 5 })
        expect(next.table).toMatchObject({ status: 'finished', winnerId: 'ana', ending: 'eight' })
        expect(next.table.last).toMatchObject({ called: 5, foul: false })
        expect(() => shootAt(next, 'ana', 0, 0)).toThrow('terminou')
    })

    it('em outra caçapa, perde', () => {
        const next = shootAt(last(), 'ana', 150, 75, 0.6, { pocket: 4 })
        expect(next.table).toMatchObject({ status: 'finished', winnerId: 'bia', ending: 'wrongPocket' })
    })

    it('com falta na tacada perde, mesmo na caçapa cantada', () => {
        // a branca toca na 9 antes: falta (a primeira bola tem de ser a 8) e ela empurra a 8 para a caçapa
        const match = table([ball(0, 100, 50), ball(9, 140, 70), ball(8, 190, 95)], { groups: GROUPS })
        const next = shootAt(match, 'ana', 140, 70, 0.6, { pocket: 5 })
        expect(next.table.last).toMatchObject({ foul: true, reason: 'wrongBall' })
        expect(next.table).toMatchObject({ status: 'finished', winnerId: 'bia', ending: 'foulEight' })
    })

    it('antes de limpar o grupo, encaçapar a 8 perde', () => {
        const next = shootAt(table([ball(0, 100, 50), ball(8, 150, 75), ball(1, 30, 80), ball(9, 30, 20)], { groups: GROUPS }), 'ana', 150, 75)
        expect(next.table).toMatchObject({ status: 'finished', winnerId: 'bia', ending: 'earlyEight' })
    })

    it('depois de limpar o grupo, errar a 8 é uma tacada comum: quem erra passa a vez', () => {
        const next = shootAt(last(), 'ana', 150, 75, 0.2, { pocket: 5 })
        expect(next.table.status).toBe('playing')
        expect(next.table.turnId).toBe('bia')
    })
})

describe('bola na mão', () => {
    const fouled = () => shootAt(table([ball(0, 100, 50), ball(9, 110, 50), ball(1, 30, 80)], { groups: GROUPS }), 'ana', 110, 50)

    it('quem sofreu a falta põe a branca onde quiser e a bola na mão acaba com a tacada', () => {
        const match = fouled()
        expect(() => shootAt(match, 'bia', 10, 10, 0.6, { cue: { x: 30, y: 80 } })).toThrow('não cabe')
        const placed = lob(match, 'bia', { cue: { x: 170, y: 20 } })
        expect(find(placed.table.last!.from, 0)).toMatchObject({ x: 170, y: 20 })
        expect(placed.table.ballInHand).not.toBe('kitchen')
    })

    it('sem bola na mão a branca não muda de lugar', () => {
        expect(() => lob(table([ball(0, 100, 50), ball(1, 150, 75)]), 'ana', { cue: { x: 60, y: 60 } })).toThrow('bola na mão')
    })

    it('pular a vez passa a tacada sem a bola na mão; na abertura a branca segue atrás da linha', () => {
        expect(skipPoolTurn(fouled()).table).toMatchObject({ turnId: 'ana', ballInHand: null })
        expect(skipPoolTurn(startPool('m', players, () => 0)).table).toMatchObject({ turnId: 'bia', ballInHand: 'kitchen' })
    })
})

describe('partida de sinuca', () => {
    it('só joga quem tem a vez, com mira e força válidas', () => {
        const match = startPool('m', players, () => 0)
        expect(() => shootAt(match, 'bia', 0, 0)).toThrow('Não é a sua vez')
        expect(() => shootAt(match, 'ana', 0, 0, 2)).toThrow('Força')
        expect(() => applyPoolShot(match, 'ana', { type: 'shoot', angle: Number.NaN, power: 0.5 })).toThrow('Mira')
    })

    it('quem sai perde; pular passa a vez', () => {
        const match = startPool('m', players, () => 0)
        // sem `last`: o navegador não repete a tacada anterior
        expect(removePoolSeat(match, 'ana').table).toMatchObject({ status: 'finished', winnerId: 'bia', last: null })
        expect(removePoolSeat(lob(match), 'ana').table.last).toBeNull()
        expect(skipPoolTurn(match).table.turnId).toBe('bia')
        expect(() => removePoolSeat(match, 'zeca')).toThrow('não está na mesa')
    })

    it('o grupo e a bola da vez de cada um', () => {
        const open = startPool('m', players, () => 0).table
        expect(targetOf(open, 'ana')).toBe('open')
        expect(groupOf(3)).toBe('solids')
        expect(groupOf(8)).toBe('eight')
        expect(groupOf(12)).toBe('stripes')
        expect(groupOf(0)).toBeNull()
    })
})

describe('sinuca em duplas', () => {
    // na ordem dos assentos: Aria e Caio contra Borin e Dana
    const balls = [ball(0, 100, 50), ball(1, 150, 75), ball(2, 30, 80), ball(9, 30, 20)]
    const start4 = (patch: Partial<PoolTable> = {}, list: Ball[] = balls): PoolMatch => table(list, patch, players4)

    it('a vez alterna entre as duplas e roda os quatro', () => {
        let match = start4({ groups: GROUPS })
        const order = [match.table.turnId]
        for (let turn = 0; turn < 4; turn++) {
            match = lob(match)
            order.push(match.table.turnId)
        }
        expect(order).toEqual(['ana', 'bia', 'caio', 'dana', 'ana'])
    })

    it('a dupla divide o grupo: o parceiro também tem de tocar nas bolas dela', () => {
        const done = shootAt(start4(), 'ana', 150, 75).table
        expect(done.groups).toEqual(['solids', 'stripes'])
        expect(teamOf(done, 'caio')).toBe(0)
        // Dana é da dupla de listradas
        const wrong = shootAt(start4({ groups: GROUPS, turnId: 'caio', slot: 2 }), 'caio', 30, 20, 0.5)
        expect(wrong.table.last).toMatchObject({ foul: true, reason: 'wrongBall' })
        expect(wrong.table.turnId).toBe('dana')
    })

    it('a 8 só vale quando a dupla toda limpa o grupo', () => {
        const eight = start4({ groups: GROUPS }, [ball(0, 100, 50), ball(8, 150, 75), ball(9, 30, 80)])
        expect(targetOf(eight.table, 'caio')).toBe('eight')
        expect(shootAt(eight, 'ana', 150, 75, 0.6, { pocket: 5 }).table).toMatchObject({ status: 'finished', winnerId: 'ana' })
        const early = start4({ groups: GROUPS })
        expect(targetOf(early.table, 'caio')).toBe('solids')
    })

    it('falta passa a vez e a bola na mão para a outra dupla', () => {
        const next = shootAt(start4({ groups: GROUPS }), 'ana', 0, 0, 0.6)
        expect(next.table.turnId).toBe('bia')
    })

    it('quem sai deixa o parceiro com as duas vezes; a dupla inteira fora, a outra vence', () => {
        let match = removePoolSeat(start4({ groups: GROUPS }), 'bia')
        expect(match.table).toMatchObject({ status: 'playing', turnId: 'ana' })
        const order = []
        for (let turn = 0; turn < 4; turn++) {
            match = lob(match)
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
