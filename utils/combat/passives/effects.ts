import type { AppliedEffect, CombatEffect, CombatEffectLevel, CombatEffectModifier } from '@models';
import { color } from '@themes/tokens';
import { accessoryNames, findAccessory } from '@utils/accessories';
import { normalizeToArray } from '@utils/normalizeToArray';
import { normalizeSearchText } from '@utils/searchText';
import { v4 as uuidv4 } from 'uuid';
import { conditionMet, sheetMastery, type PassiveContext } from './owned';
import type { AbilityChoice, AbilityEffect, PassiveDef, PassiveRule } from './types';

/**
 * Passivas e habilidades ativadas como **efeitos** no formato do catálogo de efeitos (`AppliedEffect`), para o motor (`collectModifiers`) enxergar sem mudar nada: AP, imunidade
 * a terreno difícil, resistência e dano causado. Os efeitos das passivas são **derivados da ficha** a cada leitura (nunca gravados): tirar a passiva da ficha tira o efeito, e a
 * condição (furtivo, LP baixo) é conferida na hora. Os das habilidades ativadas são gravados no combatente quando o jogador ativa (`ability`).
 */

/**
 * Objetos simples no formato do catálogo (não as classes dos modelos): o motor só lê os campos, e assim este módulo roda também em teste de componente, onde os decoradores
 * dos modelos não carregam.
 */
const snapshotOf = (id: string, name: string, description: string, tint: string, level: CombatEffectLevel, category: CombatEffect['category'] = 'buff'): CombatEffect => ({
    id,
    name,
    description,
    category,
    timing: 'round',
    color: tint,
    icon: '',
    usesLevels: false,
    levels: [ level ],
    scope: 'global',
    createdAt: new Date(0).toISOString()
});

const levelOf = (duration: number, indefinite: boolean, modifiers: CombatEffectModifier[], formula = '0'): CombatEffectLevel => ({
    level: 1,
    formula,
    duration,
    ...(indefinite ? { indefinite: true } : {}),
    modifiers
});

function modifiersOfRule(rule: PassiveRule, context: PassiveContext): CombatEffectModifier[] {
    switch (rule.kind) {
    case 'stat':
        return conditionMet(rule.when, context) ? [ { kind: 'stat_bonus', target: rule.stat, value: rule.flat } ] : [];
    case 'flag':
        return [ { kind: 'flag', target: rule.flag } ];
    case 'dealtPct':
        return conditionMet(rule.when, context) ? [ { kind: 'damage_dealt_bonus', value: `${rule.pct}%` } ] : [];
    case 'defense': {
        const element = rule.element === 'mastery' ? sheetMastery(context.sheet) : normalizeSearchText(rule.element);
        // "Da maestria" sem maestria na ficha não protege de nada
        if (rule.element === 'mastery' && !element) return [];
        return [ {
            kind: 'damage_resistance',
            value: `${rule.pct}%`,
            ...(rule.against !== 'any' ? { target: rule.against } : {}),
            ...(element ? { element: element as CombatEffectModifier['element'] } : {})
        } ];
    }
    default:
        return [];
    }
}

/** Os modificadores que as regras de uma passiva dão agora (as condições já conferidas) */
export function passiveModifiers(passive: PassiveDef, context: PassiveContext): CombatEffectModifier[] {
    const modifiers: CombatEffectModifier[] = [];

    for (const rule of passive.rules ?? []) {
        modifiers.push(...modifiersOfRule(rule, context));
    }
    return modifiers;
}

/**
 * Os efeitos que as passivas da ficha dão **agora**: um por passiva que tem algo para o motor (AP, terreno, resistência, dano causado), com a origem no nome. Quem lê os
 * efeitos de um combatente junta estes aos aplicados (`[...combatant.effects, ...passiveEffects(...)]`).
 */
export function passiveEffects(passives: readonly PassiveDef[], context: PassiveContext): AppliedEffect[] {
    const effects: AppliedEffect[] = [];

    for (const passive of passives) {
        const modifiers = passiveModifiers(passive, context);
        if (modifiers.length === 0) continue;

        const snapshot = snapshotOf(`passive:${passive.key}`, passive.name, 'Habilidade de classe, sempre ativa.', color.inkMuted, levelOf(0, true, modifiers));
        effects.push({
            id: `passive:${passive.key}`,
            effectId: snapshot.id,
            snapshot,
            level: 1,
            remaining: 0,
            indefinite: true,
            appliedAtRound: 1,
            passive: { key: passive.key }
        });
    }
    return effects;
}

/** Os lembretes das passivas para o mestre na resolução do ataque (resistências que dependem de dado ou de escolha dele) */
export const passiveReminders = (passives: readonly PassiveDef[], side: 'defender' | 'attacker'): string[] =>
    passives.flatMap(passive => (passive.rules ?? []).flatMap(rule => (rule.kind === 'reminder' && rule.side === side ? [ rule.text ] : [])));

/** O que o acessório de armadura dá em combate: resistência, redução fixa ou visão verdadeira */
function accessoryModifier(combat: string, element: string): CombatEffectModifier | null {
    if (combat === 'damage-reduction') return { kind: 'damage_resistance', value: '5' };
    if (combat === 'true-sight') return { kind: 'flag', target: 'true_sight' };
    if (!element) return null;
    return { kind: 'damage_resistance', value: '50%', element: normalizeSearchText(element) as CombatEffectModifier['element'] };
}

/**
 * Os efeitos dos acessórios das armaduras da ficha (DSD, Switch Elemental, Visão noturna), derivados a cada leitura como os das
 * passivas. O mesmo acessório não acumula entre duas armaduras iguais no inventário
 */
export function equipmentEffects(sheet: unknown): AppliedEffect[] {
    const armors = normalizeToArray<Record<string, any>>((sheet as { inventory?: { armors?: unknown } } | null | undefined)?.inventory?.armors);
    const effects: AppliedEffect[] = [];

    for (const armor of armors) {
        if (!armor?.['accessoryBonus']) continue;
        for (const name of accessoryNames(armor['accessories'])) {
            const combat = findAccessory('armor', name)?.combat;
            const modifier = combat ? accessoryModifier(combat, String(armor['accessoryElement'] ?? '')) : null;
            const id = `equipment:${name}`;
            if (!modifier || effects.some(effect => effect.id === id)) continue;

            const snapshot = snapshotOf(id, name, 'Acessório da armadura.', color.inkMuted, levelOf(0, true, [ modifier ]));
            effects.push({ id, effectId: id, snapshot, level: 1, remaining: 0, indefinite: true, appliedAtRound: 1, passive: { key: id } });
        }
    }
    return effects;
}

/** Os efeitos aplicados mais os derivados das passivas e dos acessórios da armadura */
export const withPassiveEffects = (effects: readonly AppliedEffect[] | null | undefined, passives: readonly PassiveDef[], context: PassiveContext): AppliedEffect[] =>
    [ ...(effects ?? []), ...passiveEffects(passives, context), ...equipmentEffects(context.sheet) ];

// ─── Habilidade ativada: o efeito que fica sobre o personagem ─────────────────────────────────────────────────────────────────

/**
 * O efeito gravado no combatente quando o jogador ativa a habilidade. Dura em turnos ou rodadas **de quem o carrega** (`timing: 'round'`: conta quando o turno dele começa; o
 * `'turn'` do catálogo contaria o turno de qualquer um) ou vai até o fim do combate; o mestre pode tirá-lo como qualquer outro efeito.
 */
export function buildAbilityEffect(def: PassiveDef, effect: AbilityEffect, choice: AbilityChoice | null, round: number, appliedByName: string, appliedById: string, versusId?: string): AppliedEffect {
    const untilEnd = effect.duration.unit === 'combate';
    const amount = Math.max(1, Math.floor(effect.duration.amount ?? 1));
    const name = choice ? choice.label : def.name;

    // O tick do efeito (cura ou dano a cada turno ou rodada) é o do catálogo: a categoria do efeito decide e a fórmula do nível é o dado
    const level = levelOf(untilEnd ? 0 : amount, untilEnd, effect.modifiers, effect.tick?.dice ?? '0');
    const snapshot = snapshotOf(`ability:${def.key}${choice ? `:${choice.id}` : ''}`, name, effect.description, color.amber, level, effect.tick?.kind ?? 'buff');
    snapshot.timing = 'round';

    return {
        id: uuidv4(),
        effectId: snapshot.id,
        snapshot: JSON.parse(JSON.stringify(snapshot)) as CombatEffect,
        level: 1,
        remaining: untilEnd ? 0 : amount,
        ...(untilEnd ? { indefinite: true } : {}),
        appliedAtRound: round,
        appliedByName,
        appliedById,
        ability: { key: def.key, ...(choice ? { choiceId: choice.id } : {}), ...(effect.consume ? { consume: effect.consume } : {}), ...(versusId ? { vs: versusId } : {}) }
    };
}

/** Os efeitos que valem num ataque contra `targetId`: os sem alvo marcado e os marcados para ele */
export const effectsAgainst = (effects: readonly AppliedEffect[] | null | undefined, targetId?: string | null): AppliedEffect[] =>
    (effects ?? []).filter(applied => !applied.ability?.vs || applied.ability.vs === targetId);

/** O que sobra nos efeitos de quem atacou depois de o mestre resolver o ataque: saem os que valiam só para o próximo ataque deste tipo */
export const consumeAbilityEffects = (effects: readonly AppliedEffect[] | null | undefined, source: 'weapon' | 'spell' | 'manual', targetId: string): AppliedEffect[] =>
    (effects ?? []).filter(applied => {
        const consume = applied.ability?.consume;
        if (!consume || (applied.ability?.vs && applied.ability.vs !== targetId)) return true;
        return !(consume === 'attack' || consume === source);
    });

/** Os efeitos de habilidade ativa que o combatente tem agora */
export const abilityEffects = (effects: readonly AppliedEffect[] | null | undefined): AppliedEffect[] => (effects ?? []).filter(effect => Boolean(effect.ability));
