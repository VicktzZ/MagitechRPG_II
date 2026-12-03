/**
 * Piano de repetir a melodia: regras puras. De 1 a 8, por turnos: quem tem a vez ouve a melodia e a repete no teclado; errou,
 * saiu. Fechada a volta, a melodia ganha uma nota. Vence o último que sobrar; sozinho, joga-se até errar. Na maior melodia o
 * jogo acaba: sozinho é vitória, em grupo empate.
 *
 * Uma nota é o índice da tecla (0 a 7, de Dó a Dó). A melodia da volta é pública (o navegador precisa tocá-la); as notas das
 * voltas seguintes são segredo. O navegador toca e envia o que o jogador repetiu; o servidor confere. Não há prêmio, então quem
 * ler a melodia na rede não ganha nada além de trapacear no jogo. Nada aqui muda a partida recebida.
 */
import { badRequest, conflict } from '@utils/api/errors'
import type { RandomInt } from './shuffle'

export const PIANO_MIN_SEATS = 1
export const PIANO_MAX_SEATS = 8
export const PIANO_KEYS = 8
export const PIANO_MAX_NOTES = 20
const FIRST_NOTES = 3

export interface PianoSeat {
    /** ID do usuário sentado */
    id: string
    name: string
    out: boolean
    /** A maior melodia que repetiu inteira */
    best: number
}

export interface PianoTable {
    id: string
    game: 'piano'
    status: 'playing' | 'finished'
    version: number
    seats: PianoSeat[]
    turnId: string
    /** A melodia da volta */
    melody: number[]
    last: { seatId: string; ok: boolean } | null
    winnerId: string | null
}

export interface PianoMatch {
    table: PianoTable
    hands: Record<string, never>
    /** As notas que ainda vão entrar */
    rest: number[]
}

export interface PianoMove {
    type: 'repeat'
    notes: number[]
}

/** O que foi tocado até aqui: já errou, acertou tudo ou ainda falta */
export function checkNotes(melody: readonly number[], notes: readonly number[]): 'wrong' | 'done' | 'more' {
    if (notes.some((note, index) => note !== melody[index])) return 'wrong'
    return notes.length === melody.length ? 'done' : 'more'
}

export function startPiano(id: string, players: ReadonlyArray<{ id: string; name: string }>, pick: RandomInt): PianoMatch {
    if (players.length < PIANO_MIN_SEATS || players.length > PIANO_MAX_SEATS) {
        throw badRequest(`O piano é de ${PIANO_MIN_SEATS} a ${PIANO_MAX_SEATS} jogadores`)
    }
    if (new Set(players.map(player => player.id)).size !== players.length) throw badRequest('Há jogador repetido na mesa')

    const notes = Array.from({ length: PIANO_MAX_NOTES }, () => pick(PIANO_KEYS))
    return {
        table: {
            id,
            game: 'piano',
            status: 'playing',
            version: 1,
            seats: players.map(player => ({ id: player.id, name: player.name, out: false, best: 0 })),
            turnId: players[0]!.id,
            melody: notes.slice(0, FIRST_NOTES),
            last: null,
            winnerId: null
        },
        hands: {},
        rest: notes.slice(FIRST_NOTES)
    }
}

function assertPlaying(table: PianoTable): void {
    if (table.status !== 'playing') throw conflict('A partida já terminou')
}

const finish = (match: PianoMatch, winnerId: string | null): PianoMatch => ({
    table: { ...match.table, status: 'finished', winnerId },
    hands: {},
    rest: []
})

/** Fecha a partida se já há resultado; senão, passa a vez (se pedido) e aumenta a melodia quando a volta fecha */
function settle(match: PianoMatch, passTurn: boolean): PianoMatch {
    const { table, rest } = match
    const standing = table.seats.filter(seat => !seat.out)
    if (standing.length === 0) return finish(match, null)
    if (table.seats.length > 1 && standing.length === 1) return finish(match, standing[0]!.id)
    if (!passTurn) return match

    const from = table.seats.findIndex(seat => seat.id === table.turnId)
    const next = [...table.seats.slice(from + 1), ...table.seats.slice(0, from + 1)].find(seat => !seat.out)!
    if (table.seats.indexOf(next) > from) return { ...match, table: { ...table, turnId: next.id } }
    if (rest.length === 0) return finish(match, standing.length === 1 ? standing[0]!.id : null)
    return { ...match, table: { ...table, turnId: next.id, melody: [...table.melody, rest[0]!] }, rest: rest.slice(1) }
}

function change(match: PianoMatch, seatId: string, seat: Partial<PianoSeat>, table: Partial<PianoTable>): PianoMatch {
    const seats = match.table.seats.map(item => (item.id === seatId ? { ...item, ...seat } : item))
    return { ...match, table: { ...match.table, ...table, seats, version: match.table.version + 1 } }
}

export function repeatMelody(match: PianoMatch, seatId: string, notes: readonly number[]): PianoMatch {
    assertPlaying(match.table)
    if (match.table.turnId !== seatId) throw conflict('Não é a sua vez')
    const result = checkNotes(match.table.melody, notes)
    if (result === 'more') throw badRequest('Faltam notas')
    const ok = result === 'done'
    return settle(change(match, seatId, ok ? { best: match.table.melody.length } : { out: true }, { last: { seatId, ok } }), true)
}

export function removePianoSeat(match: PianoMatch, seatId: string): PianoMatch {
    assertPlaying(match.table)
    if (!match.table.seats.some(seat => seat.id === seatId && !seat.out)) throw badRequest('Esse jogador não está na mesa')
    return settle(change(match, seatId, { out: true }, { last: null }), match.table.turnId === seatId)
}

/** O mestre passa a vez de quem sumiu, sem eliminar */
export function skipPianoTurn(match: PianoMatch): PianoMatch {
    assertPlaying(match.table)
    return settle(change(match, match.table.turnId, {}, { last: null }), true)
}
