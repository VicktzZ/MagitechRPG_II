/** Vinte e um contra a banca: distribuição, pedir e parar, a banca até 17, resultados, sair e pular */
import { applyBlackjackMove, dealBlackjack, handValue, removeBlackjackSeat, skipBlackjackTurn, startBlackjack, type BlackjackMatch } from '../blackjack'

const players = [
    { id: 'ana', name: 'Aria' },
    { id: 'bia', name: 'Borin' }
]
/** Cartas na ordem em que saem: duas por jogador, a aberta e a fechada da banca, depois o resto */
const deal = (cards: string, seats = players): BlackjackMatch => dealBlackjack('m1', seats, cards.split(' '))
const seat = (match: BlackjackMatch, id: string) => match.table.seats.find(item => item.id === id)!
const hit = (match: BlackjackMatch, id: string) => applyBlackjackMove(match, id, { type: 'hit' })
const stand = (match: BlackjackMatch, id: string) => applyBlackjackMove(match, id, { type: 'stand' })

describe('handValue', () => {
    it.each([
        ['5H 9S', 14],
        ['KH QS', 20],
        ['AH 6S', 17],
        ['AH KS', 21],
        ['AH AS', 12],
        ['AH AS 9D', 21],
        ['AH 9S 5D', 15],
        ['10H 6S 10D', 26]
    ])('%s vale %i', (cards, value) => {
        expect(handValue(cards.split(' '))).toBe(value)
    })
})

describe('distribuição', () => {
    it('duas cartas para cada um, uma aberta da banca e a fechada em segredo', () => {
        const match = deal('5H 6H 7H 8H 9H 10H 2C 3C')
        expect(seat(match, 'ana').cards).toEqual(['5H', '6H'])
        expect(seat(match, 'bia').cards).toEqual(['7H', '8H'])
        expect(match.table.dealer).toEqual(['9H'])
        expect(match.hole).toBe('10H')
        expect(match.deck).toEqual(['2C', '3C'])
        expect(match.table).toMatchObject({ status: 'playing', turnId: 'ana', version: 1 })
        expect(JSON.stringify(match.table)).not.toContain('10H')
    })

    it('quem recebe 21 de saída não joga', () => {
        const match = deal('AH KH 7H 8H 9H 10H')
        expect(seat(match, 'ana').state).toBe('blackjack')
        expect(match.table.turnId).toBe('bia')
    })

    it('banca com 21 de saída encerra na hora: só o 21 de saída empata', () => {
        const match = deal('AH KH 7H 8H AS KS')
        expect(match.table.status).toBe('finished')
        expect(match.table.dealer).toEqual(['AS', 'KS'])
        expect(seat(match, 'ana').result).toBe('push')
        expect(seat(match, 'bia').result).toBe('lose')
    })

    it('é de 1 a 8, sem repetir, com um baralho de 52 embaralhado', () => {
        expect(() => startBlackjack('m1', [], n => n - 1)).toThrow()
        expect(() => startBlackjack('m1', [players[0]!, players[0]!], n => n - 1)).toThrow('repetido')
        const match = startBlackjack('m1', players, n => n - 1)
        const all = [...match.table.seats.flatMap(item => item.cards), ...match.table.dealer, match.hole, ...match.deck]
        expect(new Set(all).size).toBe(52)
    })
})

describe('jogadas', () => {
    // Aria 11, Borin 15, banca 9 + 7 = 16
    const start = () => deal('5H 6H 7H 8H 9H 7S 10C 10D 2C 4C')

    it('chegar a 21 para sozinho e passa a vez, sem mudar a partida recebida', () => {
        const match = start()
        const one = hit(match, 'ana')
        expect(seat(one, 'ana')).toMatchObject({ cards: ['5H', '6H', '10C'], state: 'stood' })
        expect(one.table).toMatchObject({ version: 2, turnId: 'bia' })
        expect(seat(match, 'ana').cards).toHaveLength(2)
    })

    it('pedir carta abaixo de 21 mantém a vez; estourar passa', () => {
        const once = hit(stand(start(), 'ana'), 'bia')
        // 15 + 10 estoura
        expect(seat(once, 'bia').state).toBe('bust')
        const low = hit(deal('2H 3H 7H 8H 9H 7S 4C 5C'), 'ana')
        expect(low.table.turnId).toBe('ana')
        expect(seat(low, 'ana').state).toBe('playing')
    })

    it('só joga quem tem a vez', () => {
        expect(() => hit(start(), 'bia')).toThrow('Não é a sua vez')
    })

    it('no fim a banca abre, pede até 17 e cada um é comparado com ela', () => {
        // Aria pede 10 (21); Borin para com 15; a banca, com 16, pede 10 e estoura
        const match = stand(hit(start(), 'ana'), 'bia')
        expect(match.table.status).toBe('finished')
        expect(match.table.dealer).toEqual(['9H', '7S', '10D'])
        expect(seat(match, 'ana').result).toBe('win')
        expect(seat(match, 'bia').result).toBe('win')
        expect(match.deck).toEqual([])
        expect(match.hole).toBeNull()
        expect(() => hit(match, 'ana')).toThrow('terminou')
    })

    it('a banca para no 17 e empata ou ganha na comparação', () => {
        // Aria 18, Borin 17, banca 10 + 7
        const match = stand(stand(deal('10H 8H 10S 7H 10C 7C 5D'), 'ana'), 'bia')
        expect(match.table.dealer).toEqual(['10C', '7C'])
        expect(seat(match, 'ana').result).toBe('win')
        expect(seat(match, 'bia').result).toBe('push')
        const lower = stand(deal('10H 6H 10C 9C', [players[0]!]), 'ana')
        expect(seat(lower, 'ana').result).toBe('lose')
    })

    it('21 de saída ganha da banca; se todos estouram a banca nem pede', () => {
        const natural = deal('AH KH 10C 6C 9D', [players[0]!])
        expect(natural.table.status).toBe('finished')
        expect(seat(natural, 'ana').result).toBe('win')
        const bust = hit(deal('10H 6H 10C 6C 9D 8D', [players[0]!]), 'ana')
        expect(bust.table.dealer).toEqual(['10C', '6C'])
        expect(seat(bust, 'ana').result).toBe('lose')
    })
})

describe('sair e pular', () => {
    const start = () => deal('5H 6H 7H 8H 9H 7S 10C 10D')

    it('pular a vez é parar por quem sumiu', () => {
        const match = skipBlackjackTurn(start())
        expect(seat(match, 'ana').state).toBe('stood')
        expect(match.table.turnId).toBe('bia')
    })

    it('quem sai não tem resultado; saindo todos, a rodada acaba', () => {
        const one = removeBlackjackSeat(start(), 'ana')
        expect(seat(one, 'ana')).toMatchObject({ state: 'out', cards: [] })
        expect(one.table.turnId).toBe('bia')
        const none = removeBlackjackSeat(one, 'bia')
        expect(none.table.status).toBe('finished')
        expect(none.table.seats.map(item => item.result)).toEqual([null, null])
        expect(() => removeBlackjackSeat(one, 'ana')).toThrow('não está na mesa')
    })
})
