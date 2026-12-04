import { Combatant, type AppliedEffect, type Combat, type Creature } from '@models';
import { nextCreatureInstance } from './addCombatants';
import { creatureInitiativeDice, type InitiativeDice } from './initiativeRoll';
import type { AbilitySummon } from './passives/types';
import { summonFields, type SummonController } from './summons';

/**
 * O que uma habilidade de invocação põe no combate: cópias da criatura do modelo, sob o controle de quem usou, cada uma com o efeito que conta a duração. A rota do combate
 * garante a criatura na campanha (`ensureSummonCreature`) e faz a entrada na ordem (iniciativa e log). Puro.
 */

export interface SummonRequest {
    spec: AbilitySummon;
    /** A variação escolhida, quando o nome do invocado a leva */
    label?: string;
    /** Um efeito novo por invocado (id próprio), ou nada se a invocação não tem duração */
    effect: () => AppliedEffect | null;
}

export function summonNewcomers(
    combat: Pick<Combat, 'combatants'>,
    caster: Pick<Combatant, 'id'>,
    base: Creature,
    { spec, label, effect }: SummonRequest,
    controller: SummonController
): Array<{ combatant: Combatant; dice: InitiativeDice }> {
    const dice = creatureInitiativeDice(base);
    const planned: Combatant[] = [];
    for (let copy = 0; copy < (spec.count ?? 1); copy++) {
        const { id, name } = nextCreatureInstance([ ...combat.combatants, ...planned ], base.id, base.name);
        const duration = effect();
        planned.push(new Combatant({
            id,
            name: label ? `${name}: ${label}` : name,
            type: 'creature',
            initiativeBonus: dice.expertiseValue,
            dexterity: Number(base.attributes?.des ?? 0) || 0,
            currentLp: base.stats?.lp,
            maxLp: base.stats?.maxLp ?? base.stats?.lp,
            currentMp: base.stats?.mp,
            maxMp: base.stats?.maxMp ?? base.stats?.mp,
            effects: duration ? [ duration ] : [],
            ...summonFields(controller),
            summonerId: caster.id,
            ...(spec.group ? { summonGroup: spec.group.name } : {})
        }));
    }
    return planned.map(combatant => ({ combatant, dice }));
}
