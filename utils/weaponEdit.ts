/**
 * Edição de arma e acessórios com efeito. A arma guarda os valores **originais** (`baseStats`) e a lista de acessórios com o que cada
 * um muda (`accessoryMods`); dano, crítico, acerto, peso e descrição são sempre recalculados a partir deles. Assim tirar um
 * acessório desfaz exatamente o que ele fez. O sistema não tem tabela de efeitos por acessório: quem coloca informa o efeito.
 */
import { addToFormula } from './shopUpgrade'

export interface AccessoryMod {
    name: string
    /** Somado ao dano e ao crítico: "2" ou "1d4" */
    damage?: string
    /** Somado ao teste de acerto */
    hit?: number
    /** Quanto a margem de crítico baixa (1 faz 20 virar 19) */
    critMargin?: number
    /** Peso do acessório, em kg */
    weight?: number
    /** O que mais ele faz, em texto */
    note?: string
}

export interface WeaponBaseStats {
    damage: string
    critDamage: string
    critMargin: number
    hitBonus: number
    weight: number
    description: string
}

export const NO_ACCESSORY = 'Não possui acessórios'

const DAMAGE_TERM = /^\+?(\d*d\d+|\d+)$/i

export const isDamageTerm = (term: string): boolean => term.trim() === '' || DAMAGE_TERM.test(term.trim())

const number = (value: unknown): number => (Number.isFinite(Number(value)) ? Number(value) : 0)

/** Os valores originais da arma: os guardados ou, na primeira edição, os de agora */
export function baseStatsOf(weapon: Record<string, any>): WeaponBaseStats {
    if (weapon['baseStats']) return weapon['baseStats'] as WeaponBaseStats
    return {
        damage: String(weapon['effect']?.value ?? ''),
        critDamage: String(weapon['effect']?.critValue ?? ''),
        critMargin: number(weapon['effect']?.critChance) || 20,
        hitBonus: number(weapon['hitBonus']),
        weight: number(weapon['weight']),
        description: String(weapon['description'] ?? '')
    }
}

/** Os acessórios da arma; os antigos (só o nome) vêm sem efeito */
export function accessoriesOf(weapon: Record<string, any>): AccessoryMod[] {
    if (weapon['accessoryMods']) return weapon['accessoryMods'] as AccessoryMod[]
    const legacy = weapon['accessories']
    const names: unknown[] = Array.isArray(legacy)
        ? legacy
        : legacy && typeof legacy === 'object'
          ? Object.values(legacy)
          : legacy
            ? [legacy]
            : []
    return names
        .map(String)
        .filter(name => name && name !== NO_ACCESSORY)
        .map(name => ({ name }))
}

function addDamage(formula: string, term: string): string {
    const clean = term.trim().replace(/^\+/, '')
    if (!formula || !clean) return formula
    return /^\d+$/.test(clean) ? addToFormula(formula, Number(clean)) : `${formula}+${clean}`
}

/** O que o acessório muda, em uma linha: "+2 de dano, +1 no acerto" */
export function describeAccessory(mod: AccessoryMod): string {
    const signed = (value: number): string => `${value > 0 ? '+' : ''}${value}`
    return [
        mod.damage?.trim() ? `+${mod.damage.trim().replace(/^\+/, '')} de dano` : '',
        mod.hit ? `${signed(mod.hit)} no acerto` : '',
        mod.critMargin ? `margem de crítico −${mod.critMargin}` : '',
        mod.weight ? `${signed(mod.weight)} kg` : '',
        mod.note?.trim() ?? ''
    ]
        .filter(Boolean)
        .join(', ')
}

/** A arma com os valores originais mais os acessórios, na descrição também */
export function composeWeapon(
    weapon: Record<string, any>,
    base: WeaponBaseStats,
    mods: readonly AccessoryMod[]
): Record<string, any> {
    const total = (key: 'hit' | 'critMargin' | 'weight'): number => mods.reduce((sum, mod) => sum + number(mod[key]), 0)
    const withDamage = (formula: string): string =>
        mods.reduce((result, mod) => addDamage(result, mod.damage ?? ''), formula)
    const reduction = total('critMargin')
    const list = mods.map(mod => `• ${mod.name}${describeAccessory(mod) ? `: ${describeAccessory(mod)}` : ''}`)

    return {
        ...weapon,
        effect: {
            ...weapon['effect'],
            value: withDamage(base.damage),
            critValue: withDamage(base.critDamage),
            critChance: reduction ? Math.min(20, Math.max(2, base.critMargin - reduction)) : base.critMargin
        },
        hitBonus: base.hitBonus + total('hit'),
        weight: Math.max(0, Math.round((base.weight + total('weight')) * 100) / 100),
        description: [base.description.trim(), list.length ? `Acessórios:\n${list.join('\n')}` : '']
            .filter(Boolean)
            .join('\n\n'),
        accessories: mods.map(mod => mod.name),
        accessoryMods: mods.map(mod => ({ ...mod })),
        baseStats: { ...base }
    }
}

/** Os campos da ficha a gravar depois de editar a arma de índice `index`; a carga acompanha a mudança de peso */
export function weaponSaveFields(
    weapons: ReadonlyArray<Record<string, any>>,
    index: number,
    next: Record<string, any>,
    cargo: unknown
): Record<string, unknown> {
    const difference = number(next['weight']) - number(weapons[index]?.['weight'])
    return {
        // o Firestore recusa `undefined`
        'inventory.weapons': JSON.parse(
            JSON.stringify(weapons.map((weapon, position) => (position === index ? next : weapon)))
        ),
        ...(difference ? { 'capacity.cargo': Math.max(0, Math.round((number(cargo) + difference) * 100) / 100) } : {})
    }
}
