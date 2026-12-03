/** O pedido que chega à rota dos minijogos: leitura do corpo, quem pode sentar e quem pode fazer o quê */
import { assertSeatIds, newMatch, parseMinigameAction, runAction } from '../actions'
import { startMatch } from '../liarsDice'

const roll = () => 3
const match = () =>
    startMatch(
        'm1',
        [
            { id: 'ana', name: 'Aria' },
            { id: 'bia', name: 'Borin' },
            { id: 'gm', name: 'Taverneiro' }
        ],
        roll
    )
const bid = { type: 'bid', quantity: 2, face: 3 } as const
const seen = { matchId: 'm1', version: 1 }

describe('parseMinigameAction', () => {
    it('lê cada pedido e joga fora o que sobra', () => {
        expect(parseMinigameAction({ type: 'start', seats: ['ana', 'gm'], gmName: '  Velho Tom  ', extra: 1 })).toEqual({ type: 'start', game: 'liarsDice', seats: ['ana', 'gm'], gmName: 'Velho Tom' })
        expect(parseMinigameAction({ type: 'start', game: 'domino', seats: ['ana', 'gm'] })).toMatchObject({ game: 'domino' })
        const play = { type: 'play', tile: '2-3', side: 'left' }
        expect(parseMinigameAction({ type: 'move', ...seen, move: { ...play, extra: 1 } })).toEqual({ type: 'move', ...seen, move: play })
        expect(parseMinigameAction({ type: 'move', ...seen, move: { type: 'draw' } })).toMatchObject({ move: { type: 'draw' } })
        expect(parseMinigameAction({ type: 'move', ...seen, move: { type: 'pass' } })).toMatchObject({ move: { type: 'pass' } })
        expect(parseMinigameAction({ type: 'move', ...seen, move: { ...bid, extra: 1 } })).toEqual({ type: 'move', ...seen, move: bid })
        expect(parseMinigameAction({ type: 'move', ...seen, move: { type: 'challenge' } })).toEqual({ type: 'move', ...seen, move: { type: 'challenge' } })
        expect(parseMinigameAction({ type: 'skip', ...seen })).toEqual({ type: 'skip', ...seen })
        expect(parseMinigameAction({ type: 'leave' })).toEqual({ type: 'leave' })
        expect(parseMinigameAction({ type: 'leave', seatId: 'bia' })).toEqual({ type: 'leave', seatId: 'bia' })
        expect(parseMinigameAction({ type: 'close' })).toEqual({ type: 'close' })
    })

    it('a melodia do piano é uma lista curta de teclas', () => {
        const move = (notes: unknown) => ({ type: 'move', ...seen, move: { type: 'repeat', notes } })
        expect(parseMinigameAction(move([0, 7]))).toMatchObject({ move: { type: 'repeat', notes: [0, 7] } })
        for (const notes of ['01', [8], [-1], [1.5], ['1'], Array(21).fill(0)]) expect(() => parseMinigameAction(move(notes))).toThrow()
    })

    it('a tacada da sinuca precisa de mira e força em número', () => {
        const move = (angle: unknown, power: unknown) => ({ type: 'move', ...seen, move: { type: 'shoot', angle, power } })
        expect(parseMinigameAction(move(1.5, 0.5))).toMatchObject({ move: { type: 'shoot', angle: 1.5, power: 0.5 } })
        for (const [angle, power] of [['1', 0.5], [1, null], [Number.NaN, 0.5], [1, Infinity]]) {
            expect(() => parseMinigameAction(move(angle, power))).toThrow('Jogada inválida')
        }
    })

    it('a tacada leva, se for o caso, a branca posta e a caçapa da bola 8', () => {
        const move = (extra: Record<string, unknown>) => ({ type: 'move', ...seen, move: { type: 'shoot', angle: 1, power: 0.5, ...extra } })
        expect(parseMinigameAction(move({ cue: { x: 30, y: 40 }, pocket: 3 }))).toMatchObject({ move: { cue: { x: 30, y: 40 }, pocket: 3 } })
        expect(parseMinigameAction(move({}))).toEqual({ type: 'move', ...seen, move: { type: 'shoot', angle: 1, power: 0.5 } })
        for (const extra of [{ cue: { x: '1', y: 2 } }, { cue: { x: 1 } }, { cue: 'aqui' }, { pocket: 1.5 }, { pocket: '2' }]) {
            expect(() => parseMinigameAction(move(extra))).toThrow('Jogada inválida')
        }
    })

    it('a sinuca vai à mesa e responde a tacada, saída e vez pulada', () => {
        const pool = newMatch('pool', 'm1', [{ id: 'ana', name: 'Aria' }, { id: 'bia', name: 'Borin' }], roll, () => 0)
        const ana = { userId: 'ana', isGM: false }
        const shot = runAction(pool, { type: 'move', ...seen, move: { type: 'shoot', angle: Math.PI / 2, power: 0.05 } }, ana, roll)
        expect(shot.table).toMatchObject({ game: 'pool', turnId: 'bia', version: 2 })
        expect(() => runAction(pool, { type: 'move', ...seen, move: bid }, ana, roll)).toThrow('Jogada inválida')
        expect(runAction(pool, { type: 'skip', ...seen }, { userId: 'gm', isGM: true }, roll).table.turnId).toBe('bia')
        expect(runAction(pool, { type: 'leave' }, ana, roll).table).toMatchObject({ status: 'finished', winnerId: 'bia' })
    })

    it('o nome do mestre à mesa tem padrão e tamanho máximo', () => {
        expect(parseMinigameAction({ type: 'start', seats: ['ana', 'gm'] })).toMatchObject({ gmName: 'Taverneiro' })
        expect(parseMinigameAction({ type: 'start', seats: ['ana', 'gm'], gmName: 'x'.repeat(99) })).toMatchObject({ gmName: 'x'.repeat(40) })
    })

    it.each([
        null,
        {},
        { type: 'win' },
        { type: 'start' },
        { type: 'start', seats: 'ana' },
        { type: 'start', seats: ['ana', 7] },
        // lista enorme é recusada antes de a rota ler uma ficha por assento
        { type: 'start', seats: Array(9).fill('ana') },
        { type: 'move', ...seen },
        { type: 'move', ...seen, move: { type: 'cheat' } },
        { type: 'move', ...seen, move: { type: 'bid', quantity: '2', face: 3 } },
        { type: 'move', move: bid },
        { type: 'skip', matchId: 'm1', version: '1' },
        { type: 'leave', seatId: 7 },
        { type: 'start', game: 'truco', seats: ['ana', 'bia'] },
        { type: 'move', ...seen, move: { type: 'play', tile: '2-3', side: 'up' } },
        { type: 'move', ...seen, move: { type: 'play', side: 'left' } }
    ])('recusa %j', body => {
        expect(() => parseMinigameAction(body)).toThrow()
    })
})

describe('assertSeatIds', () => {
    const campaign = { players: [{ userId: 'ana' }, { userId: 'bia' }] }

    it('aceita jogadores da campanha e o próprio mestre', () => {
        expect(() => assertSeatIds(['ana', 'bia', 'gm'], campaign, 'gm')).not.toThrow()
    })

    it('recusa quem não é da campanha', () => {
        expect(() => assertSeatIds(['ana', 'zeca'], campaign, 'gm')).toThrow('não joga nesta campanha')
    })

    it.each(['a/b', 'a.b', ''])('recusa o ID %j, que não serve de caminho', id => {
        expect(() => assertSeatIds([id], { players: [{ userId: id }] }, 'gm')).toThrow()
    })
})

describe('runAction', () => {
    const run = (action: Parameters<typeof runAction>[1], userId: string, isGM = false) => runAction(match(), action, { userId, isGM }, roll)

    it('quem tem a vez joga', () => {
        expect(run({ type: 'move', ...seen, move: bid }, 'ana').table.bid).toMatchObject({ seatId: 'ana' })
    })

    it('o mestre não joga pela vez dos outros', () => {
        expect(() => run({ type: 'move', ...seen, move: bid }, 'gm', true)).toThrow('Não é a sua vez')
    })

    it.each([
        { matchId: 'outra', version: 1 },
        { matchId: 'm1', version: 2 }
    ])('recusa jogada de quem viu a mesa velha (%j)', stale => {
        expect(() => run({ type: 'move', ...stale, move: bid }, 'ana')).toThrow('A mesa mudou')
        expect(() => run({ type: 'skip', ...stale }, 'gm', true)).toThrow('A mesa mudou')
    })

    it('só o mestre passa a vez', () => {
        expect(() => run({ type: 'skip', ...seen }, 'bia')).toThrow('mestre')
        expect(run({ type: 'skip', ...seen }, 'gm', true).table.turnId).toBe('bia')
    })

    it('cada jogo só aceita as jogadas dele', () => {
        expect(() => run({ type: 'move', ...seen, move: { type: 'draw' } }, 'ana')).toThrow('Jogada inválida')
        const domino = newMatch('domino', 'm1', [{ id: 'ana', name: 'Aria' }, { id: 'bia', name: 'Borin' }], roll, n => n - 1)
        const turn = domino.table.turnId
        expect(() => runAction(domino, { type: 'move', ...seen, move: bid }, { userId: turn, isGM: false }, roll)).toThrow('Jogada inválida')
        const skipped = runAction(domino, { type: 'skip', ...seen }, { userId: 'gm', isGM: true }, roll)
        expect(skipped.table.turnId).not.toBe(turn)
        expect(runAction(domino, { type: 'leave' }, { userId: 'ana', isGM: false }, roll).table).toMatchObject({ status: 'finished', winnerId: 'bia' })
    })

    it('cada um sai por si; só o mestre tira os outros', () => {
        expect(run({ type: 'leave' }, 'bia').table.seats.find(seat => seat.id === 'bia')?.dice).toBe(0)
        expect(() => run({ type: 'leave', seatId: 'ana' }, 'bia')).toThrow('mestre')
        expect(run({ type: 'leave', seatId: 'ana' }, 'gm', true).table.seats.find(seat => seat.id === 'ana')?.dice).toBe(0)
    })
})
