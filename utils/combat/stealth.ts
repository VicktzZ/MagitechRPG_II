import type { AppliedEffect, Combat } from '@models';
import { normalizeSearchText } from '@utils/searchText';

/**
 * Efeito FURTIVO como passiva do **Ladino** (decisão do dono, 04/12/2026; antes valia para qualquer um): o ladino que ataca com arma estando furtivo rola 1d20 a mais no teste de
 * acerto (vantagem: vale o maior) e, se der dano, o dano é dobrado (acumula com o ×3 do Prejuízo). Só vale para ataque com arma (a magia não muda) e só em combate ativo, onde o
 * efeito existe. O +1d20 da surpresa (alvo que não vê o atacante) continua valendo para qualquer um, pela matriz de percepção.
 */
export const STEALTH_EXTRA_D20 = 1;
export const STEALTH_DAMAGE_MULTIPLIER = 2;

/** O efeito é o "Furtivo" (pelo nome do efeito, sem caixa nem acento, ou pelo id do catálogo `seed-furtivo`) */
export function isStealthEffect(effect: Pick<AppliedEffect, 'effectId' | 'snapshot'>): boolean {
    return normalizeSearchText(effect.snapshot?.name) === 'furtivo' || normalizeSearchText(effect.effectId).endsWith('furtivo');
}

export function hasStealthEffect(effects: ReadonlyArray<AppliedEffect> | null | undefined): boolean {
    return (effects ?? []).some(isStealthEffect);
}

/** A ficha é de Ladino */
export const isRogue = (sheet: { class?: unknown } | null | undefined): boolean => normalizeSearchText(sheet?.class as string) === 'ladino';

/** O ladino está furtivo agora: valem o +1d20 e o ×2 da arma */
export const hasRogueStealth = (combat: Parameters<typeof isCombatantStealthy>[0], sheet: { id?: string; class?: unknown } | null | undefined): boolean =>
    isRogue(sheet) && isCombatantStealthy(combat, sheet?.id);

/** O combatente (a ficha, pelo id) está furtivo agora? Fora de combate ativo não há efeito, então não */
export function isCombatantStealthy(combat: Pick<Combat, 'isActive' | 'combatants'> | null | undefined, combatantId: string | null | undefined): boolean {
    if (!combat?.isActive || !combatantId) return false;
    return hasStealthEffect(combat.combatants?.find(combatant => combatant.id === combatantId)?.effects);
}
