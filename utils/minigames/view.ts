/** O que a tela deduz da mesa pública. As regras são as de `liarsDice.ts` e `domino.ts` */
import { GAMES, type MinigameTable } from './actions'
import type { DominoTable } from './domino'
import { isHigherBid, totalDice, type LiarsDiceTable } from './liarsDice'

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

export function tableHeadline(table: MinigameTable, userId: string): string {
    const game = GAMES[table.game].name
    if (table.status === 'finished') {
        if (!table.winnerId) return `${game}: empate`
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
