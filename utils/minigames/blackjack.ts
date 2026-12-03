/**
 * Vinte e um contra a banca: regras puras. Um baralho de 52, de 1 a 8 jogadores, uma rodada por partida. Cada um recebe duas
 * cartas abertas; a banca, uma aberta e uma fechada. Na sua vez o jogador pede carta ou para; passar de 21 estoura e chegar a 21
 * para sozinho. Depois do último, a banca abre a fechada e pede até ter 17 ou mais. 21 nas duas primeiras cartas ganha de
 * qualquer outro 21; se a banca o tem, a rodada acaba na distribuição. Não há aposta, dobrar nem dividir.
 *
 * Uma carta é o texto valor + naipe (`"AH"`, `"10S"`; naipes S, H, D, C). A mesa (`table`) é pública; o baralho e a carta fechada
 * são segredo. Nada aqui muda a partida recebida.
 */
import { badRequest, conflict } from '@utils/api/errors'
import { shuffle, type RandomInt } from './shuffle'

export const BLACKJACK_MIN_SEATS = 1
export const BLACKJACK_MAX_SEATS = 8
const DEALER_STANDS_AT = 17

export type BlackjackResult = 'win' | 'lose' | 'push'

export interface BlackjackSeat {
    /** ID do usuário sentado */
    id: string
    name: string
    cards: string[]
    state: 'playing' | 'stood' | 'bust' | 'blackjack' | 'out'
    /** Preenchido no fim; quem saiu fica sem */
    result: BlackjackResult | null
}

export interface BlackjackTable {
    id: string
    game: 'blackjack'
    status: 'playing' | 'finished'
    version: number
    seats: BlackjackSeat[]
    turnId: string
    /** As cartas abertas da banca; no fim, todas */
    dealer: string[]
}

export interface BlackjackMatch {
    table: BlackjackTable
    /** Não há mão secreta: as cartas dos jogadores ficam na mesa */
    hands: Record<string, never>
    deck: string[]
    /** A carta fechada da banca; `null` depois de aberta */
    hole: string | null
}

export type BlackjackMove = { type: 'hit' } | { type: 'stand' }

const rank = (card: string): string => card.slice(0, -1)

/** O valor da mão: figuras valem 10, e um ás vale 11 enquanto não estourar */
export function handValue(cards: readonly string[]): number {
    let total = 0
    let aces = 0
    for (const card of cards) {
        const value = rank(card)
        if (value === 'A') aces++
        total += value === 'A' ? 1 : ['J', 'Q', 'K'].includes(value) ? 10 : Number(value)
    }
    return aces > 0 && total + 10 <= 21 ? total + 10 : total
}

const isNatural = (cards: readonly string[]): boolean => cards.length === 2 && handValue(cards) === 21

function resultOf(seat: BlackjackSeat, dealer: readonly string[]): BlackjackResult | null {
    if (seat.state === 'out') return null
    if (seat.state === 'bust') return 'lose'
    if (seat.state === 'blackjack') return isNatural(dealer) ? 'push' : 'win'
    if (isNatural(dealer)) return 'lose'
    const mine = handValue(seat.cards)
    const house = handValue(dealer)
    if (house > 21 || mine > house) return 'win'
    return mine === house ? 'push' : 'lose'
}

/** A banca abre a fechada, pede o que precisar e compara */
function finish(match: BlackjackMatch): BlackjackMatch {
    const dealer = [...match.table.dealer, ...(match.hole ? [match.hole] : [])]
    const deck = [...match.deck]
    // sem ninguém parado abaixo de 22 não há com quem disputar
    if (match.table.seats.some(seat => seat.state === 'stood')) {
        while (handValue(dealer) < DEALER_STANDS_AT) dealer.push(deck.shift()!)
    }
    const seats = match.table.seats.map(seat => ({ ...seat, result: resultOf(seat, dealer) }))
    return { table: { ...match.table, status: 'finished', seats, dealer }, hands: {}, deck: [], hole: null }
}

/** Passa a vez ao próximo que ainda joga, a partir de quem a tem; sem ninguém, é a vez da banca */
function advance(match: BlackjackMatch): BlackjackMatch {
    const { seats, turnId } = match.table
    const from = Math.max(seats.findIndex(seat => seat.id === turnId), 0)
    const next = [...seats.slice(from), ...seats.slice(0, from)].find(seat => seat.state === 'playing')
    return next ? { ...match, table: { ...match.table, turnId: next.id } } : finish(match)
}

/** Distribui um baralho já na ordem; `startBlackjack` embaralha */
export function dealBlackjack(id: string, players: ReadonlyArray<{ id: string; name: string }>, cards: readonly string[]): BlackjackMatch {
    if (players.length < BLACKJACK_MIN_SEATS || players.length > BLACKJACK_MAX_SEATS) {
        throw badRequest(`O vinte e um é de ${BLACKJACK_MIN_SEATS} a ${BLACKJACK_MAX_SEATS} jogadores`)
    }
    if (new Set(players.map(player => player.id)).size !== players.length) throw badRequest('Há jogador repetido na mesa')

    const seats: BlackjackSeat[] = players.map((player, index) => {
        const hand = cards.slice(index * 2, index * 2 + 2)
        return { id: player.id, name: player.name, cards: hand, state: isNatural(hand) ? 'blackjack' : 'playing', result: null }
    })
    const [up, hole, ...deck] = cards.slice(players.length * 2)
    const match: BlackjackMatch = {
        table: { id, game: 'blackjack', status: 'playing', version: 1, seats, turnId: seats[0]!.id, dealer: [up] },
        hands: {},
        deck,
        hole
    }
    return isNatural([up, hole]) ? finish(match) : advance(match)
}

export function startBlackjack(id: string, players: ReadonlyArray<{ id: string; name: string }>, pick: RandomInt): BlackjackMatch {
    const values = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
    const deck = ['S', 'H', 'D', 'C'].flatMap(suit => values.map(value => value + suit))
    return dealBlackjack(id, players, shuffle(deck, pick))
}

function assertPlaying(table: BlackjackTable): void {
    if (table.status !== 'playing') throw conflict('A partida já terminou')
}

/** Troca um assento, sobe a versão e passa a vez se quem a tinha não joga mais */
function update(match: BlackjackMatch, seatId: string, change: Partial<BlackjackSeat>): BlackjackMatch {
    const { table } = match
    const seats = table.seats.map(seat => (seat.id === seatId ? { ...seat, ...change } : seat))
    return advance({ ...match, table: { ...table, seats, version: table.version + 1 } })
}

export function applyBlackjackMove(match: BlackjackMatch, seatId: string, move: BlackjackMove): BlackjackMatch {
    assertPlaying(match.table)
    if (match.table.turnId !== seatId) throw conflict('Não é a sua vez')
    if (move.type === 'stand') return update(match, seatId, { state: 'stood' })

    const [card, ...deck] = match.deck
    const cards = [...match.table.seats.find(seat => seat.id === seatId)!.cards, card]
    const value = handValue(cards)
    return update({ ...match, deck }, seatId, { cards, state: value > 21 ? 'bust' : value === 21 ? 'stood' : 'playing' })
}

export function removeBlackjackSeat(match: BlackjackMatch, seatId: string): BlackjackMatch {
    assertPlaying(match.table)
    if (!match.table.seats.some(seat => seat.id === seatId && seat.state !== 'out')) throw badRequest('Esse jogador não está na mesa')
    return update(match, seatId, { state: 'out', cards: [] })
}

/** O mestre passa a vez de quem sumiu: é parar por ele */
export function skipBlackjackTurn(match: BlackjackMatch): BlackjackMatch {
    assertPlaying(match.table)
    return update(match, match.table.turnId, { state: 'stood' })
}
