import type { AppliedEffect, Combat, Combatant, CombatEffectModifier } from '@models'

/**
 * Exaustão de Mana (regra do dono, 29/11/2026): condição **derivada do MP atual**, nunca gravada. Some sozinha quando o MP volta.
 *  - Nível 1 (MP em 25% do máximo ou menos): desvantagem em Percepção;
 *  - Nível 2 (10% ou menos): também desvantagem no teste de magia e nas resistências;
 *  - Nível 3 (0 MP): também não conjura.
 * Vira um efeito "aplicado" só na memória do navegador (`attachManaExhaustion`), então rolagens, avisos e bloqueios que já leem
 * os efeitos do combatente passam a respeitá-la. Vale só em combate ativo, como os outros efeitos.
 */

export const MANA_EXHAUSTION_ID = 'derived-mana-exhaustion'

export type ManaExhaustionLevel = 0 | 1 | 2 | 3

export function manaExhaustionLevel(mp: unknown, maxMp: unknown): ManaExhaustionLevel {
    const max = Number(maxMp)
    const current = Number(mp)
    // sem máximo (quem não usa mana) ou sem o valor não há exaustão
    if (mp === null || mp === undefined || !Number.isFinite(current) || !Number.isFinite(max) || max <= 0) return 0
    if (current <= 0) return 3
    if (current <= max * 0.1) return 2
    if (current <= max * 0.25) return 1
    return 0
}

const LEVEL_MODIFIERS: Record<Exclude<ManaExhaustionLevel, 0>, CombatEffectModifier[]> = {
    1: [{ kind: 'disadvantage', target: 'perception' }],
    2: [
        { kind: 'disadvantage', target: 'perception' },
        { kind: 'disadvantage', target: 'spell', note: 'No teste de magia' },
        { kind: 'disadvantage', target: 'resistance' }
    ],
    3: [
        { kind: 'disadvantage', target: 'perception' },
        { kind: 'disadvantage', target: 'spell', note: 'No teste de magia' },
        { kind: 'disadvantage', target: 'resistance' },
        { kind: 'no_spells', note: 'Sem mana, não conjura' }
    ]
}

export function manaExhaustionEffect(level: Exclude<ManaExhaustionLevel, 0>): AppliedEffect {
    return {
        id: MANA_EXHAUSTION_ID,
        effectId: MANA_EXHAUSTION_ID,
        snapshot: {
            id: MANA_EXHAUSTION_ID,
            name: 'Exaustão de Mana',
            description: 'Pouco MP restante. Some sozinha quando a mana volta.',
            category: 'debuff',
            timing: 'round',
            color: '#9ca3af',
            icon: '',
            usesLevels: true,
            levels: ([1, 2, 3] as const).map(each => ({
                level: each,
                formula: '0',
                duration: 0,
                indefinite: true,
                modifiers: LEVEL_MODIFIERS[each]
            })),
            scope: 'global',
            createdAt: ''
        },
        level,
        remaining: 0,
        indefinite: true,
        appliedAtRound: 0
    } as unknown as AppliedEffect
}

export const isManaExhaustion = (effect: Pick<AppliedEffect, 'effectId'>): boolean =>
    effect.effectId === MANA_EXHAUSTION_ID

export interface ExhaustionSheet {
    id?: string
    systemId?: string | null
    stats?: { mp?: number | null; maxMp?: number | null } | null
}

export interface ExhaustionOptions {
    sheets: readonly ExhaustionSheet[]
    /** A mana das criaturas é do mestre: só ele vê a exaustão delas (o nome do efeito entregaria o MP baixo aos jogadores) */
    isGM: boolean
    campaignMode?: string | null
}

/** O combate com a exaustão de quem está com pouco MP; devolve o mesmo objeto quando ninguém está */
export function attachManaExhaustion<T extends Pick<Combat, 'isActive' | 'combatants'>>(
    combat: T,
    { sheets, isGM, campaignMode }: ExhaustionOptions
): T {
    if (!combat.isActive || campaignMode === 'Roguelite' || !Array.isArray(combat.combatants)) return combat

    let changed = false
    const combatants: Combatant[] = combat.combatants.map(combatant => {
        let level: ManaExhaustionLevel = 0
        if (combatant.type === 'player') {
            const sheet = sheets.find(each => each.id === combatant.id)
            if (sheet && !sheet.systemId) level = manaExhaustionLevel(sheet.stats?.mp, sheet.stats?.maxMp)
        } else if (isGM) {
            level = manaExhaustionLevel(combatant.currentMp, combatant.maxMp)
        }
        if (level === 0) return combatant

        changed = true
        return { ...combatant, effects: [...(combatant.effects ?? []), manaExhaustionEffect(level)] }
    })

    return changed ? { ...combat, combatants } : combat
}
