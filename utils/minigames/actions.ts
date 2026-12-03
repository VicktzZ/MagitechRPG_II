/**
 * Os pedidos da rota dos minijogos (`POST /api/campaign/[id]/minigame`), sem banco: ler o corpo, conferir quem pode sentar e
 * aplicar o pedido a uma mesa aberta com as permissões de quem pediu.
 */
import { badRequest, conflict, forbidden } from '@utils/api/errors'
import { isValidId } from '@utils/api/input'
import {
    applyBlackjackMove,
    BLACKJACK_MAX_SEATS,
    BLACKJACK_MIN_SEATS,
    removeBlackjackSeat,
    skipBlackjackTurn,
    startBlackjack,
    type BlackjackMatch,
    type BlackjackMove
} from './blackjack'
import {
    applyDominoMove,
    DOMINO_MAX_SEATS,
    DOMINO_MIN_SEATS,
    removeDominoSeat,
    skipDominoTurn,
    startDomino,
    type DominoMatch,
    type DominoMove
} from './domino'
import { applyMove, MAX_SEATS, MIN_SEATS, removeSeat, skipTurn, startMatch, type LiarsDiceMatch, type LiarsDiceMove, type Roll } from './liarsDice'
import {
    PIANO_KEYS,
    PIANO_MAX_NOTES,
    PIANO_MAX_SEATS,
    PIANO_MIN_SEATS,
    removePianoSeat,
    repeatMelody,
    skipPianoTurn,
    startPiano,
    type PianoMatch,
    type PianoMove
} from './piano'
import {
    applyPoolShot,
    POOL_MAX_SEATS,
    POOL_MIN_SEATS,
    removePoolSeat,
    skipPoolTurn,
    startPool,
    type PoolMatch,
    type PoolMove
} from './pool'
import type { RandomInt } from './shuffle'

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
    },
    blackjack: {
        name: 'Vinte e um',
        min: BLACKJACK_MIN_SEATS,
        max: BLACKJACK_MAX_SEATS,
        about: 'Cada um contra a banca: peça cartas ou pare, e chegue mais perto de 21 sem passar. Sem aposta.'
    },
    piano: {
        name: 'Piano',
        min: PIANO_MIN_SEATS,
        max: PIANO_MAX_SEATS,
        about: 'Na sua vez, ouça a melodia e repita no teclado. Ela cresce a cada volta; quem erra sai.'
    },
    pool: {
        name: 'Sinuca',
        min: POOL_MIN_SEATS,
        max: POOL_MAX_SEATS,
        about: 'Como o 8 Ball Pool: lisas contra listradas, falta dá a branca na mão e a bola 8, na caçapa cantada, decide. Um contra um, ou em duplas.'
    }
} as const

export type GameId = keyof typeof GAMES
export type MinigameMatch = LiarsDiceMatch | DominoMatch | BlackjackMatch | PianoMatch | PoolMatch
export type MinigameTable = MinigameMatch['table']
export type MinigameMove = LiarsDiceMove | DominoMove | BlackjackMove | PianoMove | PoolMove

export const isDomino = (match: MinigameMatch): match is DominoMatch => match.table.game === 'domino'
const isBlackjack = (match: MinigameMatch): match is BlackjackMatch => match.table.game === 'blackjack'
const isPiano = (match: MinigameMatch): match is PianoMatch => match.table.game === 'piano'
const isPool = (match: MinigameMatch): match is PoolMatch => match.table.game === 'pool'
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isNote = (note: unknown): note is number => typeof note === 'number' && Number.isInteger(note) && note >= 0 && note < PIANO_KEYS
const isGameId = (value: unknown): value is GameId => typeof value === 'string' && Object.keys(GAMES).includes(value)

/** Distribui uma partida nova do jogo escolhido */
export function newMatch(
    game: GameId,
    id: string,
    players: ReadonlyArray<{ id: string; name: string }>,
    roll: Roll,
    pick: RandomInt
): MinigameMatch {
    if (game === 'domino') return startDomino(id, players, pick)
    if (game === 'blackjack') return startBlackjack(id, players, pick)
    if (game === 'piano') return startPiano(id, players, pick)
    if (game === 'pool') return startPool(id, players, pick)
    return startMatch(id, players, roll)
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

/** A branca posta, quando o navegador a manda */
function readCue(value: unknown): Pick<PoolMove, 'cue'> {
    if (value === undefined || value === null) return {}
    const { x, y } = record(value)
    if (!isNumber(x) || !isNumber(y)) throw badRequest('Jogada inválida')
    return { cue: { x, y } }
}

/** A caçapa da bola 8, quando o navegador a manda */
function readPocket(value: unknown): Pick<PoolMove, 'pocket'> {
    if (value === undefined || value === null) return {}
    if (typeof value !== 'number' || !Number.isInteger(value)) throw badRequest('Jogada inválida')
    return { pocket: value }
}

function readMove(value: unknown): MinigameMove {
    const { type, quantity, face, tile, side, notes, angle, power, cue, pocket } = record(value)
    if (type === 'repeat' && Array.isArray(notes) && notes.length <= PIANO_MAX_NOTES && notes.every(isNote)) return { type, notes }
    if (type === 'shoot' && isNumber(angle) && isNumber(power)) return { type, angle, power, ...readCue(cue), ...readPocket(pocket) }
    if (type === 'challenge' || type === 'draw' || type === 'pass' || type === 'hit' || type === 'stand') return { type }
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
            if (!isGameId(game)) throw badRequest('Jogo desconhecido')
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
        if (move.type !== 'play' && move.type !== 'draw' && move.type !== 'pass') throw badRequest('Jogada inválida')
        return applyDominoMove(match, userId, move)
    }
    if (isBlackjack(match)) {
        if (move.type !== 'hit' && move.type !== 'stand') throw badRequest('Jogada inválida')
        return applyBlackjackMove(match, userId, move)
    }
    if (isPiano(match)) {
        if (move.type !== 'repeat') throw badRequest('Jogada inválida')
        return repeatMelody(match, userId, move.notes)
    }
    if (isPool(match)) {
        if (move.type !== 'shoot') throw badRequest('Jogada inválida')
        return applyPoolShot(match, userId, move)
    }
    if (move.type !== 'bid' && move.type !== 'challenge') throw badRequest('Jogada inválida')
    return applyMove(match, userId, move, roll)
}

function leaveMatch(match: MinigameMatch, seatId: string, roll: Roll): MinigameMatch {
    if (isDomino(match)) return removeDominoSeat(match, seatId)
    if (isPiano(match)) return removePianoSeat(match, seatId)
    if (isPool(match)) return removePoolSeat(match, seatId)
    return isBlackjack(match) ? removeBlackjackSeat(match, seatId) : removeSeat(match, seatId, roll)
}

function skipMatch(match: MinigameMatch): MinigameMatch {
    if (isDomino(match)) return skipDominoTurn(match)
    if (isPiano(match)) return skipPianoTurn(match)
    if (isPool(match)) return skipPoolTurn(match)
    return isBlackjack(match) ? skipBlackjackTurn(match) : skipTurn(match)
}

function nextMatch(match: MinigameMatch, action: TableAction, actor: { userId: string; isGM: boolean }, roll: Roll): MinigameMatch {
    if (action.type === 'leave') {
        const target = action.seatId ?? actor.userId
        if (target !== actor.userId && !actor.isGM) throw forbidden('Só o mestre tira outro jogador da mesa')
        return leaveMatch(match, target, roll)
    }

    if (action.type === 'skip' && !actor.isGM) throw forbidden('Só o mestre passa a vez de alguém')
    if (action.matchId !== match.table.id || action.version !== match.table.version) {
        throw conflict('A mesa mudou antes da sua jogada. Confira e jogue de novo')
    }
    if (action.type === 'skip') return skipMatch(match)
    return playMove(match, actor.userId, action.move, roll)
}

/** Aplica o pedido ao jogo que está na mesa; a partida volta do mesmo jogo que entrou */
export function runAction<M extends MinigameMatch>(match: M, action: TableAction, actor: { userId: string; isGM: boolean }, roll: Roll): M {
    return nextMatch(match, action, actor, roll) as M
}
