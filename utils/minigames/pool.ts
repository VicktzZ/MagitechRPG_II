/**
 * Sinuca simples, por turnos: regras puras sobre a física de `poolPhysics.ts`. Dois jogadores, ou quatro em duplas, a branca e
 * sete bolas. Cada bola encaçapada vale um ponto e dá outra tacada; sem encaçapar, passa a vez. Branca na caçapa é falta: ela
 * volta ao lugar de saída, o que caiu na mesma tacada conta para o adversário e a vez passa. Acabadas as bolas, vence quem (ou a
 * dupla que) tiver mais pontos.
 *
 * A ordem dos assentos é a da roda, e os assentos pares e ímpares formam as duas equipes: em duplas, o 1º com o 3º contra o 2º
 * com o 4º. Quem sai da dupla deixa a vez dele para o parceiro; saindo a equipe inteira, a outra vence.
 *
 * Não há segredo: a mesa inteira é pública. O navegador manda ângulo e força; o servidor simula. Nada aqui muda a partida
 * recebida.
 */
import { badRequest, conflict } from '@utils/api/errors'
import { BALL_RADIUS, simulateShot, TABLE_HEIGHT, type Ball } from './poolPhysics'
import type { RandomInt } from './shuffle'

export const POOL_MIN_SEATS = 2
export const POOL_MAX_SEATS = 4
export const isPoolSize = (count: number): boolean => count === POOL_MIN_SEATS || count === POOL_MAX_SEATS
export const POOL_MIN_POWER = 0.05
const CUE_SPOT = { x: 50, y: TABLE_HEIGHT / 2 }
/** Onde cada bola do triângulo fica, em colunas e meias linhas a partir da ponta */
const RACK: ReadonlyArray<readonly [number, number]> = [[0, 0], [1, -1], [1, 1], [2, -2], [2, 0], [2, 2], [3, -1]]

export interface PoolSeat {
    /** ID do usuário sentado */
    id: string
    name: string
    score: number
    out: boolean
}

export interface PoolTable {
    id: string
    game: 'pool'
    status: 'playing' | 'finished'
    version: number
    seats: PoolSeat[]
    turnId: string
    /** A posição da vez na roda (mesa aberta antes das duplas não tem) */
    slot?: number
    balls: Ball[]
    /** A última tacada: de onde saiu (para o navegador animar) e o que deu */
    last: { seatId: string; angle: number; power: number; pocketed: number[]; foul: boolean; from: Ball[] } | null
    winnerId: string | null
}

export interface PoolMatch {
    table: PoolTable
    hands: Record<string, never>
}

export interface PoolMove {
    type: 'shoot'
    angle: number
    power: number
}

/** As sete bolas em triângulo, com uma folga sorteada para a abertura não ser sempre igual */
const rack = (pick: RandomInt): Ball[] =>
    RACK.map(([column, row], index) => ({
        id: index + 1,
        x: 140 + column * 4.5 + pick(10) / 100,
        y: TABLE_HEIGHT / 2 + row * 2.6 + pick(10) / 100,
        pocketed: false
    }))

export function startPool(id: string, players: ReadonlyArray<{ id: string; name: string }>, pick: RandomInt): PoolMatch {
    if (!isPoolSize(players.length)) throw badRequest('A sinuca é de 2 jogadores, ou de 4 em duplas')
    if (new Set(players.map(player => player.id)).size !== players.length) throw badRequest('Há jogador repetido na mesa')
    return {
        table: {
            id,
            game: 'pool',
            status: 'playing',
            version: 1,
            seats: players.map(player => ({ id: player.id, name: player.name, score: 0, out: false })),
            turnId: players[0]!.id,
            slot: 0,
            balls: [{ id: 0, ...CUE_SPOT, pocketed: false }, ...rack(pick)],
            last: null,
            winnerId: null
        },
        hands: {}
    }
}

function assertPlaying(table: PoolTable): void {
    if (table.status !== 'playing') throw conflict('A partida já terminou')
}

/** A equipe de um assento: 0 ou 1. Com dois jogadores, cada um é a sua */
export const teamOf = (table: Pick<PoolTable, 'seats'>, seatId: string): number => table.seats.findIndex(seat => seat.id === seatId) % 2

export const teamSeats = (table: Pick<PoolTable, 'seats'>, team: number): PoolSeat[] => table.seats.filter((_, index) => index % 2 === team)

export const teamScore = (table: Pick<PoolTable, 'seats'>, team: number): number =>
    teamSeats(table, team).reduce((total, seat) => total + seat.score, 0)

/** Quem dá a tacada numa posição da roda: o dono dela ou, se saiu, o parceiro */
function holder(seats: readonly PoolSeat[], slot: number): string {
    const owner = seats[slot]!
    return owner.out ? seats[(slot + 2) % seats.length]!.id : owner.id
}

/** A próxima posição da roda, sempre da outra equipe */
function passTurn(table: PoolTable): { slot: number; turnId: string } {
    const current = table.slot ?? table.seats.findIndex(seat => seat.id === table.turnId)
    const slot = (current + 1) % table.seats.length
    return { slot, turnId: holder(table.seats, slot) }
}

/** Um jogador ainda à mesa da equipe, para dizer quem venceu */
const standing = (seats: readonly PoolSeat[], team: number): PoolSeat | undefined => teamSeats({ seats: [...seats] }, team).find(seat => !seat.out)

/** Onde a branca volta: o lugar de saída, ou o primeiro ponto livre atrás dele */
function freeSpot(balls: readonly Ball[]): { x: number; y: number } {
    const others = balls.filter(ball => ball.id !== 0 && !ball.pocketed)
    let x = CUE_SPOT.x
    while (others.some(ball => Math.hypot(ball.x - x, ball.y - CUE_SPOT.y) < BALL_RADIUS * 2)) x -= BALL_RADIUS
    return { x, y: CUE_SPOT.y }
}

export function applyPoolShot(match: PoolMatch, seatId: string, move: PoolMove): PoolMatch {
    const { table } = match
    assertPlaying(table)
    if (table.turnId !== seatId) throw conflict('Não é a sua vez')
    if (!Number.isFinite(move.angle)) throw badRequest('Mira inválida')
    if (!(move.power >= POOL_MIN_POWER && move.power <= 1)) throw badRequest('Força inválida')

    const shot = simulateShot(table.balls, move.angle, move.power)
    const foul = shot.pocketed.includes(0)
    const pocketed = shot.pocketed.filter(id => id !== 0)
    const passed = passTurn(table)
    // na falta os pontos vão para o próximo da roda, que é da outra equipe
    const scorer = foul ? passed.turnId : seatId
    const seats = table.seats.map(seat => (seat.id === scorer ? { ...seat, score: seat.score + pocketed.length } : seat))
    const balls = foul ? shot.balls.map(ball => (ball.id === 0 ? { id: 0, ...freeSpot(shot.balls), pocketed: false } : ball)) : shot.balls
    const again = !foul && pocketed.length > 0
    const next: PoolTable = {
        ...table,
        ...(again ? {} : passed),
        version: table.version + 1,
        seats,
        balls,
        last: { seatId, angle: move.angle, power: move.power, pocketed, foul, from: table.balls }
    }

    if (balls.some(ball => ball.id !== 0 && !ball.pocketed)) return { table: next, hands: {} }
    const lead = teamScore(next, 0) - teamScore(next, 1)
    const winnerId = lead === 0 ? null : (standing(seats, lead > 0 ? 0 : 1)?.id ?? null)
    return { table: { ...next, status: 'finished', winnerId }, hands: {} }
}

/** Quem sai deixa a vez para o parceiro; sem ninguém na equipe (ou jogando um contra um), a outra vence */
export function removePoolSeat(match: PoolMatch, seatId: string): PoolMatch {
    const { table } = match
    assertPlaying(table)
    if (!table.seats.some(seat => seat.id === seatId && !seat.out)) throw badRequest('Esse jogador não está na mesa')
    const seats = table.seats.map(seat => (seat.id === seatId ? { ...seat, out: true } : seat))
    const team = teamOf(table, seatId)
    const next: PoolTable = { ...table, seats, version: table.version + 1, last: null }

    if (!standing(seats, team)) {
        return { table: { ...next, status: 'finished', winnerId: standing(seats, 1 - team)!.id }, hands: {} }
    }
    const slot = table.slot ?? table.seats.findIndex(seat => seat.id === table.turnId)
    return { table: { ...next, slot, turnId: holder(seats, slot) }, hands: {} }
}

export function skipPoolTurn(match: PoolMatch): PoolMatch {
    const { table } = match
    assertPlaying(table)
    return { table: { ...table, ...passTurn(table), version: table.version + 1, last: null }, hands: {} }
}
