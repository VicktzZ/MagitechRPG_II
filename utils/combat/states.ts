import { v4 as uuidv4 } from 'uuid';
import type { AppliedEffect, CombatEffectModifier, Combat, Combatant } from '@models';
import { buildAbilityEffect, findPassive, harmonyModifiers, ownedPassives, STATE_LABEL, type CombatState, type PassiveDef, type PassiveSheet } from '@utils/combat/passives';
import type { OpportunityData } from '@utils/combat/opportunities';
import type { PendingAttackData } from '@utils/combat/pendingAttacks';
import { rollDice } from '@utils/diceRoller';
import { adminGetDoc } from '@utils/firestore/adminDocs';
import { healCombatant } from '@utils/firestore/combatDamage';

/**
 * Os **estados** do Monge (texto do livro, colado pelo dono em 04/12/2026): Calma, Fúria e Divino (Autoconsciência) e a Harmonia (Protetor da Alma). Um estado é um efeito no
 * combatente (`AppliedEffect.state`) que dura até o próximo turno dele. A entrada é sempre **no começo do turno seguinte**: os gatilhos só enfileiram (`stateMemory.queued`) e
 * `enterQueuedStates` entra depois do tick que tira os estados do turno anterior. Erro aqui nunca derruba o turno nem a resolução.
 */

const AUTOCONSCIENCIA = 'class:autoconsciencia';
const AURA = 'class:aura efemera';

export const hasState = (effects: readonly AppliedEffect[] | null | undefined, state: CombatState): boolean => (effects ?? []).some(applied => applied.state === state);

const bonus = (target: string, value: number): CombatEffectModifier => ({ kind: 'stat_bonus', target, value });

/** O que cada estado faz, com o que as habilidades de subclasse somam a ele */
export function stateModifiers(state: CombatState, owned: ReadonlySet<string>): CombatEffectModifier[] {
    if (state === 'calma') return [ { kind: 'flag', target: 'no_movement' } ];
    if (state === 'divino') return [ { kind: 'damage_dealt_bonus', value: '200%', target: 'any' } ];
    if (state === 'harmonia') return harmonyModifiers();
    return [
        { kind: 'damage_dealt_bonus', value: '100%', target: 'any' },
        ...(owned.has('subclass:impacto devastador') ? [ bonus('apIgnore', 2) ] : []),
        ...(owned.has('subclass:furia implacavel') ? [ bonus('test:attr:vig', 2), bonus('test:attr:des', 2) ] : [])
    ];
}

const DESCRIPTION: Record<CombatState, string> = {
    calma: 'Calma: não anda; contra-ataca quem o atacar corpo a corpo (arma leve de uma mão ou magia de mente ou uma mão, sem ser conjurada, sustentada ou contínua).',
    furia: 'Fúria: o dobro do dano.',
    divino: 'Divino: o triplo do dano.',
    harmonia: 'Harmonia: imune a dano mágico, +3 em testes de Destreza, +2d8 nas curas.'
};

/** O efeito de um estado, que dura até o próximo turno de quem o tem */
export function stateEffect(state: CombatState, owned: ReadonlySet<string>, combatant: Pick<Combatant, 'id' | 'name'>, round: number): AppliedEffect {
    const def = findPassive('class', 'Autoconsciência')!;
    const effect = { duration: { unit: 'turnos' as const, amount: 1 }, description: DESCRIPTION[state], modifiers: stateModifiers(state, owned) };
    return { ...buildAbilityEffect(def, effect, { id: state, label: `Estado de ${STATE_LABEL[state]}` }, round, combatant.name, combatant.id), state };
}

export function queueState(combatant: Combatant, state: CombatState): void {
    const memory = combatant.stateMemory ?? {};
    const queued = memory.queued ?? [];
    if (!queued.includes(state)) combatant.stateMemory = { ...memory, queued: [ ...queued, state ] };
}

/** Entra no estado agora: troca o efeito, conta a entrada (três entradas dão o Divino; três Calmas seguidas dão a Harmonia) e aplica o que a entrada provoca */
export function enterState(combat: Combat, combatant: Combatant, state: CombatState, owned: ReadonlySet<string>): string[] {
    const memory = { ...(combatant.stateMemory ?? {}) };
    memory.serial = (memory.serial ?? 0) + 1;
    combatant.effects = [ ...(combatant.effects ?? []).filter(applied => applied.state !== state), stateEffect(state, owned, combatant, combat.round) ];
    const lines = [ `**${combatant.name}** entrou no estado de **${STATE_LABEL[state]}**.` ];

    if (state === 'calma' || state === 'furia') {
        memory.entries = (memory.entries ?? 0) + 1;
        memory.calmStreak = state === 'calma' ? (memory.calmStreak ?? 0) + 1 : 0;
    }
    if (state === 'furia' && owned.has('subclass:impacto devastador')) {
        const def = findPassive('subclass', 'Impacto Devastador')!;
        const strike = { duration: { unit: 'turnos' as const, amount: 1 }, description: 'Impacto devastador: +1d20 de dano no primeiro ataque corpo a corpo.', modifiers: [ { kind: 'damage_dealt_bonus' as const, value: '1d20', target: 'melee' } ], consume: 'weapon' as const };
        combatant.effects.push(buildAbilityEffect(def, strike, null, combat.round, combatant.name, combatant.id));
    }

    const harmony = state === 'calma' && (memory.calmStreak ?? 0) >= 3 && owned.has('subclass:harmonia');
    const divine = (memory.entries ?? 0) >= 3;
    if (harmony) {
        memory.calmStreak = 0;
        memory.harmony = true;
    }
    if (divine) memory.entries = 0;
    combatant.stateMemory = memory;

    if (divine) queueState(combatant, 'divino');
    if (harmony) lines.push(...enterState(combat, combatant, 'harmonia', owned));
    return lines;
}

/** A Aura Efêmera muda com a Fúria de quem a gerou: +3 no acerto; em Fúria, +5 e +3d4 de dano */
export function syncAura(combat: Combat, owner: Combatant): void {
    const furious = hasState(owner.effects, 'furia');
    const modifiers: CombatEffectModifier[] = furious ? [ bonus('hit', 5), { kind: 'damage_dealt_bonus', value: '3d4', target: 'any' } ] : [ bonus('hit', 3) ];
    for (const combatant of combat.combatants) {
        for (const applied of combatant.effects ?? []) {
            if (applied.ability?.key !== AURA || applied.ability.choiceId === 'custo' || applied.appliedById !== owner.id) continue;
            const level = applied.snapshot.levels[applied.level - 1];
            if (level) level.modifiers = modifiers;
        }
    }
}

const dropFrom = (combat: Combat, ownerId: string, key: string): void => {
    for (const combatant of combat.combatants) {
        combatant.effects = (combatant.effects ?? []).filter(applied => !(applied.ability?.key === key && applied.appliedById === ownerId));
    }
};

/** Fim da Harmonia: cura 3d8 em quem estava nela e tira as condições debilitantes */
async function endHarmony(combat: Combat, owner: Combatant): Promise<string[]> {
    const touched = combat.combatants.filter(other => other.id === owner.id || (other.effects ?? []).some(applied => applied.ability?.key === 'subclass:harmonia' && applied.appliedById === owner.id));
    dropFrom(combat, owner.id, 'subclass:harmonia');
    const healed: string[] = [];
    for (const target of touched) {
        target.effects = (target.effects ?? []).filter(applied => Boolean(applied.ability) || (applied.snapshot?.category !== 'debuff' && applied.snapshot?.category !== 'damage'));
        const rolled = rollDice('3d8');
        if (!rolled || rolled.error) continue;
        await healCombatant(combat, target.id, rolled.total);
        healed.push(`${target.name} (${rolled.total})`);
    }
    return healed.length > 0 ? [ `A Harmonia de **${owner.name}** termina: cura e limpa as condições de ${healed.join(', ')}.` ] : [];
}

interface Owner {
    owned: ReadonlySet<string>;
    maxLp: number;
    lp: number;
}

/** As habilidades de estado do jogador, ou `null` se ele não tem Autoconsciência */
async function readOwner(combatant: Combatant | undefined): Promise<Owner | null> {
    if (!combatant || combatant.type !== 'player') return null;
    const sheet = await adminGetDoc<PassiveSheet>('charsheets', combatant.id);
    const owned = new Set(ownedPassives(sheet).map((def: PassiveDef) => def.key));
    if (!owned.has(AUTOCONSCIENCIA)) return null;
    return { owned, maxLp: Number(sheet?.stats?.maxLp ?? combatant.maxLp ?? 0), lp: Number(sheet?.stats?.lp ?? combatant.currentLp ?? 0) };
}

const joinLines = (lines: readonly string[]): string => (lines.length > 0 ? `\n${lines.join('\n')}` : '');

async function safely(run: () => Promise<string[]>): Promise<string> {
    try {
        return joinLines(await run());
    } catch (error) {
        console.error('[Combat API] Erro nos estados do Monge:', error);
        return '';
    }
}

/** Começo do turno, **depois do tick** (que tira os estados do turno anterior): fim da Harmonia, Fúria por LP baixo e a entrada nos estados enfileirados */
export const enterQueuedStates = async (combat: Combat, combatant: Combatant | undefined): Promise<string> => await safely(async () => {
    const owner = await readOwner(combatant);
    if (!owner || !combatant) return [];
    const lines: string[] = [];

    if (combatant.stateMemory?.harmony && !hasState(combatant.effects, 'harmonia')) {
        combatant.stateMemory = { ...combatant.stateMemory, harmony: false };
        lines.push(...await endHarmony(combat, combatant));
    }

    const low = owner.maxLp > 0 && owner.lp < owner.maxLp / 2;
    const relentless = owner.owned.has('subclass:furia implacavel');
    // Fúria Implacável: a Fúria sem tempo acaba quando o LP volta à metade
    if (!low) combatant.effects = (combatant.effects ?? []).filter(applied => !(applied.state === 'furia' && applied.indefinite));
    // Abaixo de 50% entra em Fúria uma vez, até se curar de novo
    if (low && !combatant.stateMemory?.lowLp) queueState(combatant, 'furia');
    combatant.stateMemory = { ...(combatant.stateMemory ?? {}), lowLp: low };
    if (low && relentless && !hasState(combatant.effects, 'furia')) queueState(combatant, 'furia');

    const queued = combatant.stateMemory.queued ?? [];
    combatant.stateMemory = { ...combatant.stateMemory, queued: [] };
    for (const state of queued) lines.push(...enterState(combat, combatant, state, owner.owned));

    if (low && relentless) {
        for (const applied of combatant.effects ?? []) if (applied.state === 'furia') applied.indefinite = true;
    }
    syncAura(combat, combatant);
    return lines;
});

export interface DamageEvent {
    attackerId?: string;
    targetId: string;
    oldLp: number;
    newLp: number;
    dealt: number;
    critical?: boolean;
}

/** Dano confirmado (ataque resolvido ou botão Dano): quem derrubou e quem apanhou enfileiram a Fúria; a aura de quem caiu acaba */
export const statesOnDamage = async (combat: Combat, event: DamageEvent): Promise<string> => await safely(async () => {
    if (event.dealt <= 0) return [];
    const attacker = combat.combatants.find(candidate => candidate.id === event.attackerId);
    const target = combat.combatants.find(candidate => candidate.id === event.targetId);
    const lines: string[] = [];
    const killed = event.oldLp > 0 && event.newLp <= 0;

    if (attacker && attacker.id !== event.targetId && killed) {
        const owner = await readOwner(attacker);
        if (owner) {
            queueState(attacker, 'furia');
            lines.push(`**${attacker.name}** derrubou um alvo: Fúria no próximo turno.`);
            if (owner.owned.has('subclass:furia implacavel')) {
                for (const applied of attacker.effects ?? []) if (applied.state === 'furia' && !applied.indefinite) applied.remaining += 1;
            }
        }
    }

    const owner = await readOwner(target);
    if (owner && target) {
        if (owner.owned.has('subclass:ecos de raiva')) {
            const first = !target.stateMemory?.lostLp;
            const heavy = Boolean(event.critical) || (owner.maxLp > 0 && event.dealt >= owner.maxLp / 2);
            target.stateMemory = { ...(target.stateMemory ?? {}), lostLp: true };
            if (first || heavy) {
                queueState(target, 'furia');
                lines.push(`**${target.name}** (Ecos de Raiva): Fúria no próximo turno.`);
            }
        }
        if (event.newLp <= 0) dropFrom(combat, target.id, AURA);
    }
    return lines;
});

/** O ataque pendente contra um monge: esquivar enfileira a Calma; atacado corpo a corpo em Calma, ele ganha um contra-ataque que acerta sozinho */
export const statesOnAttack = async (combat: Combat, pending: PendingAttackData, outcome: { dodged: boolean }): Promise<string> => await safely(async () => {
    const target = combat.combatants.find(candidate => candidate.id === pending.targetId);
    const attacker = combat.combatants.find(candidate => candidate.id === pending.attackerId);
    const owner = await readOwner(target);
    if (!owner || !target || !attacker) return [];
    const lines: string[] = [];

    if (pending.melee && hasState(target.effects, 'calma')) {
        const opportunity: OpportunityData = {
            id: uuidv4(),
            moverId: attacker.id,
            moverName: attacker.name,
            reactorId: target.id,
            reactorName: target.name,
            counter: { abilityKey: AUTOCONSCIENCIA, source: 'Estado de Calma', autoHit: true, meleeOnly: false },
            createdAt: new Date().toISOString()
        };
        combat.opportunities = [ ...(combat.opportunities ?? []), opportunity ];
        lines.push(`**${target.name}** (Calma) pode contra-atacar **${attacker.name}** com acerto garantido.`);
    }
    if (outcome.dodged) {
        queueState(target, 'calma');
        lines.push(`**${target.name}** esquivou: Calma no próximo turno.`);
    }
    return lines;
});

/** Meditação: o MP do começo do turno (o LP é o tick do efeito) */
export const hasMeditation = (effects: readonly AppliedEffect[] | null | undefined): boolean => (effects ?? []).some(applied => applied.ability?.key === 'class:meditacao');
