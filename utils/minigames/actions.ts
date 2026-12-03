/**
 * Os pedidos da rota dos minijogos (`POST /api/campaign/[id]/minigame`), sem banco: ler o corpo, conferir quem pode sentar e
 * aplicar o pedido a uma mesa aberta com as permissões de quem pediu.
 */
import { badRequest, conflict, forbidden } from '@utils/api/errors'
import { isValidId } from '@utils/api/input'
import { applyMove, MAX_SEATS, removeSeat, skipTurn, type LiarsDiceMatch, type LiarsDiceMove, type Roll } from './liarsDice'

export const DEFAULT_GM_SEAT_NAME = 'Taverneiro'
export const MAX_GM_SEAT_NAME = 40

/** A versão da mesa que o jogador via ao pedir: se a mesa andou, o pedido não vale */
interface Seen {
    matchId: string
    version: number
}

export type TableAction =
    | ({ type: 'move'; move: LiarsDiceMove } & Seen)
    | ({ type: 'skip' } & Seen)
    | { type: 'leave'; seatId?: string }

export type MinigameAction = TableAction | { type: 'start'; seats: string[]; gmName: string } | { type: 'close' }

const record = (value: unknown): Record<string, unknown> =>
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {}

function readSeen(body: Record<string, unknown>): Seen {
    const { matchId, version } = body
    if (typeof matchId !== 'string' || typeof version !== 'number') throw badRequest('Pedido sem a versão da mesa')
    return { matchId, version }
}

function readMove(value: unknown): LiarsDiceMove {
    const { type, quantity, face } = record(value)
    if (type === 'challenge') return { type }
    if (type === 'bid' && typeof quantity === 'number' && typeof face === 'number') return { type, quantity, face }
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
            const name = typeof body['gmName'] === 'string' ? body['gmName'].trim().slice(0, MAX_GM_SEAT_NAME) : ''
            return { type: 'start', seats, gmName: name || DEFAULT_GM_SEAT_NAME }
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

export function runAction(
    match: LiarsDiceMatch,
    action: TableAction,
    actor: { userId: string; isGM: boolean },
    roll: Roll
): LiarsDiceMatch {
    if (action.type === 'leave') {
        const target = action.seatId ?? actor.userId
        if (target !== actor.userId && !actor.isGM) throw forbidden('Só o mestre tira outro jogador da mesa')
        return removeSeat(match, target, roll)
    }

    if (action.type === 'skip' && !actor.isGM) throw forbidden('Só o mestre passa a vez de alguém')
    if (action.matchId !== match.table.id || action.version !== match.table.version) {
        throw conflict('A mesa mudou antes da sua jogada. Confira e jogue de novo')
    }
    return action.type === 'skip' ? skipTurn(match) : applyMove(match, actor.userId, action.move, roll)
}
