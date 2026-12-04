import { CombatLog, type Combat, type Combatant } from '@models';
import { v4 as uuidv4 } from 'uuid';
import type { StatsEntry } from '@utils/campaignStatsHelper';
import { rollDice } from '@utils/diceRoller';
import { actionBlocks, blockReason, isBlocked } from '@utils/combat/actionFlags';
import { combatantBudget } from '@utils/combat/actionBudgets';
import { executionSlot, spendAction } from '@utils/combat/engine/actionBudget';
import { abilityStorageKey, describeAbilityUse, planAbility, buildAbilityEffect, healBonusSpecs, ownedPassives, readAbilityDayUses, rulesOf, sheetFoc, STATE_LABEL, type AbilityBlock, type AbilityEffect, type AbilityUseResult, type AbilityUses, type PassiveDef, type PassiveSheet } from '@utils/combat/passives';
import { addPendingAttacks } from '@utils/combat/pendingAttacks';
import type { SummonRequest } from '@utils/combat/summonByAbility';
import { endSustained } from '@utils/combat/sustainedEffect';
import { hasState, syncAura } from '@utils/combat/states';
import { closeReactionsOf } from '@utils/combat/reactions';
import { combatantSide, sanitizeAreaTargets } from '@utils/combat/sides';
import { AbilityDayLimitReached, consumeAbilityDayUse, refundAbilityDayUse } from '@utils/firestore/abilityUses';
import { adminGetDoc } from '@utils/firestore/adminDocs';
import { adjustCharsheetStats } from '@utils/firestore/charsheetStats';
import { healCombatant, healStats } from '@utils/firestore/combatDamage';

/**
 * O jogador usa uma habilidade ativada de classe ou subclasse (`use_ability`, na rota do combate): confere se a ficha a tem, os usos por dia (na ficha) e por combate
 * (no combatente) e o MP; gasta o MP e a ação, soma o uso, cura o próprio personagem ou põe o efeito dela sobre ele, e anuncia no log. Gastar a ação é aviso, nunca trava (o
 * mestre decide), como no resto do combate. O mestre pode liberar uma habilidade de usos esgotados (`force`).
 */

export interface AbilityUseParams {
    combat: Combat;
    combatant: Combatant;
    abilityKey: string;
    choiceId?: string | null;
    /** Quem pede é o mestre */
    isGM: boolean;
    /** O mestre libera os usos esgotados e a cura bloqueada */
    force: boolean;
    /** Habilidade de área: quem foi atingido, como o jogador marcou (o servidor confere o lado e o combate; ver `sides.ts`) */
    targetIds?: unknown;
    /** Põe no combate o que a habilidade invoca (é da rota: precisa da campanha e rola a iniciativa) e devolve as frases para o log */
    summon?: (request: SummonRequest) => Promise<string[]>;
}

export type AbilityUseOutcome =
    | { ok: true; result: AbilityUseResult; warnings: string[]; stats: StatsEntry[] }
    | { ok: false; status: number; body: { error: string; code: string; block?: AbilityBlock; canForce?: boolean; blockedBy?: unknown } };

const failure = (status: number, error: string, code: string, extra: Partial<Extract<AbilityUseOutcome, { ok: false }>['body']> = {}): AbilityUseOutcome =>
    ({ ok: false, status, body: { error, code, ...extra } });

/** A ficha como o Firestore a devolve: o que as passivas leem, mais o MP e os usos por dia */
interface SheetDoc extends PassiveSheet {
    abilityUses?: unknown;
    stats?: { lp?: unknown; maxLp?: unknown; mp?: unknown } | null;
}

const DICE = /^\d*d\d+(\s*\+\s*\d+)?$/i;

function rollOrFail(notation: string, ability: string): { total: number; display: string } {
    const rolled = rollDice(notation);
    if (!rolled || rolled.error) throw new Error(`Fórmula inválida em ${ability}: ${notation}`);
    return { total: rolled.total, display: rolled.display ?? `[${rolled.rolls.join(', ')}]` };
}

/** O efeito com o que depende de dado já rolado (duração "1d4", AP "1d6") e com a duração que outra habilidade muda (Peripécia) */
function resolveEffect(effect: AbilityEffect, def: PassiveDef, owned: readonly PassiveDef[]): AbilityEffect {
    let duration = effect.duration;
    if (duration.dice) duration = { unit: duration.unit, amount: rollOrFail(duration.dice, def.name).total };
    const upgrade = rulesOf(owned, 'abilityDuration').find(({ rule }) => rule.ability === def.key);
    if (upgrade) duration = { unit: duration.unit, amount: upgrade.rule.amount };
    const modifiers = effect.modifiers.map(modifier => (
        (modifier.kind === 'stat_bonus' || modifier.kind === 'stat_penalty') && typeof modifier.value === 'string' && DICE.test(modifier.value)
            ? { ...modifier, value: rollOrFail(modifier.value, def.name).total }
            : modifier
    ));
    return { ...effect, duration, modifiers };
}

export async function runAbilityUse({ combat, combatant, abilityKey, choiceId, isGM, force, targetIds, summon }: AbilityUseParams): Promise<AbilityUseOutcome> {
    const sheet = await adminGetDoc<SheetDoc>('charsheets', combatant.id);
    if (!sheet) return failure(404, 'Ficha não encontrada', 'SHEET_NOT_FOUND');

    const passives = ownedPassives(sheet);
    const currentMp = Number(sheet.stats?.mp ?? combatant.currentMp ?? 0);
    const uses: AbilityUses = { day: readAbilityDayUses(sheet), combat: combatant.abilityUses ?? {} };
    const plan = planAbility({ key: abilityKey, choiceId, currentMp, uses, owned: passives.some(passive => passive.key === abilityKey), ignoreLimits: isGM && force });

    if (!plan.ok || !plan.def?.activation) {
        const status = plan.block === 'sem-habilidade' ? 403 : plan.block === 'nao-ativada' ? 400 : 409;
        return failure(status, plan.reason ?? 'Não foi possível usar a habilidade', 'ABILITY_BLOCKED', { block: plan.block, canForce: isGM && plan.block === 'limite' });
    }

    const { def, cost, choice } = plan;
    const activation = def.activation!;
    // Habilidade de reação só se usa contra um ataque (`react_attack`), não pelo quadrado da seção Ações
    if (activation.reaction) return failure(400, `${def.name} é uma reação: use-a quando um ataque contra o personagem esperar o mestre.`, 'REACTION_ONLY');

    // Área, dano e efeitos: os da variação escolhida ou os da habilidade
    const area = choice?.area ?? activation.area;
    const storage = abilityStorageKey(def.key);

    // Habilidade de estado (Presença Tranquilizante, Harmonia): só nele, uma vez por entrada
    const stateKey = `${storage}-estado`;
    if (activation.requiresState) {
        if (!hasState(combatant.effects, activation.requiresState)) return failure(409, `${def.name}: só no estado de ${STATE_LABEL[activation.requiresState]}.`, 'ABILITY_BLOCKED', { block: 'limite' });
        if (combatant.abilityUses?.[stateKey] === (combatant.stateMemory?.serial ?? 0)) return failure(409, `${def.name}: já usada nesta entrada no estado.`, 'ABILITY_BLOCKED', { block: 'limite' });
    }

    // Invocação com limite de quantos ao mesmo tempo (dois espíritos): conferido antes de gastar
    const summonSpec = choice?.summon ?? activation.summon;
    if (summonSpec?.group) {
        const controlled = combat.combatants.filter(other => other.summonerId === combatant.id && other.summonGroup === summonSpec.group!.name).length;
        if (controlled >= summonSpec.group.max) return failure(409, `${def.name}: o personagem já controla ${controlled} (máximo ${summonSpec.group.max}).`, 'ABILITY_BLOCKED', { block: 'limite' });
    }

    // Habilidade de área: quem foi atingido é o que o jogador marcou, conferido pelo lado e pelo combate (o app não mede distância). Sem área, só quem usa
    const warnings: string[] = [];
    let affected: Combatant[] = [ combatant ];
    if (area) {
        const picked = sanitizeAreaTargets(combat.combatants, combatant.id, area, targetIds);
        if (picked.ids.length === 0) {
            return failure(400, `${def.name}: marque quem foi atingido.`, 'AREA_TARGETS_REQUIRED');
        }
        affected = picked.ids.map(id => combat.combatants.find(candidate => candidate.id === id)).filter((candidate): candidate is Combatant => Boolean(candidate));
        for (const id of picked.dropped) {
            const name = combat.combatants.find(candidate => candidate.id === id)?.name;
            warnings.push(name ? `${name} não pode ser atingido por ${def.name} (lado errado ou passou do limite de alvos).` : 'Um dos alvos marcados não está mais no combate.');
        }
    }

    // "Uma vez para cada aliado por combate": quem já recebeu fica de fora
    const targetKey = (id: string): string => `${storage}-alvo-${abilityStorageKey(id)}`;
    if (activation.oncePerTarget) {
        const fresh = affected.filter(target => !combatant.abilityUses?.[targetKey(target.id)]);
        for (const target of affected.filter(entry => !fresh.includes(entry))) warnings.push(`${target.name} já recebeu ${def.name} neste combate.`);
        if (fresh.length === 0) return failure(409, `${def.name}: os alvos marcados já a receberam neste combate.`, 'ABILITY_BLOCKED', { block: 'limite' });
        affected = fresh;
    }

    // Efeito marcado contra um inimigo: acumula até o limite
    const versusId = activation.versus ? affected[0]?.id : undefined;
    if (activation.stacks && versusId) {
        const stacked = (combatant.effects ?? []).filter(applied => applied.ability?.key === def.key && applied.ability.vs === versusId).length;
        if (stacked >= activation.stacks) return failure(409, `${def.name}: já está no máximo (${activation.stacks}x) contra ${affected[0]!.name}.`, 'ABILITY_BLOCKED', { block: 'limite' });
    }

    // Necrose, Incurável...: quem recebe a cura não a recebe. O mestre cura mesmo assim (`force`). Em área, quem tem o bloqueio fica sem a cura (aviso) e o resto recebe
    let healable = affected;
    if (activation.heal) {
        const forced = isGM && force;
        const blockedTargets = forced ? [] : affected.filter(target => isBlocked(actionBlocks(target.effects), 'no_healing'));
        if (!area && blockedTargets.length > 0) {
            const blocks = actionBlocks(combatant.effects);
            return failure(409, `${blockReason(blocks, 'no_healing', combatant.name)}.${isGM ? '' : ' Peça ao mestre.'}`, 'HEALING_BLOCKED', { blockedBy: blocks.no_healing, canForce: isGM });
        }
        healable = affected.filter(target => !blockedTargets.includes(target) && (!activation.heal!.alliesOnly || combatantSide(target) === combatantSide(combatant)));
        for (const target of blockedTargets) warnings.push(`${blockReason(actionBlocks(target.effects), 'no_healing', target.name)}: ele não recebeu a cura.`);
    }

    // O uso do dia é somado primeiro, numa transação (dois cliques seguidos não passam do limite); se algo falhar depois, ele é devolvido
    const dayLimit = (activation.limits ?? []).find(limit => limit.per === 'dia');
    let dayUseTaken = false;
    if (dayLimit) {
        try {
            await consumeAbilityDayUse(combatant.id, def.key, isGM && force ? Number.MAX_SAFE_INTEGER : dayLimit.max);
            dayUseTaken = true;
        } catch (error) {
            if (error instanceof AbilityDayLimitReached) {
                return failure(409, `${def.name}: acabaram os usos do dia.`, 'ABILITY_BLOCKED', { block: 'limite', canForce: isGM });
            }
            throw error;
        }
    }

    try {
        const stats: StatsEntry[] = [];

        // MP: sai da ficha (a conta do MP é a da ficha); zerar o MP acaba com as magias sustentadas, como em qualquer gasto
        if (cost > 0) {
            await adjustCharsheetStats(combatant.id, { mp: -cost });
            combatant.currentMp = Math.max(0, currentMp - cost);
            if (combatant.currentMp <= 0) endSustained(combat, combatant.id);
        }

        // Ação da rodada: é aviso, nunca trava. Habilidade sem ação no texto não gasta nenhuma
        if (activation.execution) {
            const spent = spendAction(combatantBudget(combatant), activation.execution);
            if (spent.ok) {
                combatant.actions = spent.budget;
                if (executionSlot(activation.execution) === 'reacao') combat.reactions = closeReactionsOf(combat.reactions, combatant.id);
            } else {
                warnings.push(`${combatant.name} já não tinha a ação ${activation.execution} disponível nesta rodada.`);
            }
        }

        // O uso neste combate (e em quais alvos, quando cada um só a recebe uma vez)
        const used: Record<string, number> = { ...(combatant.abilityUses ?? {}), [storage]: (combatant.abilityUses?.[storage] ?? 0) + 1 };
        if (activation.oncePerTarget) for (const target of affected) used[targetKey(target.id)] = 1;
        if (activation.requiresState) used[stateKey] = combatant.stateMemory?.serial ?? 0;
        combatant.abilityUses = used;

        // Recuperação de quem usa
        if (activation.restore?.mp) {
            const gained = rollOrFail(activation.restore.mp, def.name).total;
            const change = await adjustCharsheetStats(combatant.id, { mp: gained });
            if (change.mp) combatant.currentMp = change.mp.after;
            warnings.push(`${def.name}: ${gained} de MP recuperado (até o máximo).`);
        }
        if (activation.restore?.lp) {
            if (isBlocked(actionBlocks(combatant.effects), 'no_healing')) warnings.push(`${blockReason(actionBlocks(combatant.effects), 'no_healing', combatant.name)}: sem a cura.`);
            else {
                const change = await healCombatant(combat, combatant.id, rollOrFail(activation.restore.lp, def.name).total);
                if (change) stats.push(...healStats(combatant, change));
            }
        }

        // Cura: os dados são rolados aqui (o servidor decide), uma rolagem por alvo, e a vida sobe até o máximo de agora
        let heal: AbilityUseResult['heal'] = null;
        const heals: NonNullable<AbilityUseResult['heals']> = [];
        const healedBy = new Map<string, number>();
        if (activation.heal) {
            const foc = activation.heal.plusFoc ? sheetFoc(sheet) : 0;
            const notation = `${activation.heal.dice}${foc > 0 ? `+${foc}` : ''}`;

            for (const target of healable) {
                const rolled = rollDice(notation);
                if (!rolled || rolled.error) throw new Error(`Fórmula de cura inválida em ${def.name}: ${notation}`);

                // Harmonia: +2d8 nas curas de quem está nela
                const extra = healBonusSpecs(combatant.effects).flatMap(spec => spec.dice).reduce((sum, dice) => sum + rollOrFail(dice, def.name).total, 0);
                const change = await healCombatant(combat, target.id, rolled.total + extra);
                const applied = change ? Math.max(0, (change.target.currentLp ?? 0) - change.oldLp) : 0;
                const display = rolled.display ?? `[${rolled.rolls.join(', ')}]`;
                healedBy.set(target.id, applied);
                heals.push({ id: target.id, name: target.name, notation, display, total: rolled.total + extra, applied });
                if (change) stats.push(...healStats(combatant, change));
            }
            // Habilidade de uma pessoa só: a cura é a dela (o cartão do chat); em área, cada alvo tem a sua em `heals`
            if (!area && heals[0]) heal = { notation, display: heals[0].display, total: heals[0].total, applied: heals[0].applied };
        }

        // Efeito sobre cada alvo (quem usa, se não houver área); usar de novo a mesma habilidade troca o efeito anterior que o mesmo personagem pôs ali. Em área de
        // qualquer um, os do outro lado recebem o efeito de inimigo; contra um inimigo marcado (`versus`), o efeito fica em quem usa ou nos aliados e só vale contra ele
        // No estado certo (Reflexos em Calma) vale o efeito maior e o estado dura mais um turno
        const boosted = activation.whenState && hasState(combatant.effects, activation.whenState.state) ? activation.whenState : undefined;
        if (boosted) for (const applied of combatant.effects ?? []) if (applied.state === boosted.state && !applied.indefinite) applied.remaining += 1;
        const rawEffect = boosted?.effect ?? choice?.effect ?? activation.effect;
        const rawEnemy = choice?.enemyEffect ?? activation.enemyEffect;
        const effect = rawEffect ? resolveEffect(rawEffect, def, passives) : undefined;
        const enemyEffect = rawEnemy ? resolveEffect(rawEnemy, def, passives) : undefined;
        if (effect) {
            const mine = (applied: { ability?: { key: string }; appliedById?: string }): boolean => applied.ability?.key === def.key && (applied.appliedById ?? combatant.id) === combatant.id;
            // "Só um alvo de cada vez": o efeito que o mesmo personagem pôs antes sai de quem o tinha, seja quem for
            if (effect.exclusive) {
                for (const other of combat.combatants) other.effects = (other.effects ?? []).filter(applied => !mine(applied));
            }
            const recipients = activation.versus === 'self' ? [ combatant ]
                : activation.versus === 'allies' ? combat.combatants.filter(other => other.id !== combatant.id && combatantSide(other) === combatantSide(combatant))
                    : affected;
            for (const target of recipients) {
                const own = enemyEffect && combatantSide(target) !== combatantSide(combatant) ? enemyEffect : effect;
                if (!activation.stacks) target.effects = (target.effects ?? []).filter(applied => !mine(applied));
                target.effects = [ ...(target.effects ?? []), buildAbilityEffect(def, own, choice, combat.round, combatant.name, combatant.id, versusId) ];
            }
        }

        // O que se paga em LP para manter (Aura Efêmera) e a aura já no formato do estado de quem a gerou
        if (activation.upkeep) {
            const upkeep = { duration: { unit: 'combate' as const }, description: `Mantém ${def.name}: perde ${activation.upkeep.lp} LP por turno (tire o efeito para encerrar).`, modifiers: [], tick: { kind: 'damage' as const, dice: String(activation.upkeep.lp) } };
            combatant.effects = [ ...(combatant.effects ?? []).filter(applied => !(applied.ability?.key === def.key && applied.ability.choiceId === 'custo')), buildAbilityEffect(def, upkeep, { id: 'custo', label: `${def.name} (custo)` }, combat.round, combatant.name, combatant.id) ];
            syncAura(combat, combatant);
        }

        // Dano: um dado só para todos os alvos; cada alvo vira um ataque sem teste de acerto, que o mestre confirma (resistências e fraquezas são dele)
        let damage: AbilityUseResult['damage'] = null;
        const harm = choice?.damage ?? activation.damage;
        if (harm) {
            const rolled = rollOrFail(harm.dice, def.name);
            damage = { notation: harm.dice, display: rolled.display, total: rolled.total };
            const victims = affected.filter(target => target.id !== combatant.id);
            const groupId = victims.length > 1 ? uuidv4() : undefined;
            const name = choice ? `${def.name} (${choice.label})` : def.name;
            combat.pendingAttacks = addPendingAttacks(combat.pendingAttacks, victims.map(target => ({
                id: uuidv4(),
                attackerId: combatant.id,
                attackerName: combatant.name,
                targetId: target.id,
                targetName: target.name,
                source: 'manual' as const,
                name,
                kind: harm.kind,
                attackType: harm.type,
                attackTotal: 0,
                rolls: [],
                bonus: 0,
                autoHit: true,
                noDefense: true,
                damageRolled: rolled.total,
                ...(groupId ? { groupId, groupSize: victims.length } : {}),
                createdAt: new Date().toISOString()
            })));
        }

        let summoned: string[] = [];
        if (summonSpec && summon) {
            const duration = summonSpec.effect ? resolveEffect(summonSpec.effect, def, passives) : undefined;
            summoned = await summon({
                spec: summonSpec,
                ...(summonSpec.labelled && choice ? { label: choice.label } : {}),
                effect: () => (duration ? buildAbilityEffect(def, duration, choice, combat.round, combatant.name, combatant.id) : null)
            });
        }

        const targetNames = area ? affected.map(target => target.name) : [];
        const description = describeAbilityUse({
            actor: combatant.name, ability: def.name, choice: choice?.label, cost, heal, effect,
            ...(damage ? { damage: damage.total } : {}),
            ...(area ? { targets: targetNames, healed: [ ...healedBy ].map(([ id, applied ]) => ({ name: affected.find(target => target.id === id)?.name ?? id, applied })) } : {})
        });
        // Um log só: o chat mostra apenas o último de cada ação
        const message = [ description, ...summoned ].join('\n');
        combat.logs.push(new CombatLog({
            round: combat.round,
            type: heal || heals.length > 0 ? 'heal' : effect ? 'effect_applied' : 'action',
            actorId: combatant.id,
            actorName: combatant.name,
            targetId: affected.length === 1 ? affected[0]!.id : combatant.id,
            targetName: affected.length === 1 ? affected[0]!.name : combatant.name,
            ...(heal ? { value: heal.applied } : {}),
            message
        }));

        return {
            ok: true,
            warnings,
            stats,
            result: {
                key: def.key,
                name: def.name,
                choice: choice?.label ?? null,
                cost,
                execution: activation.execution ?? '',
                damage,
                heal,
                effect: effect ? { name: choice?.label ?? def.name, description: effect.description } : null,
                ...(area ? { targets: affected.map(target => ({ id: target.id, name: target.name, ...(healedBy.has(target.id) ? { healed: healedBy.get(target.id) } : {}) })), heals } : {}),
                message
            }
        };
    } catch (error) {
        if (dayUseTaken) await refundAbilityDayUse(combatant.id, def.key).catch(() => undefined);
        throw error;
    }
}
