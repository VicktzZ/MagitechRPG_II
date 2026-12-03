/**
 * Dominó: regras puras. Duplo seis, individual, de 2 a 4: sete peças para cada um e o resto no monte. Começa quem tem a maior
 * dupla (sem dupla, a peça de mais pontos) e abre com a peça que quiser. Quem tem a vez encaixa uma peça numa ponta; sem peça
 * que encaixe, compra do monte até conseguir, e com o monte vazio passa. Vence quem acaba com as peças; se ninguém puder jogar
 * e o monte tiver acabado, vence quem tiver menos pontos na mão (empate não tem vencedor). Uma partida é uma rodada só.
 *
 * Uma peça é o texto `"a-b"` (o Firestore não aceita lista dentro de lista); na mesa ela está virada como aparece, da esquerda
 * para a direita. A mesa (`table`) é pública; as mãos e o monte são segredo. Nada aqui muda a partida recebida.
 */
import { badRequest, conflict } from '@utils/api/errors'

export const DOMINO_MIN_SEATS = 2
export const DOMINO_MAX_SEATS = 4
const HAND_SIZE = 7

/** Um inteiro de 0 a `n - 1`; o servidor usa `crypto`, os testes uma regra fixa */
export type RandomInt = (n: number) => number

export type Side = 'left' | 'right'

export interface DominoSeat {
    /** ID do usuário sentado */
    id: string
    name: string
    /** Quantas peças tem na mão */
    tiles: number
    /** Saiu da partida (ou o mestre tirou) */
    out: boolean
}

export interface DominoTable {
    id: string
    game: 'domino'
    status: 'playing' | 'finished'
    version: number
    seats: DominoSeat[]
    turnId: string
    board: string[]
    /** Quantas peças há no monte */
    boneyard: number
    last: { seatId: string; kind: 'play' | 'draw' | 'pass'; tile?: string } | null
    /** A partida acabou porque ninguém podia jogar */
    blocked: boolean
    /** As mãos que sobraram, mostradas no fim */
    reveal: Record<string, string[]> | null
    winnerId: string | null
}

export interface DominoMatch {
    table: DominoTable
    hands: Record<string, string[]>
    boneyard: string[]
}

export type DominoMove = { type: 'play'; tile: string; side: Side } | { type: 'draw' } | { type: 'pass' }

const halves = (tile: string): [number, number] => [Number(tile[0]), Number(tile[2])]
const flip = (tile: string): string => `${tile[2]}-${tile[0]}`
export const pips = (hand: readonly string[]): number => hand.reduce((sum, tile) => sum + halves(tile)[0] + halves(tile)[1], 0)

/** Os números abertos nas duas pontas; só vale com peça na mesa */
export const leftEnd = (board: readonly string[]): number => halves(board[0]!)[0]
export const rightEnd = (board: readonly string[]): number => halves(board[board.length - 1]!)[1]

/** Em que pontas a peça encaixa; com a mesa vazia qualquer uma abre */
export function playableSides(board: readonly string[], tile: string): Side[] {
    if (board.length === 0) return ['right']
    const values = halves(tile)
    const sides: Side[] = []
    if (values.includes(leftEnd(board))) sides.push('left')
    if (values.includes(rightEnd(board))) sides.push('right')
    return sides
}

export const canPlayAny = (board: readonly string[], hand: readonly string[]): boolean =>
    hand.some(tile => playableSides(board, tile).length > 0)

const active = (seats: readonly DominoSeat[]): DominoSeat[] => seats.filter(seat => !seat.out)

function nextActive(seats: readonly DominoSeat[], seatId: string): string {
    const from = seats.findIndex(seat => seat.id === seatId)
    const ordered = [...seats.slice(from + 1), ...seats.slice(0, from + 1)]
    return active(ordered)[0]?.id ?? seatId
}

function finish(match: DominoMatch, winnerId: string | null, blocked: boolean): DominoMatch {
    const { table, hands } = match
    return {
        table: { ...table, status: 'finished', winnerId, blocked, reveal: hands, boneyard: 0 },
        hands: {},
        boneyard: []
    }
}

/** Fecha a partida travada: monte vazio e ninguém com peça que encaixe */
function settle(match: DominoMatch): DominoMatch {
    const { table, hands, boneyard } = match
    const standing = active(table.seats)
    if (boneyard.length > 0 || standing.some(seat => canPlayAny(table.board, hands[seat.id] ?? []))) return match

    const scores = standing.map(seat => ({ id: seat.id, score: pips(hands[seat.id] ?? []) }))
    const best = Math.min(...scores.map(entry => entry.score))
    const winners = scores.filter(entry => entry.score === best)
    return finish(match, winners.length === 1 ? winners[0]!.id : null, true)
}

function assertPlaying(table: DominoTable): void {
    if (table.status !== 'playing') throw conflict('A partida já terminou')
}

export function startDomino(id: string, players: ReadonlyArray<{ id: string; name: string }>, pick: RandomInt): DominoMatch {
    if (players.length < DOMINO_MIN_SEATS || players.length > DOMINO_MAX_SEATS) {
        throw badRequest(`O dominó é de ${DOMINO_MIN_SEATS} a ${DOMINO_MAX_SEATS} jogadores`)
    }
    if (new Set(players.map(player => player.id)).size !== players.length) throw badRequest('Há jogador repetido na mesa')

    const deck: string[] = []
    for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) deck.push(`${a}-${b}`)
    // embaralha já aqui: o monte é comprado em ordem
    for (let i = deck.length - 1; i > 0; i--) {
        const j = pick(i + 1)
        const swap = deck[i]!
        deck[i] = deck[j]!
        deck[j] = swap
    }

    const hands = Object.fromEntries(players.map((player, index) => [player.id, deck.slice(index * HAND_SIZE, (index + 1) * HAND_SIZE)]))
    const boneyard = deck.slice(players.length * HAND_SIZE)
    // qualquer dupla vale mais que qualquer peça simples
    const rank = (tile: string): number => pips([tile]) + (tile[0] === tile[2] ? 100 : 0)
    const best = (playerId: string): number => Math.max(...hands[playerId]!.map(rank))
    const starter = players.reduce((leader, player) => (best(player.id) > best(leader.id) ? player : leader))

    return {
        table: {
            id,
            game: 'domino',
            status: 'playing',
            version: 1,
            seats: players.map(player => ({ id: player.id, name: player.name, tiles: HAND_SIZE, out: false })),
            turnId: starter.id,
            board: [],
            boneyard: boneyard.length,
            last: null,
            blocked: false,
            reveal: null,
            winnerId: null
        },
        hands,
        boneyard
    }
}

export function applyDominoMove(match: DominoMatch, seatId: string, move: DominoMove): DominoMatch {
    const { table, hands, boneyard } = match
    assertPlaying(table)
    if (table.turnId !== seatId) throw conflict('Não é a sua vez')
    const hand = hands[seatId] ?? []
    const version = table.version + 1
    const withCount = (count: number): DominoSeat[] =>
        table.seats.map(seat => (seat.id === seatId ? { ...seat, tiles: count } : seat))

    if (move.type === 'play') {
        if (!hand.includes(move.tile)) throw badRequest('Essa peça não está na sua mão')
        if (!playableSides(table.board, move.tile).includes(move.side)) throw badRequest('Essa peça não encaixa nessa ponta')

        const [a, b] = halves(move.tile)
        let board: string[]
        if (table.board.length === 0) board = [move.tile]
        else if (move.side === 'left') board = [b === leftEnd(table.board) ? move.tile : flip(move.tile), ...table.board]
        else board = [...table.board, a === rightEnd(table.board) ? move.tile : flip(move.tile)]

        const rest = hand.filter(tile => tile !== move.tile)
        const next: DominoMatch = {
            table: {
                ...table,
                board,
                version,
                seats: withCount(rest.length),
                turnId: nextActive(table.seats, seatId),
                last: { seatId, kind: 'play', tile: move.tile }
            },
            hands: { ...hands, [seatId]: rest },
            boneyard
        }
        return rest.length === 0 ? finish(next, seatId, false) : settle(next)
    }

    if (canPlayAny(table.board, hand)) throw badRequest('Você tem peça que encaixa')

    if (move.type === 'draw') {
        if (boneyard.length === 0) throw badRequest('O monte acabou: passe a vez')
        const grown = [...hand, boneyard[0]!]
        return settle({
            table: { ...table, version, seats: withCount(grown.length), boneyard: boneyard.length - 1, last: { seatId, kind: 'draw' } },
            hands: { ...hands, [seatId]: grown },
            boneyard: boneyard.slice(1)
        })
    }

    if (boneyard.length > 0) throw badRequest('Ainda há peças no monte: compre')
    return {
        ...match,
        table: { ...table, version, turnId: nextActive(table.seats, seatId), last: { seatId, kind: 'pass' } }
    }
}

/** Tira alguém da partida: as peças dele voltam ao monte */
export function removeDominoSeat(match: DominoMatch, seatId: string): DominoMatch {
    const { table } = match
    assertPlaying(table)
    if (!table.seats.some(seat => seat.id === seatId && !seat.out)) throw badRequest('Esse jogador não está na mesa')

    const seats = table.seats.map(seat => (seat.id === seatId ? { ...seat, out: true, tiles: 0 } : seat))
    const { [seatId]: returned = [], ...hands } = match.hands
    const boneyard = [...match.boneyard, ...returned]
    const next: DominoMatch = {
        table: {
            ...table,
            seats,
            version: table.version + 1,
            boneyard: boneyard.length,
            turnId: table.turnId === seatId ? nextActive(seats, seatId) : table.turnId,
            last: null
        },
        hands,
        boneyard
    }
    const standing = active(seats)
    return standing.length < DOMINO_MIN_SEATS ? finish(next, standing[0]?.id ?? null, false) : settle(next)
}

/** O mestre passa a vez de quem sumiu */
export function skipDominoTurn(match: DominoMatch): DominoMatch {
    const { table } = match
    assertPlaying(table)
    return { ...match, table: { ...table, turnId: nextActive(table.seats, table.turnId), version: table.version + 1 } }
}
