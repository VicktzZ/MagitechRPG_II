import type { Combat, Combatant } from '@models';
import { applyBudgetDelta, combatantBudget } from '@utils/combat/actionBudgets';
import { abilityStorageKey, buildAbilityEffect, consumeAbilityEffects, ownedPassives, rulesOf, type PassiveDef, type PassiveRule, type PassiveSheet } from '@utils/combat/passives';
import type { PendingAttackData } from '@utils/combat/pendingAttacks';
import { combatantSide } from '@utils/combat/sides';
import { rollDice } from '@utils/diceRoller';
import { adminGetDoc } from '@utils/firestore/adminDocs';
import { adjustCharsheetStats } from '@utils/firestore/charsheetStats';

/**
 * O que acontece quando o mestre resolve um ataque (`resolve_attack`): os efeitos de habilidade que valiam só para o próximo ataque saem de quem atacou, e as habilidades que
 * disparam pelo resultado (errar, sofrer um dano grande, escapar de uma magia inimiga) pagam o que dão, **uma vez por rodada cada**. Erro aqui nunca derruba a resolução.
 */

type TriggerRule = Extract<PassiveRule, { kind: 'onResolve' }>;

export interface ResolveOutcome {
    hit: boolean;
    dealt: number;
    /** O alvo passou no teste de defesa (esquivou ou resistiu) */
    resisted?: boolean;
}

export interface TriggerContext {
    side: 'attacker' | 'target';
    /** LP máximo de quem tem a habilidade */
    maxLp: number;
    /** Atacante e alvo estão em lados opostos */
    enemy: boolean;
}

/** As habilidades de quem está num dos lados do ataque que disparam com este resultado */
export function firedTriggers(passives: readonly PassiveDef[], pending: PendingAttackData, outcome: ResolveOutcome, context: TriggerContext): Array<{ def: PassiveDef; rule: TriggerRule }> {
    // Dano de habilidade não tem teste de acerto: não se erra nem se escapa dele
    const tested = !pending.noDefense;
    const fires = (rule: TriggerRule): boolean => {
        if (rule.on === 'miss') return context.side === 'attacker' && tested && !outcome.hit;
        if (rule.on === 'bigDamage') return context.side === 'target' && outcome.dealt > 0 && context.maxLp > 0 && outcome.dealt * 100 >= context.maxLp * (rule.pct ?? 0);
        const magic = pending.source === 'spell' || pending.kind === 'magico';
        return context.side === 'target' && context.enemy && tested && magic && (!outcome.hit || outcome.resisted === true);
    };
    return rulesOf(passives, 'onResolve').filter(({ rule }) => fires(rule)).map(({ passive, rule }) => ({ def: passive, rule }));
}

const usedKey = (def: PassiveDef): string => `${abilityStorageKey(def.key)}-gatilho`;

async function payTrigger(combat: Combat, combatant: Combatant, def: PassiveDef, rule: TriggerRule): Promise<string> {
    const parts: string[] = [];

    if (rule.addPadrao) {
        const next = applyBudgetDelta(combatantBudget(combatant), { padrao: rule.addPadrao });
        if (next) combatant.actions = next;
        parts.push(`+${rule.addPadrao} ação Padrão`);
    }
    if (rule.restoreMp) {
        const rolled = rollDice(rule.restoreMp);
        if (rolled && !rolled.error) {
            const change = await adjustCharsheetStats(combatant.id, { mp: rolled.total });
            if (change.mp) combatant.currentMp = change.mp.after;
            parts.push(`recuperou ${change.mp ? change.mp.after - change.mp.before : 0} de MP`);
        }
    }
    if (rule.effect) {
        const others = (combatant.effects ?? []).filter(applied => applied.ability?.key !== def.key);
        combatant.effects = [ ...others, buildAbilityEffect(def, rule.effect, null, combat.round, combatant.name, combatant.id) ];
        parts.push(rule.effect.description);
    }
    if (rule.note) parts.push(rule.note);

    return `**${combatant.name}**, **${def.name}**: ${parts.join('; ')}.`;
}

/** Aplica o que a resolução do ataque provoca e devolve as frases para o log (vazio se nada aconteceu) */
export async function applyResolveTriggers(combat: Combat, pending: PendingAttackData, outcome: ResolveOutcome): Promise<string> {
    const attacker = combat.combatants.find(candidate => candidate.id === pending.attackerId);
    const target = combat.combatants.find(candidate => candidate.id === pending.targetId);
    const enemy = Boolean(attacker && target && combatantSide(attacker) !== combatantSide(target));

    // "No próximo ataque": gastou-se neste
    if (attacker && !pending.noDefense) attacker.effects = consumeAbilityEffects(attacker.effects, pending.source, pending.targetId);

    const lines: string[] = [];
    for (const [ side, combatant ] of [ [ 'attacker', attacker ], [ 'target', target ] ] as const) {
        if (!combatant || combatant.type !== 'player') continue;
        try {
            const sheet = await adminGetDoc<PassiveSheet>('charsheets', combatant.id);
            const maxLp = Number(sheet?.stats?.maxLp ?? combatant.maxLp ?? 0);
            for (const { def, rule } of firedTriggers(ownedPassives(sheet), pending, outcome, { side, maxLp, enemy })) {
                if (combatant.abilityUses?.[usedKey(def)] === combat.round) continue;
                lines.push(await payTrigger(combat, combatant, def, rule));
                combatant.abilityUses = { ...(combatant.abilityUses ?? {}), [usedKey(def)]: combat.round };
            }
        } catch (error) {
            console.error('[Combat API] Erro ao aplicar as habilidades que disparam na resolução:', error);
        }
    }
    return lines.length > 0 ? `\n${lines.join('\n')}` : '';
}
