import { applyBlackjackMove, dealBlackjack, type BlackjackTable } from '../blackjack'
import {
    DEALER_CARD_INTERVAL_MS,
    DEALER_RESULT_PAUSE_MS,
    dealerReveal,
    nextReveal,
    revealDelay,
    visibleDealer,
    type DealerReveal
} from '../dealerReveal'

const players = [{ id: 'ana', name: 'Aria' }, { id: 'bia', name: 'Borin' }]
// Aria 5 + 6, Borin 7 + 8; a banca mostra o 9 e esconde o 2; o que vem depois é o baralho
const deal = (...rest: string[]) => dealBlackjack('v1', players, ['5H', '6H', '7S', '8S', '9D', '2C', ...rest])
const standBoth = (match: ReturnType<typeof deal>) =>
    applyBlackjackMove(applyBlackjackMove(match, 'ana', { type: 'stand' }), 'bia', { type: 'stand' })

describe('dealerReveal', () => {
    it('lista a carta fechada e cada compra da banca, na ordem', () => {
        // 9 + 2 = 11: compra o 3 (14), o 4 (18) e para
        const before = deal('3C', '4C', 'KC')
        const after = standBoth(before)
        expect(after.table.dealer).toEqual(['9D', '2C', '3C', '4C'])
        expect(dealerReveal(before.table, after.table)).toEqual(['2C', '3C', '4C'])
    })

    it('com a banca já em 17 ou mais só abre a fechada', () => {
        // 9 + K = 19
        const before = dealBlackjack('v1', players, ['5H', '6H', '7S', '8S', '9D', 'KC', '3C'])
        const after = standBoth(before)
        expect(dealerReveal(before.table, after.table)).toEqual(['KC'])
    })

    it('se todos estouram a banca só abre a fechada, sem comprar', () => {
        const solo = dealBlackjack('v1', [{ id: 'ana', name: 'Aria' }], ['KH', 'QH', '9D', '2C', 'KC'])
        const after = applyBlackjackMove(solo, 'ana', { type: 'hit' })
        expect(after.table.seats[0]!.state).toBe('bust')
        expect(dealerReveal(solo.table, after.table)).toEqual(['2C'])
    })

    it('não há o que reencenar enquanto a partida segue, em outra mesa ou quando já chegou encerrada', () => {
        const before = deal('3C', '4C', 'KC')
        const moved = applyBlackjackMove(before, 'ana', { type: 'stand' })
        expect(dealerReveal(before.table, moved.table)).toBeNull()
        const after = standBoth(before)
        expect(dealerReveal(after.table, after.table)).toBeNull()
        const other: BlackjackTable = { ...after.table, id: 'v2' }
        expect(dealerReveal(before.table, other)).toBeNull()
    })
})

describe('passos da reencenação', () => {
    const start: DealerReveal = { base: ['9D'], cards: ['2C', '3C'], shown: 0 }

    it('a fechada continua virada até a primeira aparecer e cada passo mostra mais uma carta', () => {
        expect(visibleDealer(start)).toEqual({ cards: ['9D'], hidden: true })
        const one = nextReveal(start)!
        expect(visibleDealer(one)).toEqual({ cards: ['9D', '2C'], hidden: false })
        const two = nextReveal(one)!
        expect(visibleDealer(two)).toEqual({ cards: ['9D', '2C', '3C'], hidden: false })
    })

    it('depois da última carta espera a pausa e então termina', () => {
        const two = nextReveal(nextReveal(start)!)!
        expect(revealDelay(start)).toBe(DEALER_CARD_INTERVAL_MS)
        expect(revealDelay(two)).toBe(DEALER_RESULT_PAUSE_MS)
        expect(nextReveal(two)).toBeNull()
    })
})
