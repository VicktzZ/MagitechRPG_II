import type { Combat, Combatant } from '@models';
import { actionBlocks, isBlocked } from '@utils/combat/actionFlags';
import { STATE_LABEL, type CombatState } from '@utils/combat/passives';
import { hasState, stateEffect, statesOnDamage, syncAura } from '@utils/combat/states';
import { rollDice } from '@utils/diceRoller';
import { damageCombatant, healCombatant } from '@utils/firestore/combatDamage';

/**
 * O botão "Vínculos" do mestre (decisão do dono, 04/12/2026: vínculo é lembrete mais um botão manual; o app não propaga dano sozinho):
 *  - `transfer`: o LP que cada escolhido recebe sai de quem dá (Vínculo Obscuro, Florido e Druídico; doação da Fraternidade do Animante);
 *  - `spread`: cada outro vinculado sofre metade do dano (Vínculo Doloroso);
 *  - `state`: um estado do Monge passa a quem ele toca (Meditação).
 */

export type LinkMode = 'transfer' | 'spread' | 'state';

export interface LinkRequest {
    mode?: unknown;
    /** Quem dá o LP ou o estado */
    combatantId?: unknown;
    /** Quem recebe, ou os outros vinculados */
    combatantIds?: unknown;
    /** "25", "1d6" ou "2d10+5" */
    amount?: unknown;
    state?: unknown;
}

export type LinkResult = { error: string } | { lines: string[]; warnings: string[] };

const PASSABLE: readonly CombatState[] = [ 'calma', 'furia', 'divino' ];

export function linkAmount(raw: unknown): string | null {
    const text = String(raw ?? '').replace(/\s+/g, '');
    return /^([1-9]\d{0,3}|[1-9]\d?d[1-9]\d{0,2}(\+\d{1,3})?)$/i.test(text) ? text : null;
}

const roll = (amount: string): number => (/^\d+$/.test(amount) ? Number(amount) : rollDice(amount)?.total ?? 0);

export async function runLink(combat: Combat, request: LinkRequest): Promise<LinkResult> {
    const { mode } = request;
    if (mode !== 'transfer' && mode !== 'spread' && mode !== 'state') return { error: 'Escolha o que fazer' };

    const source = mode === 'spread' ? undefined : combat.combatants.find(combatant => combatant.id === request.combatantId);
    if (mode !== 'spread' && !source) return { error: 'Escolha de quem sai' };

    const wanted = new Set(Array.isArray(request.combatantIds) ? request.combatantIds.map(String) : []);
    const targets = combat.combatants.filter(combatant => wanted.has(combatant.id) && combatant.id !== source?.id);
    if (targets.length === 0) return { error: 'Escolha quem recebe' };

    if (mode === 'state') return passState(combat, source!, targets, request.state);

    const amount = linkAmount(request.amount);
    if (!amount) return { error: 'Informe um número ou um dado (ex.: 25, 1d6, 2d10+5)' };

    const lines: string[] = [];
    const warnings: string[] = [];

    if (mode === 'spread') {
        const damage = roll(amount);
        const half = Math.floor(damage / 2);
        if (half <= 0) return { error: 'Metade desse dano é zero' };
        for (const target of targets) {
            const change = await damageCombatant(combat, target.id, half);
            if (!change) continue;
            if (change.inverted) {
                lines.push(`**${target.name}** (vínculo, polaridades invertidas) recuperou ${half} LP.`);
                continue;
            }
            const states = await statesOnDamage(combat, { targetId: target.id, oldLp: change.oldLp, newLp: change.target.currentLp ?? 0, dealt: half });
            lines.push(`**${target.name}** sofreu ${half} de dano pelo vínculo (metade de ${damage}).${states}`);
        }
        return { lines, warnings };
    }

    for (const target of targets) {
        if (isBlocked(actionBlocks(target.effects), 'no_healing')) {
            warnings.push(`${target.name} não recebe cura: nada foi transferido a esse alvo.`);
            continue;
        }
        const moved = Math.min(roll(amount), source!.currentLp ?? 0);
        if (moved <= 0) {
            warnings.push(`${source!.name} não tem LP para dar a ${target.name}.`);
            continue;
        }
        await damageCombatant(combat, source!.id, moved);
        await healCombatant(combat, target.id, moved);
        lines.push(`**${source!.name}** transferiu ${moved} LP a **${target.name}**.`);
    }
    return { lines, warnings };
}

function passState(combat: Combat, source: Combatant, targets: Combatant[], raw: unknown): LinkResult {
    const state = PASSABLE.find(candidate => candidate === raw);
    if (!state || !hasState(source.effects, state)) return { error: `${source.name} não está nesse estado` };
    if (targets.length > 1) return { error: 'Um estado passa para uma criatura só' };

    const target = targets[0]!;
    source.effects = (source.effects ?? []).filter(applied => applied.state !== state);
    // O estado vai sem o que as habilidades de subclasse do monge somam a ele
    target.effects = [ ...(target.effects ?? []).filter(applied => applied.state !== state), stateEffect(state, new Set(), target, combat.round) ];
    syncAura(combat, source);
    return { lines: [ `**${source.name}** passou o estado de **${STATE_LABEL[state]}** a **${target.name}**.` ], warnings: [] };
}
