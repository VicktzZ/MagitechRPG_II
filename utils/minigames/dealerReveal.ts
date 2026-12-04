/**
 * A vez da banca no vinte e um, só para a tela. O servidor resolve tudo de uma vez (abre a carta fechada, compra até 17 e compara),
 * então a mesa chega já encerrada; quem estava olhando a partida a "reencena": as cartas da banca aparecem uma por uma e o
 * resultado só é mostrado depois da última. Quem abre a mesa depois de encerrada vê tudo de uma vez.
 */
import type { BlackjackTable } from './blackjack'

/** Espera antes da primeira carta (a banca assume) e entre uma carta e outra */
export const DEALER_CARD_INTERVAL_MS = 800
/** Espera depois da última carta, antes de mostrar o resultado */
export const DEALER_RESULT_PAUSE_MS = 700
/** Duração do fade de cada carta */
export const DEALER_CARD_FADE_MS = 300

/**
 * As cartas que a banca mostra na vez dela, na ordem: a fechada que se abre e depois cada compra. `null` quando não há o que
 * reencenar (a partida não acabou agora, ou é outra mesa, ou a banca não mostrou nada de novo).
 */
export function dealerReveal(before: BlackjackTable, after: BlackjackTable): string[] | null {
    if (before.id !== after.id || before.status !== 'playing' || after.status !== 'finished') return null
    const cards = after.dealer.slice(before.dealer.length)
    return cards.length > 0 ? cards : null
}

export interface DealerReveal {
    /** As cartas abertas antes da vez da banca */
    base: string[]
    /** As que ela ainda vai mostrar, na ordem */
    cards: string[]
    /** Quantas dessas já apareceram */
    shown: number
}

/** O próximo passo da reencenação; `null` quando acabou (depois da pausa que vem depois da última carta) */
export function nextReveal(reveal: DealerReveal): DealerReveal | null {
    return reveal.shown >= reveal.cards.length ? null : { ...reveal, shown: reveal.shown + 1 }
}

/** Quanto esperar antes do próximo passo: a pausa do resultado depois da última carta, o intervalo antes de cada uma */
export const revealDelay = (reveal: DealerReveal): number =>
    reveal.shown >= reveal.cards.length ? DEALER_RESULT_PAUSE_MS : DEALER_CARD_INTERVAL_MS

/** As cartas da banca à vista agora e se a fechada ainda está virada */
export function visibleDealer(reveal: DealerReveal): { cards: string[]; hidden: boolean } {
    return { cards: [...reveal.base, ...reveal.cards.slice(0, reveal.shown)], hidden: reveal.shown === 0 }
}
