/** O que a tela deduz da mesa pública. As regras são as do arquivo de cada jogo nesta pasta */
import { GAMES, type MinigameTable } from './actions'
import { handValue, type BlackjackResult, type BlackjackSeat, type BlackjackTable } from './blackjack'
import type { DominoTable } from './domino'
import { isHigherBid, totalDice, type LiarsDiceTable } from './liarsDice'
import type { PianoSeat, PianoTable } from './piano'
import { POOL_MAX_SEATS, targetOf, teamOf, teamRemaining, teamSeats, type PoolEnding, type PoolFoul, type PoolGroup, type PoolSeat, type PoolTable } from './pool'

interface Seated {
    seats: ReadonlyArray<{ id: string; name: string }>
}

export const nameOf = (table: Seated, seatId: string | null): string =>
    table.seats.find(seat => seat.id === seatId)?.name ?? 'Alguém'

export const isSeated = (table: Seated, userId: string): boolean => table.seats.some(seat => seat.id === userId)

export function canBid(table: LiarsDiceTable, quantity: number, face: number): boolean {
    return quantity >= 1 && quantity <= totalDice(table.seats) && face >= 1 && face <= 6 && isHigherBid(table.bid, quantity, face)
}

/** O menor lance que ainda vale; `null` quando só resta duvidar */
export function lowestBid(table: LiarsDiceTable): { quantity: number; face: number } | null {
    const last = table.bid
    if (!last) return { quantity: 1, face: 1 }
    const next = last.face < 6 ? { quantity: last.quantity, face: last.face + 1 } : { quantity: last.quantity + 1, face: 1 }
    return canBid(table, next.quantity, next.face) ? next : null
}

const MY_RESULT: Record<BlackjackResult, string> = { win: 'você venceu a banca', lose: 'a banca venceu', push: 'você empatou com a banca' }
const RESULT: Record<BlackjackResult, string> = { win: 'venceu', lose: 'perdeu', push: 'empatou' }

const isDoubles = (table: PoolTable): boolean => table.seats.length === POOL_MAX_SEATS

/** "Aria e Caio" */
const teamName = (table: PoolTable, team: number): string => teamSeats(table, team).map(seat => seat.name).join(' e ')

export function tableHeadline(table: MinigameTable, userId: string): string {
    const game = GAMES[table.game].name
    if (table.status === 'finished') {
        // no vinte e um não há um vencedor só: cada um disputa com a banca
        if (table.game === 'blackjack') {
            const result = table.seats.find(seat => seat.id === userId)?.result
            return `${game}: ${result ? MY_RESULT[result] : 'rodada encerrada'}`
        }
        // sozinho no piano não há empate: conta até onde foi
        if (!table.winnerId && table.game === 'piano' && table.seats.length === 1) {
            return `${game}: ${table.seats[0]!.name} repetiu ${table.seats[0]!.best} notas`
        }
        if (!table.winnerId) return `${game}: empate`
        if (table.game === 'pool' && isDoubles(table)) {
            const team = teamOf(table, table.winnerId)
            return `${game}: ${isSeated(table, userId) && teamOf(table, userId) === team ? 'sua dupla venceu' : `${teamName(table, team)} venceram`}`
        }
        return `${game}: ${table.winnerId === userId ? 'você venceu' : `${nameOf(table, table.winnerId)} venceu`}`
    }
    return `${game}: ${table.turnId === userId ? 'sua vez' : `vez de ${nameOf(table, table.turnId)}`}`
}

/** A última dúvida em uma frase */
export function revealSentence(table: LiarsDiceTable): string | null {
    const reveal = table.reveal
    if (!reveal) return null
    const { challengerId, bidderId, quantity, face, count, loserId } = reveal
    return `${nameOf(table, challengerId)} duvidou de ${nameOf(table, bidderId)} (${quantity} × face ${face}): havia ${count}. ${nameOf(table, loserId)} perde um dado.`
}

const SUITS: Record<string, string> = { S: 'espadas', H: 'copas', D: 'ouros', C: 'paus' }

/** Uma carta por extenso: "A de copas" */
export const cardLabel = (card: string): string => `${card.slice(0, -1)} de ${SUITS[card.slice(-1)] ?? ''}`

/** O assento do vinte e um em poucas palavras: os pontos e, no fim, o resultado */
export function blackjackDetail(seat: BlackjackSeat): string {
    if (seat.state === 'out') return 'fora'
    const value = handValue(seat.cards)
    const state = {
        playing: `${value} pontos`,
        stood: `parou com ${value}`,
        bust: `estourou com ${value}`,
        blackjack: '21 de saída'
    }[seat.state]
    return seat.result ? `${state} · ${RESULT[seat.result]}` : state
}

/** O título enquanto a banca joga: o resultado só aparece depois da última carta */
export const dealerTurnHeadline = (): string => `${GAMES.blackjack.name}: vez da banca`

export function dealerSentence(table: BlackjackTable): string {
    const value = handValue(table.dealer)
    if (table.status === 'playing') return `A banca mostra ${value}`
    return value > 21 ? `A banca estourou com ${value}` : `A banca fez ${value}`
}

/** O assento do piano: até onde foi e se saiu */
export function pianoDetail(seat: PianoSeat): string {
    const best = seat.best ? `repetiu ${seat.best}` : 'ainda não repetiu'
    return seat.out ? `fora · ${best}` : best
}

export function lastPianoSentence(table: PianoTable): string | null {
    const last = table.last
    if (!last) return null
    return `${nameOf(table, last.seatId)} ${last.ok ? 'acertou' : 'errou e saiu'}`
}

export const POOL_GROUP_LABEL: Record<PoolGroup, string> = { solids: 'lisas', stripes: 'listradas' }

/** O grupo de uma equipe e quantas bolas faltam: "lisas, 3 restantes", "bola 8" ou "mesa aberta" */
export function poolTeamStatus(table: PoolTable, team: number): string {
    const group = table.groups[team]
    if (!group) return 'mesa aberta'
    const left = teamRemaining(table, team)!
    return left === 0 ? `${POOL_GROUP_LABEL[group]}, só a bola 8` : `${POOL_GROUP_LABEL[group]}, ${left} ${left === 1 ? 'restante' : 'restantes'}`
}

/** O assento da sinuca: a dupla, se houver, e o grupo da equipe */
export function poolDetail(table: PoolTable, seat: PoolSeat): string {
    const team = isDoubles(table) ? `dupla ${teamOf(table, seat.id) + 1} · ` : ''
    return `${seat.out ? 'fora · ' : ''}${team}${poolTeamStatus(table, teamOf(table, seat.id))}`
}

/** O placar das duplas; um contra um não precisa, os assentos já o mostram */
export const poolScoreboard = (table: PoolTable): string | null =>
    isDoubles(table) ? `${teamName(table, 0)} (${poolTeamStatus(table, 0)}) × (${poolTeamStatus(table, 1)}) ${teamName(table, 1)}` : null

/** A dica de quem está olhando: o que mirar e o que vale */
export function poolHint(table: PoolTable, userId: string): string {
    if (table.status !== 'playing') return 'Partida encerrada'
    if (!isSeated(table, userId) || table.turnId !== userId) {
        return table.groups[0] || table.groups[1] ? 'Quem tem a vez mira e dá a tacada' : 'Mesa aberta: a primeira bola encaçapada define os grupos'
    }
    if (table.breaking) return 'Abertura: ponha a branca atrás da linha e abra o triângulo; é preciso encaçapar ou levar 4 bolas à tabela'
    const target = targetOf(table, userId)
    if (target === 'eight') return 'Só falta a bola 8: cante a caçapa e acerte nela'
    if (target === 'open') return 'Mesa aberta: a primeira bola encaçapada define o seu grupo (a 8 não)'
    return `Seu grupo: ${POOL_GROUP_LABEL[target]}. Encaçapar uma delas dá outra tacada`
}

const FOUL: Record<PoolFoul, string> = {
    scratch: 'a branca caiu',
    noContact: 'a branca não tocou em nenhuma bola',
    wrongBall: 'a primeira bola tocada não era a da vez',
    noRail: 'nenhuma bola caiu ou bateu na tabela depois do contato',
    weakBreak: 'a abertura não encaçapou nem levou 4 bolas à tabela'
}

const ENDING: Record<PoolEnding, string> = {
    eight: 'encaçapou a bola 8 e venceu',
    earlyEight: 'encaçapou a bola 8 cedo demais e perdeu',
    wrongPocket: 'encaçapou a bola 8 em outra caçapa e perdeu',
    foulEight: 'encaçapou a bola 8 com falta e perdeu'
}

/** A última tacada em uma frase */
export function lastPoolSentence(table: PoolTable): string | null {
    const last = table.last
    if (!last) return null
    const name = nameOf(table, last.seatId)
    if (table.ending) return `${name} ${ENDING[table.ending]}`
    const count = last.pocketed.filter(id => id !== 0).length
    const balls = count === 1 ? 'uma bola' : `${count} bolas`
    if (last.foul) {
        const fell = count ? ` e ${balls} ${count === 1 ? 'caiu' : 'caíram'}` : ''
        return `Falta de ${name}: ${FOUL[last.reason ?? 'scratch']}${fell}. ${nameOf(table, table.turnId)} joga com a branca na mão`
    }
    return count ? `${name} encaçapou ${balls}` : `${name} não encaçapou`
}

/** Uma peça de dominó por extenso */
export const tileLabel = (tile: string): string => tile.replace('-', ' e ')

/** A última jogada do dominó em uma frase; a peça comprada é segredo */
export function lastDominoSentence(table: DominoTable): string | null {
    const last = table.last
    if (!last) return null
    const name = nameOf(table, last.seatId)
    if (last.kind === 'draw') return `${name} comprou do monte`
    if (last.kind === 'pass') return `${name} passou a vez`
    return `${name} jogou ${tileLabel(last.tile ?? '')}`
}
