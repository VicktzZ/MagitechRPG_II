/**
 * Sinuca no padrão do 8 Ball Pool, por turnos: regras puras sobre a física de `poolPhysics.ts`. A branca e 15 bolas: 1 a 7 lisas,
 * 9 a 15 listradas e a 8 preta. Dois jogadores, ou quatro em duplas (a dupla divide o grupo).
 *
 * - **Abertura**: quem abre põe a branca atrás da linha de saída. Vale se alguma bola cai ou se ao menos 4 bolas batem numa tabela;
 *   senão é falta. A mesa continua **aberta**: ninguém tem grupo ainda. Se a 8 cai na abertura, volta ao centro e o jogo segue.
 * - **Mesa aberta**: a primeira bola encaçapada numa tacada limpa define o grupo de quem jogou (a outra equipe fica com o outro).
 *   Com a mesa aberta não se pode tocar na 8 primeiro.
 * - **Tacada limpa**: a primeira bola que a branca toca é do grupo de quem joga (ou a 8, depois de limpar o grupo) e, depois do
 *   contato, alguma bola cai ou bate numa tabela. Encaçapar uma bola do próprio grupo dá outra tacada; só do adversário, não;
 *   as bolas encaçapadas ficam fora.
 * - **Falta** (branca na caçapa, não tocar em nada, tocar primeiro na bola errada, nada cair nem bater na tabela, abertura fraca): o
 *   adversário joga com a **branca na mão**, em qualquer ponto livre da mesa.
 * - **Bola 8**: só vale depois de encaçapar o grupo todo, e a caçapa é **cantada** antes da tacada. Cair na cantada, sem falta,
 *   vence. A 8 cair antes da hora, em outra caçapa ou numa tacada com falta perde a partida.
 *
 * A ordem dos assentos é a da roda, e os assentos pares e ímpares formam as duas equipes: em duplas, o 1º com o 3º contra o 2º
 * com o 4º. Quem sai da dupla deixa a vez dele para o parceiro; saindo a equipe inteira, a outra vence.
 *
 * Não há segredo: a mesa inteira é pública. O navegador manda ângulo, força e, quando é o caso, a branca posta e a caçapa da 8; o
 * servidor simula. Nada aqui muda a partida recebida.
 */
import { badRequest, conflict } from '@utils/api/errors'
import { BALL_RADIUS, BREAK_SPEED, POCKET_RADIUS, POCKETS, simulateShot, TABLE_HEIGHT, TABLE_WIDTH, type Ball } from './poolPhysics'
import { shuffle, type RandomInt } from './shuffle'

export const POOL_MIN_SEATS = 2
export const POOL_MAX_SEATS = 4
export const isPoolSize = (count: number): boolean => count === POOL_MIN_SEATS || count === POOL_MAX_SEATS
export const POOL_MIN_POWER = 0.05
/** A linha de saída: a abertura põe a branca daqui para trás */
export const HEAD_STRING = 50
const CUE_SPOT = { x: HEAD_STRING, y: TABLE_HEIGHT / 2 }
/** O ponto do centro do triângulo, onde a 8 volta se cair na abertura */
const EIGHT_SPOT = { x: 154, y: TABLE_HEIGHT / 2 }
/** Quantas bolas de uma tabela a abertura precisa para valer sem encaçapar nada */
const BREAK_RAILS = 4
export const EIGHT = 8
const SOLIDS = [1, 2, 3, 4, 5, 6, 7]
const STRIPES = [9, 10, 11, 12, 13, 14, 15]
/** Onde cada bola do triângulo fica, em colunas e meias linhas a partir da ponta: 5 fileiras, com a 8 no meio */
const RACK: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [1, -1],
    [1, 1],
    [2, -2],
    [2, 0],
    [2, 2],
    [3, -3],
    [3, -1],
    [3, 1],
    [3, 3],
    [4, -4],
    [4, -2],
    [4, 0],
    [4, 2],
    [4, 4]
]
const RACK_CENTER = 4
const RACK_CORNERS = [10, 14]

export type PoolGroup = 'solids' | 'stripes'
export type PoolFoul = 'scratch' | 'noContact' | 'wrongBall' | 'noRail' | 'weakBreak'
/** Como a partida acabou, quando acaba pela bola 8 */
export type PoolEnding = 'eight' | 'earlyEight' | 'wrongPocket' | 'foulEight'

export interface PoolSeat {
    /** ID do usuário sentado */
    id: string
    name: string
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
    /** Ainda falta a abertura */
    breaking: boolean
    /** O grupo de cada equipe (índice 0 e 1, ver `teamOf`); `null` enquanto a mesa está aberta */
    groups: [PoolGroup | null, PoolGroup | null]
    /** Quem joga pode pôr a branca: atrás da linha de saída na abertura, em qualquer lugar depois de uma falta */
    ballInHand: 'kitchen' | 'anywhere' | null
    /** A última tacada: de onde saiu (para o navegador animar) e o que deu */
    last: {
        seatId: string
        angle: number
        power: number
        pocketed: number[]
        foul: boolean
        reason: PoolFoul | null
        /** A caçapa cantada para a bola 8 (índice de `POCKETS`) */
        called: number | null
        /** Foi a abertura, que bate com a velocidade `BREAK_SPEED` (o navegador repete a conta com ela) */
        opening: boolean
        from: Ball[]
    } | null
    winnerId: string | null
    ending: PoolEnding | null
}

export interface PoolMatch {
    table: PoolTable
    hands: Record<string, never>
}

export interface PoolMove {
    type: 'shoot'
    angle: number
    power: number
    /** Onde pôr a branca, só com bola na mão */
    cue?: { x: number; y: number }
    /** A caçapa da bola 8, obrigatória quando ela é a bola da vez */
    pocket?: number
}

export const groupOf = (id: number): PoolGroup | 'eight' | null => (id === EIGHT ? 'eight' : SOLIDS.includes(id) ? 'solids' : STRIPES.includes(id) ? 'stripes' : null)
const idsOf = (group: PoolGroup): number[] => (group === 'solids' ? SOLIDS : STRIPES)

/** As bolas de um grupo que ainda estão na mesa */
export const remainingOf = (balls: readonly Ball[], group: PoolGroup): number =>
    balls.filter(ball => !ball.pocketed && idsOf(group).includes(ball.id)).length

/** As 15 bolas em triângulo: a 8 no meio, uma lisa e uma listrada nos cantos de trás e o resto sorteado; folga sorteada na abertura */
const rack = (pick: RandomInt): Ball[] => {
    const solids = shuffle(SOLIDS, pick)
    const stripes = shuffle(STRIPES, pick)
    const corners = shuffle([solids.pop()!, stripes.pop()!], pick)
    const rest = shuffle([...solids, ...stripes], pick)
    const ids: number[] = []
    let next = 0
    for (let slot = 0; slot < RACK.length; slot++) {
        const corner = RACK_CORNERS.indexOf(slot)
        ids.push(slot === RACK_CENTER ? EIGHT : corner >= 0 ? corners[corner]! : rest[next++]!)
    }
    return RACK.map(([column, row], slot) => ({
        id: ids[slot]!,
        x: 145 + column * 4.5 + pick(10) / 100,
        y: TABLE_HEIGHT / 2 + row * 2.6 + pick(10) / 100,
        pocketed: false
    }))
}

export function startPool(id: string, players: ReadonlyArray<{ id: string; name: string }>, pick: RandomInt): PoolMatch {
    if (!isPoolSize(players.length)) throw badRequest('A sinuca é de 2 jogadores, ou de 4 em duplas')
    if (new Set(players.map(player => player.id)).size !== players.length) throw badRequest('Há jogador repetido na mesa')
    return {
        table: {
            id,
            game: 'pool',
            status: 'playing',
            version: 1,
            seats: players.map(player => ({ id: player.id, name: player.name, out: false })),
            turnId: players[0]!.id,
            slot: 0,
            balls: [{ id: 0, ...CUE_SPOT, pocketed: false }, ...rack(pick)],
            breaking: true,
            groups: [null, null],
            ballInHand: 'kitchen',
            last: null,
            winnerId: null,
            ending: null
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

/** As bolas que a equipe ainda precisa encaçapar; `null` com a mesa aberta */
export const teamRemaining = (table: Pick<PoolTable, 'groups' | 'balls'>, team: number): number | null => {
    const group = table.groups[team]
    return group ? remainingOf(table.balls, group) : null
}

/** A bola da vez de quem joga: qualquer uma (mesa aberta), as do grupo, ou a 8 depois de limpar o grupo */
export function targetOf(table: Pick<PoolTable, 'groups' | 'balls' | 'seats'>, seatId: string): PoolGroup | 'eight' | 'open' {
    const group = table.groups[teamOf(table, seatId)]
    if (!group) return 'open'
    return remainingOf(table.balls, group) === 0 ? 'eight' : group
}

/** Quem joga a abertura de uma partida nova ou vira a vez: dono da posição da roda ou, se saiu, o parceiro */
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

const overlaps = (balls: readonly Ball[], spot: { x: number; y: number }, ignore: number): boolean =>
    balls.some(ball => ball.id !== ignore && !ball.pocketed && Math.hypot(ball.x - spot.x, ball.y - spot.y) < BALL_RADIUS * 2)

/** A branca cabe neste ponto? Dentro da mesa (na abertura, atrás da linha de saída), longe das caçapas e sem tocar outra bola */
export function canPlaceCue(balls: readonly Ball[], spot: { x: number; y: number }, kitchen: boolean): boolean {
    if (!Number.isFinite(spot.x) || !Number.isFinite(spot.y)) return false
    if (spot.x < BALL_RADIUS || spot.x > (kitchen ? HEAD_STRING : TABLE_WIDTH - BALL_RADIUS)) return false
    if (spot.y < BALL_RADIUS || spot.y > TABLE_HEIGHT - BALL_RADIUS) return false
    if (POCKETS.some(([x, y]) => Math.hypot(spot.x - x, spot.y - y) < POCKET_RADIUS + BALL_RADIUS)) return false
    return !overlaps(balls, spot, 0)
}

/** Onde a branca volta depois de cair: o lugar de saída, ou o primeiro ponto livre atrás dele */
function freeSpot(balls: readonly Ball[]): { x: number; y: number } {
    let x = CUE_SPOT.x
    while (x > BALL_RADIUS && overlaps(balls, { x, y: CUE_SPOT.y }, 0)) x -= BALL_RADIUS
    return { x, y: CUE_SPOT.y }
}

/** Onde a 8 volta (abertura): o centro do triângulo ou, se ocupado, o ponto livre mais próximo seguindo pela linha do meio */
function eightSpot(balls: readonly Ball[]): { x: number; y: number } {
    for (let offset = 0; offset <= TABLE_WIDTH; offset += BALL_RADIUS) {
        for (const x of [EIGHT_SPOT.x + offset, EIGHT_SPOT.x - offset]) {
            const spot = { x, y: EIGHT_SPOT.y }
            if (x >= BALL_RADIUS && x <= TABLE_WIDTH - BALL_RADIUS && !overlaps(balls, spot, EIGHT)) return spot
        }
    }
    return EIGHT_SPOT
}

export function applyPoolShot(match: PoolMatch, seatId: string, move: PoolMove): PoolMatch {
    const { table } = match
    assertPlaying(table)
    if (table.turnId !== seatId) throw conflict('Não é a sua vez')
    if (!Number.isFinite(move.angle)) throw badRequest('Mira inválida')
    if (!(move.power >= POOL_MIN_POWER && move.power <= 1)) throw badRequest('Força inválida')

    const team = teamOf(table, seatId)
    // a branca na mão: o jogador a põe antes da tacada (sem pedido ela fica onde está)
    let start: Ball[] = table.balls
    if (move.cue) {
        if (!table.ballInHand) throw badRequest('A branca só muda de lugar com bola na mão')
        if (!canPlaceCue(start, move.cue, table.ballInHand === 'kitchen')) throw badRequest('A branca não cabe nesse ponto')
        start = start.map(ball => (ball.id === 0 ? { ...ball, x: move.cue!.x, y: move.cue!.y } : ball))
    }

    const mine = table.groups[team]
    const onEight = mine !== null && remainingOf(start, mine) === 0
    let called: number | null = null
    if (onEight) {
        if (!Number.isInteger(move.pocket) || move.pocket! < 0 || move.pocket! >= POCKETS.length) throw badRequest('Cante a caçapa da bola 8')
        called = move.pocket!
    }

    const shot = simulateShot(start, move.angle, move.power, false, table.breaking ? BREAK_SPEED : undefined)
    const object = shot.pocketed.filter(id => id !== 0)
    const scratch = shot.pocketed.includes(0)
    const eightFell = shot.pocketed.includes(EIGHT)
    const open = mine === null

    let reason: PoolFoul | null = scratch ? 'scratch' : null
    const fault = (why: PoolFoul): void => {
        reason ??= why
    }
    if (shot.firstHit === null) fault('noContact')
    else if (!table.breaking) {
        const touched = groupOf(shot.firstHit)
        if (open ? touched === 'eight' : onEight ? touched !== 'eight' : touched !== mine) fault('wrongBall')
    }
    if (table.breaking) {
        if (!object.length && shot.railed.length < BREAK_RAILS) fault('weakBreak')
    } else if (!object.length && !shot.railAfterContact) fault('noRail')
    const foul = reason !== null

    const next: PoolTable = {
        ...table,
        version: table.version + 1,
        breaking: false,
        last: { seatId, angle: move.angle, power: move.power, pocketed: shot.pocketed, foul, reason, called, opening: table.breaking, from: start }
    }

    // a bola 8: na abertura volta ao centro; fora dela decide a partida
    if (eightFell && !table.breaking) {
        const calledRight = called !== null && shot.pockets[shot.pocketed.indexOf(EIGHT)] === called
        const wins = onEight && !foul && calledRight
        const ending: PoolEnding = wins ? 'eight' : !onEight ? 'earlyEight' : foul ? 'foulEight' : 'wrongPocket'
        const winnerId = wins ? seatId : (standing(table.seats, 1 - team)?.id ?? null)
        return { table: { ...next, balls: shot.balls, status: 'finished', winnerId, ending, ballInHand: null }, hands: {} }
    }
    const balls = shot.balls.map(ball => {
        if (ball.id === 0 && scratch) return { id: 0, ...freeSpot(shot.balls), pocketed: false }
        if (ball.id === EIGHT && eightFell) return { id: EIGHT, ...eightSpot(shot.balls), pocketed: false }
        return ball
    })

    // com a mesa aberta, a primeira bola encaçapada numa tacada limpa define os grupos (a abertura deixa a mesa aberta)
    let groups = table.groups
    if (open && !table.breaking && !foul) {
        const first = groupOf(object[0] ?? -1)
        if (first === 'solids' || first === 'stripes') {
            groups = team === 0 ? [first, first === 'solids' ? 'stripes' : 'solids'] : [first === 'solids' ? 'stripes' : 'solids', first]
        }
    }
    const own = groups[team]
    const again = !foul && object.some(id => (table.breaking ? true : groupOf(id) === own))
    const turn = again ? {} : passTurn(table)
    return {
        table: { ...next, ...turn, balls, groups, ballInHand: foul ? 'anywhere' : null },
        hands: {}
    }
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
        return { table: { ...next, status: 'finished', winnerId: standing(seats, 1 - team)!.id, ballInHand: null }, hands: {} }
    }
    const slot = table.slot ?? table.seats.findIndex(seat => seat.id === table.turnId)
    return { table: { ...next, slot, turnId: holder(seats, slot) }, hands: {} }
}

/** Passa a vez sem tacada. A bola na mão da falta não passa adiante, mas a abertura continua sendo atrás da linha */
export function skipPoolTurn(match: PoolMatch): PoolMatch {
    const { table } = match
    assertPlaying(table)
    return {
        table: { ...table, ...passTurn(table), version: table.version + 1, last: null, ballInHand: table.breaking ? 'kitchen' : null },
        hands: {}
    }
}
