/** Dados de blefe: regras puras (distribuição, lances, dúvida, quem perde dado, saída da mesa e passar a vez) */
import { applyMove, removeSeat, skipTurn, startMatch, type LiarsDiceMatch } from '../liarsDice'

/** Sorteio previsível: devolve a lista na ordem e recomeça */
const rolls = (...values: number[]) => {
    let i = 0
    return () => values[i++ % values.length] ?? 1
}

const seats = [
    { id: 'ana', name: 'Aria' },
    { id: 'bia', name: 'Borin' },
    { id: 'mestre', name: 'Taverneiro' }
]

const start = (roll = rolls(2, 3, 4, 5, 6)): LiarsDiceMatch => startMatch('m1', seats, roll)

const bid = (match: LiarsDiceMatch, quantity: number, face: number) =>
    applyMove(match, match.table.turnId, { type: 'bid', quantity, face }, rolls(1))

/** Mãos fixas, para a dúvida ter um resultado conhecido */
const withHands = (match: LiarsDiceMatch, hands: Record<string, number[]>): LiarsDiceMatch => ({
    table: { ...match.table, seats: match.table.seats.map(seat => ({ ...seat, dice: hands[seat.id]?.length ?? 0 })) },
    hands
})

describe('dados de blefe', () => {
    describe('início', () => {
        it('dá 5 dados a cada um e a vez ao primeiro', () => {
            const { table, hands } = start()
            expect(table).toMatchObject({ id: 'm1', game: 'liarsDice', status: 'playing', version: 1, round: 1, turnId: 'ana', bid: null, reveal: null, winnerId: null })
            expect(table.seats.map(seat => seat.dice)).toEqual([5, 5, 5])
            expect(Object.keys(hands).sort()).toEqual(['ana', 'bia', 'mestre'])
            expect(hands['ana']).toEqual([2, 3, 4, 5, 6])
        })

        it('a mesa pública não carrega dado de ninguém', () => {
            const { table } = start()
            expect(JSON.stringify(table)).not.toContain('[2,3,4,5,6]')
            expect(table).not.toHaveProperty('hands')
        })

        it.each([1, 9])('recusa mesa com %i jogadores', count => {
            const list = Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `P${i}` }))
            expect(() => startMatch('m1', list, rolls(1))).toThrow('de 2 a 8')
        })

        it('recusa assento repetido', () => {
            expect(() => startMatch('m1', [seats[0]!, seats[0]!], rolls(1))).toThrow('repetido')
        })
    })

    describe('lances', () => {
        it('registra o lance, passa a vez e sobe a versão', () => {
            const { table } = bid(start(), 3, 4)
            expect(table).toMatchObject({ bid: { seatId: 'ana', quantity: 3, face: 4 }, turnId: 'bia', version: 2 })
        })

        it('só quem tem a vez joga', () => {
            expect(() => applyMove(start(), 'bia', { type: 'bid', quantity: 2, face: 2 }, rolls(1))).toThrow('Não é a sua vez')
        })

        it.each([
            [3, 4],
            [3, 3],
            [2, 6]
        ])('depois de 3×4, recusa %i×%i', (quantity, face) => {
            expect(() => bid(bid(start(), 3, 4), quantity, face)).toThrow('maior')
        })

        it.each([
            [3, 5],
            [4, 1]
        ])('depois de 3×4, aceita %i×%i', (quantity, face) => {
            expect(bid(bid(start(), 3, 4), quantity, face).table.bid).toMatchObject({ seatId: 'bia', quantity, face })
        })

        it.each([
            [0, 3],
            [16, 3],
            [2, 7],
            [2, 0],
            [2.5, 3]
        ])('recusa o lance inválido %p×%p', (quantity, face) => {
            expect(() => bid(start(), quantity, face)).toThrow('Lance inválido')
        })

        it('não muda a partida recebida', () => {
            const match = start()
            const before = JSON.stringify(match)
            bid(match, 2, 2)
            expect(JSON.stringify(match)).toBe(before)
        })
    })

    describe('duvidar', () => {
        const hands = { ana: [4, 4, 2], bia: [4, 1, 1], mestre: [6, 6, 6] }

        it('sem lance não há o que duvidar', () => {
            expect(() => applyMove(start(), 'ana', { type: 'challenge' }, rolls(1))).toThrow('Não há lance')
        })

        it('lance verdadeiro: quem duvidou perde um dado e começa a rodada seguinte', () => {
            const match = bid(withHands(start(), hands), 3, 4)
            const next = applyMove(match, 'bia', { type: 'challenge' }, rolls(5))
            expect(next.table.reveal).toEqual({ bidderId: 'ana', challengerId: 'bia', quantity: 3, face: 4, count: 3, loserId: 'bia', hands })
            expect(next.table.seats.map(seat => seat.dice)).toEqual([3, 2, 3])
            expect(next.table).toMatchObject({ turnId: 'bia', round: 2, bid: null })
            expect(next.hands['bia']).toEqual([5, 5])
        })

        it('lance falso: quem deu o lance perde um dado', () => {
            const match = bid(withHands(start(), hands), 4, 4)
            const next = applyMove(match, 'bia', { type: 'challenge' }, rolls(5))
            expect(next.table.reveal).toMatchObject({ count: 3, loserId: 'ana' })
            expect(next.table.turnId).toBe('ana')
        })

        it('quem perde o último dado sai, sem mão, e a vez vai ao seguinte', () => {
            const match = bid(withHands(start(), { ana: [4], bia: [2, 2], mestre: [3] }), 3, 4)
            const next = applyMove(match, 'bia', { type: 'challenge' }, rolls(5))
            expect(next.table.reveal?.loserId).toBe('ana')
            expect(next.hands).not.toHaveProperty('ana')
            expect(next.table.turnId).toBe('bia')
            expect(next.table.status).toBe('playing')
        })

        it('o último com dados vence', () => {
            const match = bid(withHands(start(), { ana: [4], bia: [2, 2] }), 3, 4)
            const next = applyMove(match, 'bia', { type: 'challenge' }, rolls(5))
            expect(next.table).toMatchObject({ status: 'finished', winnerId: 'bia', bid: null })
            expect(next.hands).toEqual({})
        })

        it('ninguém duvida do próprio lance (a vez voltou a quem deu o lance)', () => {
            const match = skipTurn(skipTurn(bid(start(), 3, 4)))
            expect(match.table.turnId).toBe('ana')
            expect(() => applyMove(match, 'ana', { type: 'challenge' }, rolls(1))).toThrow('próprio lance')
        })

        it('partida encerrada não aceita jogada', () => {
            const finished = applyMove(bid(withHands(start(), { ana: [4], bia: [2, 2] }), 3, 4), 'bia', { type: 'challenge' }, rolls(5))
            expect(() => applyMove(finished, 'bia', { type: 'bid', quantity: 1, face: 1 }, rolls(1))).toThrow('terminou')
        })
    })

    describe('sair da mesa e passar a vez', () => {
        it('quem sai perde os dados e a rodada recomeça sem lance', () => {
            const next = removeSeat(bid(start(), 3, 4), 'ana', rolls(6))
            expect(next.table.seats.map(seat => seat.dice)).toEqual([0, 5, 5])
            expect(next.table).toMatchObject({ bid: null, turnId: 'bia', round: 2, version: 3 })
            expect(next.hands).not.toHaveProperty('ana')
            expect(next.hands['bia']).toEqual([6, 6, 6, 6, 6])
        })

        it('quem não tinha a vez sai e a vez não muda', () => {
            expect(removeSeat(start(), 'mestre', rolls(6)).table.turnId).toBe('ana')
        })

        it('sobrando um, ele vence', () => {
            const next = removeSeat(removeSeat(start(), 'ana', rolls(6)), 'bia', rolls(6))
            expect(next.table).toMatchObject({ status: 'finished', winnerId: 'mestre' })
        })

        it('recusa quem não está na mesa', () => {
            expect(() => removeSeat(start(), 'zeca', rolls(1))).toThrow('não está na mesa')
        })

        it('passar a vez mantém o lance e vai ao próximo com dados', () => {
            const next = skipTurn(bid(start(), 3, 4))
            expect(next.table).toMatchObject({ turnId: 'mestre', version: 3, bid: { seatId: 'ana' } })
        })
    })
})
