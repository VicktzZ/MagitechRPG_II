import type { Combat, Combatant } from '@models'

/**
 * Mexidas do mestre na ordem do combate: tirar alguém e realinhar a iniciativa à mão. Regras puras; o que a rota faz em volta
 * (limpar ataques e efeitos de quem saiu, começar o turno de quem assume, gravar) fica na rota.
 * `hasActed` anda com o combatente, então reordenar não faz ninguém agir duas vezes nem perder a vez na rodada.
 */

type Order = Pick<Combat, 'phase' | 'currentTurnIndex' | 'combatants'>

export interface Removal {
    removed: Combatant
    /** Saiu quem tinha a vez e ela passou para este combatente: o turno dele começa agora */
    newCurrent: Combatant | null
    /** Saiu quem tinha a vez e todos os que ficaram já agiram: o mestre passa o turno para a rodada virar */
    roundOver: boolean
}

/** Tira o combatente. Quem tem a vez continua o mesmo; se é ele quem sai, a vez vai para o próximo que ainda não agiu */
export function removeFromOrder(combat: Order, combatantId: string): Removal | null {
    const list = combat.combatants
    const index = list.findIndex(combatant => combatant.id === combatantId)
    if (index === -1) return null

    const current = list[combat.currentTurnIndex]
    const removed = list.splice(index, 1)[0]!

    if (combat.phase !== 'ACTION' || list.length === 0) {
        combat.currentTurnIndex = 0
        return { removed, newCurrent: null, roundOver: false }
    }

    if (current && current !== removed) {
        combat.currentTurnIndex = list.indexOf(current)
        return { removed, newCurrent: null, roundOver: false }
    }

    // Quem vinha depois agora ocupa a posição de quem saiu
    for (let step = 0; step < list.length; step++) {
        const candidate = (index + step) % list.length
        if (!list[candidate]!.hasActed) {
            combat.currentTurnIndex = candidate
            return { removed, newCurrent: list[candidate]!, roundOver: false }
        }
    }

    combat.currentTurnIndex = (index - 1 + list.length) % list.length
    return { removed, newCurrent: null, roundOver: true }
}

/** Sobe (-1) ou desce (+1) o combatente uma posição na ordem. Quem tem a vez continua o mesmo. `false` se não há para onde ir */
export function moveInOrder(combat: Order, combatantId: string, offset: -1 | 1): boolean {
    const list = combat.combatants
    const from = list.findIndex(combatant => combatant.id === combatantId)
    const to = from + offset
    if (from === -1 || to < 0 || to >= list.length) return false

    const current = list[combat.currentTurnIndex]
    ;[list[from], list[to]] = [list[to]!, list[from]!]
    if (current) combat.currentTurnIndex = list.indexOf(current)
    return true
}
