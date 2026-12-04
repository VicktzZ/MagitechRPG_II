import { CombatEffect, CombatEffectLevel, type AppliedEffect, type Combatant } from '@models';
import { color } from '@themes/tokens';
import { v4 as uuidv4 } from 'uuid';
import { combatantBudget } from './actionBudgets';

/**
 * A **segunda magia** na mesma ação (item AVORM): duas magias de ação Bônus ou duas de Movimento no mesmo turno. A segunda não gasta ação (a ação já foi gasta) e vale uma vez por
 * rodada em cada uma das duas. A de Movimento cobra o preço do item: o Movimento do próximo turno se perde e não há esquiva até o turno seguinte.
 */

export type SecondCastSlot = 'bonus' | 'movimento';

export const isSecondCastSlot = (slot: unknown): slot is SecondCastSlot => slot === 'bonus' || slot === 'movimento';

type Caster = Pick<Combatant, 'actions' | 'secondCast'>;

/** A ação já foi gasta e a segunda magia dela ainda não foi usada nesta rodada */
export const secondCastReady = (combatant: Caster, slot: SecondCastSlot, round: number): boolean =>
    combatantBudget(combatant)[slot] < 1 && combatant.secondCast?.[slot] !== round;

/** Efeito que só marca uma penalidade (`flag`) e acaba no começo do `turns`-ésimo turno do combatente */
function penalty(flag: string, name: string, description: string, turns: number, round: number, combatant: Combatant): AppliedEffect {
    const snapshot = new CombatEffect({
        id: `second-cast:${flag}`,
        name,
        description,
        category: 'debuff',
        timing: 'round',
        color: color.inkMuted,
        icon: '',
        usesLevels: false,
        levels: [ new CombatEffectLevel({ level: 1, formula: '0', duration: turns, modifiers: [ { kind: 'flag', target: flag } ] }) ]
    });

    return {
        id: uuidv4(),
        effectId: snapshot.id,
        snapshot: JSON.parse(JSON.stringify(snapshot)) as CombatEffect,
        level: 1,
        remaining: turns,
        appliedAtRound: round,
        appliedByName: combatant.name,
        appliedById: combatant.id
    };
}

/** Registra a segunda magia da ação no combatente (e a penalidade da de Movimento). `false` se não vale agora; não muda nada nesse caso */
export function markSecondCast(combatant: Combatant, slot: SecondCastSlot, round: number): boolean {
    if (!secondCastReady(combatant, slot, round)) return false;

    combatant.secondCast = { ...combatant.secondCast, [slot]: round };
    if (slot === 'movimento') {
        combatant.effects = [
            ...(combatant.effects ?? []),
            penalty('no_movement', 'AVORM: sem Movimento', 'Perde a ação de Movimento do próximo turno.', 2, round, combatant),
            penalty('no_dodge', 'AVORM: sem esquiva', 'Não pode se esquivar até o próximo turno.', 1, round, combatant)
        ];
    }
    return true;
}
