/**
 * Dados de blefe (dado mentiroso): regras puras. Cada um rola os seus dados escondidos; quem tem a vez dá um lance ("há pelo menos
 * N dados mostrando F na mesa inteira") maior que o anterior, ou duvida do lance. Na dúvida todos mostram: se o lance se confirma,
 * quem duvidou perde um dado; senão, quem deu o lance. Quem fica sem dados sai; o último vence. Não há dado coringa.
 *
 * A mesa (`table`) é pública; as mãos (`hands`) são segredo de cada um. Nada aqui muda a partida recebida.
 */
import { badRequest, conflict } from '@utils/api/errors'

export const MIN_SEATS = 2
export const MAX_SEATS = 8
export const DICE_PER_SEAT = 5

/** Um d6 sorteado; o servidor usa `crypto`, os testes uma lista */
export type Roll = () => number

export interface Seat {
    /** ID do usuário sentado */
    id: string
    name: string
    /** Quantos dados ainda tem; 0 = fora da partida */
    dice: number
}

export type Hands = Record<string, number[]>

export interface Bid {
    seatId: string
    quantity: number
    face: number
}

/** A última dúvida, com as mãos que foram mostradas */
export interface Reveal {
    bidderId: string
    challengerId: string
    quantity: number
    face: number
    /** Quantos dados mostravam a face do lance */
    count: number
    loserId: string
    hands: Hands
}

export interface LiarsDiceTable {
    /** ID da partida: uma jogada de uma partida anterior não vale na nova */
    id: string
    game: 'liarsDice'
    status: 'playing' | 'finished'
    /** Sobe a cada mudança; a jogada diz qual versão o jogador viu */
    version: number
    round: number
    seats: Seat[]
    turnId: string
    bid: Bid | null
    reveal: Reveal | null
    winnerId: string | null
}

export interface LiarsDiceMatch {
    table: LiarsDiceTable
    hands: Hands
}

export type LiarsDiceMove = { type: 'bid'; quantity: number; face: number } | { type: 'challenge' }

const alive = (seats: readonly Seat[]): Seat[] => seats.filter(seat => seat.dice > 0)

export const totalDice = (seats: readonly Seat[]): number => seats.reduce((sum, seat) => sum + seat.dice, 0)

/** Um lance supera o anterior com mais dados, ou com a mesma quantidade e face maior */
export const isHigherBid = (last: Bid | null, quantity: number, face: number): boolean =>
    !last || quantity > last.quantity || (quantity === last.quantity && face > last.face)

/** O próximo assento com dados depois de `seatId`, dando a volta */
function nextAlive(seats: readonly Seat[], seatId: string): string {
    const from = seats.findIndex(seat => seat.id === seatId)
    const ordered = [...seats.slice(from + 1), ...seats.slice(0, from + 1)]
    return alive(ordered)[0]?.id ?? seatId
}

const deal = (seats: readonly Seat[], roll: Roll): Hands =>
    Object.fromEntries(alive(seats).map(seat => [seat.id, Array.from({ length: seat.dice }, () => roll())]))

/** Começa a rodada seguinte (dados novos, sem lance) ou encerra a partida se sobrou um só */
function newRound(table: LiarsDiceTable, seats: Seat[], starterId: string, reveal: Reveal | null, roll: Roll): LiarsDiceMatch {
    const standing = alive(seats)
    const next: LiarsDiceTable = { ...table, seats, bid: null, reveal, version: table.version + 1 }
    if (standing.length < MIN_SEATS) {
        return { table: { ...next, status: 'finished', winnerId: standing[0]?.id ?? null }, hands: {} }
    }
    const turnId = standing.some(seat => seat.id === starterId) ? starterId : nextAlive(seats, starterId)
    return { table: { ...next, round: table.round + 1, turnId }, hands: deal(seats, roll) }
}

function assertPlaying(table: LiarsDiceTable): void {
    if (table.status !== 'playing') throw conflict('A partida já terminou')
}

export function startMatch(id: string, players: ReadonlyArray<Pick<Seat, 'id' | 'name'>>, roll: Roll): LiarsDiceMatch {
    if (players.length < MIN_SEATS || players.length > MAX_SEATS) {
        throw badRequest(`A mesa é de ${MIN_SEATS} a ${MAX_SEATS} jogadores`)
    }
    if (new Set(players.map(player => player.id)).size !== players.length) throw badRequest('Há jogador repetido na mesa')

    const seats = players.map(player => ({ id: player.id, name: player.name, dice: DICE_PER_SEAT }))
    return {
        table: {
            id,
            game: 'liarsDice',
            status: 'playing',
            version: 1,
            round: 1,
            seats,
            turnId: seats[0]!.id,
            bid: null,
            reveal: null,
            winnerId: null
        },
        hands: deal(seats, roll)
    }
}

function placeBid(match: LiarsDiceMatch, seatId: string, quantity: number, face: number): LiarsDiceMatch {
    const { table } = match
    const total = totalDice(table.seats)
    const valid = Number.isInteger(quantity) && quantity >= 1 && quantity <= total && Number.isInteger(face) && face >= 1 && face <= 6
    if (!valid) throw badRequest(`Lance inválido: de 1 a ${total} dados, faces de 1 a 6`)

    if (!isHigherBid(table.bid, quantity, face)) {
        throw badRequest('O lance precisa ser maior: mais dados, ou a mesma quantidade com face maior')
    }

    return {
        ...match,
        table: { ...table, bid: { seatId, quantity, face }, turnId: nextAlive(table.seats, seatId), version: table.version + 1 }
    }
}

function challenge(match: LiarsDiceMatch, seatId: string, roll: Roll): LiarsDiceMatch {
    const { table, hands } = match
    const bid = table.bid
    if (!bid) throw badRequest('Não há lance para duvidar')
    // Só acontece se o mestre passar a vez até voltar a quem deu o lance
    if (bid.seatId === seatId) throw badRequest('Não dá para duvidar do próprio lance')

    const count = Object.values(hands).flat().filter(value => value === bid.face).length
    const loserId = count >= bid.quantity ? seatId : bid.seatId
    const seats = table.seats.map(seat => (seat.id === loserId ? { ...seat, dice: seat.dice - 1 } : seat))
    const reveal: Reveal = {
        bidderId: bid.seatId,
        challengerId: seatId,
        quantity: bid.quantity,
        face: bid.face,
        count,
        loserId,
        hands
    }
    return newRound(table, seats, loserId, reveal, roll)
}

export function applyMove(match: LiarsDiceMatch, seatId: string, move: LiarsDiceMove, roll: Roll): LiarsDiceMatch {
    assertPlaying(match.table)
    if (match.table.turnId !== seatId) throw conflict('Não é a sua vez')
    return move.type === 'bid' ? placeBid(match, seatId, move.quantity, move.face) : challenge(match, seatId, roll)
}

/** Tira alguém da partida (saiu ou o mestre tirou): a rodada recomeça, porque os dados dele deixam a mesa */
export function removeSeat(match: LiarsDiceMatch, seatId: string, roll: Roll): LiarsDiceMatch {
    const { table } = match
    assertPlaying(table)
    if (!table.seats.some(seat => seat.id === seatId && seat.dice > 0)) throw badRequest('Esse jogador não está na mesa')

    const seats = table.seats.map(seat => (seat.id === seatId ? { ...seat, dice: 0 } : seat))
    return newRound(table, seats, table.turnId === seatId ? nextAlive(seats, seatId) : table.turnId, null, roll)
}

/** O mestre passa a vez de quem sumiu; o lance continua valendo */
export function skipTurn(match: LiarsDiceMatch): LiarsDiceMatch {
    const { table } = match
    assertPlaying(table)
    return { ...match, table: { ...table, turnId: nextAlive(table.seats, table.turnId), version: table.version + 1 } }
}
