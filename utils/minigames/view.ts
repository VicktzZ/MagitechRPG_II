/** O que a tela deduz da mesa pública dos dados de blefe. As regras são as de `liarsDice.ts` */
import { isHigherBid, totalDice, type LiarsDiceTable } from './liarsDice'

export const nameOf = (table: LiarsDiceTable, seatId: string | null): string =>
    table.seats.find(seat => seat.id === seatId)?.name ?? 'Alguém'

export const isSeated = (table: LiarsDiceTable, userId: string): boolean => table.seats.some(seat => seat.id === userId)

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

export function tableHeadline(table: LiarsDiceTable, userId: string): string {
    if (table.status === 'finished') {
        return `Dados de blefe: ${table.winnerId === userId ? 'você venceu' : `${nameOf(table, table.winnerId)} venceu`}`
    }
    return `Dados de blefe: ${table.turnId === userId ? 'sua vez' : `vez de ${nameOf(table, table.turnId)}`}`
}

/** A última dúvida em uma frase */
export function revealSentence(table: LiarsDiceTable): string | null {
    const reveal = table.reveal
    if (!reveal) return null
    const { challengerId, bidderId, quantity, face, count, loserId } = reveal
    return `${nameOf(table, challengerId)} duvidou de ${nameOf(table, bidderId)} (${quantity} × face ${face}): havia ${count}. ${nameOf(table, loserId)} perde um dado.`
}
