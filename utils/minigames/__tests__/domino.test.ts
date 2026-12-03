/** Dominó: regras puras (distribuição, quem começa, encaixe, compra, passe, vitória, jogo travado e saída da mesa) */
import { applyDominoMove, playableSides, removeDominoSeat, skipDominoTurn, startDomino, type DominoMatch } from '../domino'

const players = (...ids: string[]) => ids.map(id => ({ id, name: id }))
/** Sem embaralhar: o sorteio sempre devolve o último, então cada peça fica no lugar */
const keep = (n: number) => n - 1

/** Partida com mãos, monte e mesa escolhidos; a vez é do primeiro */
function setup(hands: Record<string, string[]>, extra: { boneyard?: string[]; board?: string[] } = {}): DominoMatch {
    const base = startDomino('m1', players(...Object.keys(hands)), keep)
    const boneyard = extra.boneyard ?? []
    return {
        table: {
            ...base.table,
            turnId: Object.keys(hands)[0]!,
            board: extra.board ?? [],
            boneyard: boneyard.length,
            seats: base.table.seats.map(seat => ({ ...seat, tiles: hands[seat.id]!.length }))
        },
        hands,
        boneyard
    }
}
const play = (match: DominoMatch, tile: string, side: 'left' | 'right' = 'right') =>
    applyDominoMove(match, match.table.turnId, { type: 'play', tile, side })

describe('dominó', () => {
    describe('início', () => {
        it.each([
            [2, 14],
            [3, 7],
            [4, 0]
        ])('%i jogadores: 7 peças cada e %i no monte, todas diferentes', (count, left) => {
            const ids = ['a', 'b', 'c', 'd'].slice(0, count)
            const match = startDomino('m1', players(...ids), () => 0)
            expect(ids.map(id => match.hands[id]?.length)).toEqual(ids.map(() => 7))
            expect(match.boneyard).toHaveLength(left)
            expect(new Set([...Object.values(match.hands).flat(), ...match.boneyard]).size).toBe(28)
            expect(match.table).toMatchObject({ game: 'domino', status: 'playing', version: 1, board: [], boneyard: left })
        })

        it('começa quem tem a maior dupla', () => {
            const match = startDomino('m1', players('a', 'b', 'c', 'd'), keep)
            const best = Object.entries(match.hands).find(([, hand]) => hand.includes('6-6'))![0]
            expect(match.table.turnId).toBe(best)
        })

        it('a mesa pública não carrega peça de ninguém', () => {
            const match = startDomino('m1', players('a', 'b'), keep)
            expect(JSON.stringify(match.table)).not.toMatch(/\d-\d/)
        })

        it.each([1, 5])('recusa mesa com %i jogadores', count => {
            expect(() => startDomino('m1', players(...['a', 'b', 'c', 'd', 'e'].slice(0, count)), keep)).toThrow('de 2 a 4')
        })
    })

    describe('jogar', () => {
        it('a primeira peça é livre, sai da mão e passa a vez', () => {
            const next = play(setup({ a: ['2-5', '1-1'], b: ['5-6'] }), '2-5')
            expect(next.table).toMatchObject({ board: ['2-5'], turnId: 'b', version: 2 })
            expect(next.table.last).toEqual({ seatId: 'a', kind: 'play', tile: '2-5' })
            expect(next.hands['a']).toEqual(['1-1'])
            expect(next.table.seats[0]?.tiles).toBe(1)
        })

        it('vira a peça para encaixar em cada ponta', () => {
            const start = setup({ a: ['3-5', '0-0'], b: ['2-4', '6-6'] }, { board: ['2-3'] })
            const right = play(start, '3-5', 'right')
            expect(right.table.board).toEqual(['2-3', '3-5'])
            const left = play(right, '2-4', 'left')
            expect(left.table.board).toEqual(['4-2', '2-3', '3-5'])
        })

        it('diz em que pontas a peça encaixa', () => {
            expect(playableSides([], '1-2')).toEqual(['right'])
            expect(playableSides(['2-3'], '2-3')).toEqual(['left', 'right'])
            expect(playableSides(['2-3'], '3-6')).toEqual(['right'])
            expect(playableSides(['2-3'], '4-4')).toEqual([])
        })

        it.each([
            ['4-4', 'right', 'encaixa'],
            ['3-5', 'left', 'encaixa'],
            ['6-6', 'right', 'não está na sua mão']
        ])('recusa %s em %s', (tile, side, message) => {
            const match = setup({ a: ['3-5', '4-4'], b: ['1-1'] }, { board: ['2-3'] })
            expect(() => play(match, tile, side as 'left' | 'right')).toThrow(message)
        })

        it('só quem tem a vez joga', () => {
            const match = setup({ a: ['1-1'], b: ['2-2'] })
            expect(() => applyDominoMove(match, 'b', { type: 'play', tile: '2-2', side: 'right' })).toThrow('Não é a sua vez')
        })
    })

    describe('comprar e passar', () => {
        const stuck = () => setup({ a: ['4-4'], b: ['3-3'] }, { board: ['2-3'], boneyard: ['5-5', '1-3'] })

        it('sem peça que encaixe, compra uma e continua com a vez', () => {
            const next = applyDominoMove(stuck(), 'a', { type: 'draw' })
            expect(next.hands['a']).toEqual(['4-4', '5-5'])
            expect(next.boneyard).toEqual(['1-3'])
            expect(next.table).toMatchObject({ turnId: 'a', boneyard: 1, version: 2 })
            expect(next.table.last).toEqual({ seatId: 'a', kind: 'draw' })
        })

        it('não compra quem tem peça que encaixa, nem passa com monte', () => {
            const able = setup({ a: ['3-4'], b: ['3-3'] }, { board: ['2-3'], boneyard: ['5-5'] })
            expect(() => applyDominoMove(able, 'a', { type: 'draw' })).toThrow('encaixa')
            expect(() => applyDominoMove(stuck(), 'a', { type: 'pass' })).toThrow('compre')
        })

        it('monte vazio: passa', () => {
            const match = setup({ a: ['4-4'], b: ['3-3'] }, { board: ['2-3'] })
            expect(() => applyDominoMove(match, 'a', { type: 'draw' })).toThrow('monte acabou')
            expect(applyDominoMove(match, 'a', { type: 'pass' }).table).toMatchObject({ turnId: 'b', status: 'playing' })
        })
    })

    describe('fim', () => {
        it('quem bate vence, e as mãos que sobraram são mostradas', () => {
            const next = play(setup({ a: ['3-5'], b: ['1-1'] }, { board: ['2-3'] }), '3-5')
            expect(next.table).toMatchObject({ status: 'finished', winnerId: 'a', blocked: false, reveal: { a: [], b: ['1-1'] } })
            expect(next.hands).toEqual({})
            expect(next.boneyard).toEqual([])
        })

        it('ninguém pode jogar e o monte acabou: vence quem tem menos pontos', () => {
            const next = play(setup({ a: ['3-5', '6-6'], b: ['1-1'] }, { board: ['2-3'] }), '3-5')
            expect(next.table).toMatchObject({ status: 'finished', blocked: true, winnerId: 'b' })
        })

        it('travou com pontos iguais: empate', () => {
            const next = play(setup({ a: ['3-5', '3-4'], b: ['1-6'] }, { board: ['2-3'] }), '3-5')
            expect(next.table).toMatchObject({ status: 'finished', blocked: true, winnerId: null })
        })

        it('partida encerrada não aceita jogada', () => {
            const done = play(setup({ a: ['3-5'], b: ['1-1'] }, { board: ['2-3'] }), '3-5')
            expect(() => applyDominoMove(done, 'b', { type: 'pass' })).toThrow('terminou')
        })
    })

    describe('sair e passar a vez', () => {
        it('as peças de quem sai voltam ao monte', () => {
            const next = removeDominoSeat(setup({ a: ['4-4'], b: ['3-3'], c: ['5-5'] }, { board: ['2-3'] }), 'a')
            expect(next.table.seats[0]).toMatchObject({ out: true, tiles: 0 })
            expect(next.table).toMatchObject({ turnId: 'b', boneyard: 1 })
            expect(next.boneyard).toEqual(['4-4'])
            expect(next.hands).not.toHaveProperty('a')
        })

        it('sobrando um, ele vence; quem já saiu não sai de novo', () => {
            const next = removeDominoSeat(setup({ a: ['4-4'], b: ['3-3'] }), 'a')
            expect(next.table).toMatchObject({ status: 'finished', winnerId: 'b' })
            expect(() => removeDominoSeat(next, 'a')).toThrow()
        })

        it('o mestre passa a vez, pulando quem saiu', () => {
            const three = removeDominoSeat(setup({ a: ['2-2'], b: ['3-3'], c: ['3-5'] }, { board: ['2-3'] }), 'b')
            expect(skipDominoTurn(three).table).toMatchObject({ turnId: 'c' })
        })
    })
})
