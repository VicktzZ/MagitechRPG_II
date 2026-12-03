/**
 * Os pedidos da rota dos minijogos (`POST /api/campaign/[id]/minigame`), sem banco: ler o corpo, conferir quem pode sentar e
 * aplicar o pedido a uma mesa aberta com as permissões de quem pediu.
 */
import { badRequest, conflict, forbidden } from '@utils/api/errors'
import { isValidId } from '@utils/api/input'
import {
    applyDominoMove,
    DOMINO_MAX_SEATS,
    DOMINO_MIN_SEATS,
    removeDominoSeat,
    skipDominoTurn,
    startDomino,
    type DominoMatch,
    type DominoMove,
    type RandomInt
} from './domino'
import { applyMove, MAX_SEATS, MIN_SEATS, removeSeat, skipTurn, startMatch, type LiarsDiceMatch, type LiarsDiceMove, type Roll } from './liarsDice'

export const DEFAULT_GM_SEAT_NAME = 'Taverneiro'
export const MAX_GM_SEAT_NAME = 40

/** Os jogos que a mesa conhece */
export const GAMES = {
    liarsDice: {
        name: 'Dados de blefe',
        min: MIN_SEATS,
        max: MAX_SEATS,
        about: 'Cada um rola os seus dados escondidos, dá um lance sobre a mesa inteira ou duvida do anterior.'
    },
    domino: {
        name: 'Dominó',
        min: DOMINO_MIN_SEATS,
        max: DOMINO_MAX_SEATS,
        about: 'Sete peças para cada um. Encaixe numa ponta e compre quando não puder; vence quem acabar com as peças.'
    }
} as const

export type GameId = keyof typeof GAMES
export type MinigameMatch = LiarsDiceMatch | DominoMatch
export type MinigameTable = MinigameMatch['table']
export type MinigameMove = LiarsDiceMove | DominoMove

export const isDomino = (match: MinigameMatch): match is DominoMatch => match.table.game === 'domino'

/** Distribui uma partida nova do jogo escolhido */
export function newMatch(
    game: GameId,
    id: string,
    players: ReadonlyArray<{ id: string; name: string }>,
    roll: Roll,
    pick: RandomInt
): MinigameMatch {
    return game === 'domino' ? startDomino(id, players, pick) : startMatch(id, players, roll)
}

/** A versão da mesa que o jogador via ao pedir: se a mesa andou, o pedido não vale */
interface Seen {
    matchId: string
    version: number
}

export type TableAction =
    | ({ type: 'move'; move: MinigameMove } & Seen)
    | ({ type: 'skip' } & Seen)
    | { type: 'leave'; seatId?: string }

export type MinigameAction = TableAction | { type: 'start'; game: GameId; seats: string[]; gmName: string } | { type: 'close' }

const record = (value: unknown): Record<string, unknown> =>
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {}

function readSeen(body: Record<string, unknown>): Seen {
    const { matchId, version } = body
    if (typeof matchId !== 'string' || typeof version !== 'number') throw badRequest('Pedido sem a versão da mesa')
    return { matchId, version }
}

function readMove(value: unknown): MinigameMove {
    const { type, quantity, face, tile, side } = record(value)
    if (type === 'challenge' || type === 'draw' || type === 'pass') return { type }
    if (type === 'bid' && typeof quantity === 'number' && typeof face === 'number') return { type, quantity, face }
    if (type === 'play' && typeof tile === 'string' && (side === 'left' || side === 'right')) return { type, tile, side }
    throw badRequest('Jogada inválida')
}

export function parseMinigameAction(value: unknown): MinigameAction {
    const body = record(value)
    switch (body['type']) {
        case 'start': {
            const seats = body['seats']
            if (!Array.isArray(seats) || seats.length > MAX_SEATS || !seats.every((seat): seat is string => typeof seat === 'string')) {
                throw badRequest('Escolha quem senta à mesa')
            }
            // navegador que ainda não manda o jogo é o de antes do dominó
            const game = body['game'] ?? 'liarsDice'
            if (game !== 'liarsDice' && game !== 'domino') throw badRequest('Jogo desconhecido')
            const name = typeof body['gmName'] === 'string' ? body['gmName'].trim().slice(0, MAX_GM_SEAT_NAME) : ''
            return { type: 'start', game, seats, gmName: name || DEFAULT_GM_SEAT_NAME }
        }
        case 'move':
            return { type: 'move', ...readSeen(body), move: readMove(body['move']) }
        case 'skip':
            return { type: 'skip', ...readSeen(body) }
        case 'leave': {
            const seatId = body['seatId']
            if (seatId === undefined) return { type: 'leave' }
            if (typeof seatId !== 'string') throw badRequest('Jogador inválido')
            return { type: 'leave', seatId }
        }
        case 'close':
            return { type: 'close' }
        default:
            throw badRequest('Ação inválida')
    }
}

/** Sentam jogadores da campanha e, se quiser, o próprio mestre */
export function assertSeatIds(seats: readonly string[], campaign: { players?: ReadonlyArray<{ userId: string }> }, gmId: string): void {
    for (const seat of seats) {
        // o ID vira caminho de documento (a mão de cada um)
        if (!isValidId(seat)) throw badRequest('Jogador inválido')
        if (seat !== gmId && !campaign.players?.some(player => player.userId === seat)) {
            throw badRequest('Há alguém na mesa que não joga nesta campanha')
        }
    }
}

function playMove(match: MinigameMatch, userId: string, move: MinigameMove, roll: Roll): MinigameMatch {
    if (isDomino(match)) {
        if (move.type === 'bid' || move.type === 'challenge') throw badRequest('Jogada inválida')
        return applyDominoMove(match, userId, move)
    }
    if (move.type !== 'bid' && move.type !== 'challenge') throw badRequest('Jogada inválida')
    return applyMove(match, userId, move, roll)
}

function nextMatch(match: MinigameMatch, action: TableAction, actor: { userId: string; isGM: boolean }, roll: Roll): MinigameMatch {
    if (action.type === 'leave') {
        const target = action.seatId ?? actor.userId
        if (target !== actor.userId && !actor.isGM) throw forbidden('Só o mestre tira outro jogador da mesa')
        return isDomino(match) ? removeDominoSeat(match, target) : removeSeat(match, target, roll)
    }

    if (action.type === 'skip' && !actor.isGM) throw forbidden('Só o mestre passa a vez de alguém')
    if (action.matchId !== match.table.id || action.version !== match.table.version) {
        throw conflict('A mesa mudou antes da sua jogada. Confira e jogue de novo')
    }
    if (action.type === 'skip') return isDomino(match) ? skipDominoTurn(match) : skipTurn(match)
    return playMove(match, actor.userId, action.move, roll)
}

/** Aplica o pedido ao jogo que está na mesa; a partida volta do mesmo jogo que entrou */
export function runAction<M extends MinigameMatch>(match: M, action: TableAction, actor: { userId: string; isGM: boolean }, roll: Roll): M {
    return nextMatch(match, action, actor, roll) as M
}
