/**
 * Edição de arma e acessórios com efeito. A arma guarda os valores **originais** (`baseStats`) e a lista de acessórios com o que cada
 * um muda (`accessoryMods`); dano, crítico, acerto, peso e descrição são sempre recalculados a partir deles. Assim tirar um
 * acessório desfaz exatamente o que ele fez. Os acessórios do livro vêm do catálogo (`utils/accessories`, `auto: true`); um
 * acessório antigo ou fora do catálogo continua com o efeito que quem o colocou informar.
 */
import { accessoryNames, findAccessory, piercingMargin, transformDamage, weaponTraits } from './accessories'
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
    /** Veio do catálogo: o app aplica as regras dele na arma */
    auto?: boolean
    /** Elemento escolhido no Switch Elemental */
    element?: string
}

/** O que um acessório do catálogo pode trocar na arma além de dano, acerto, margem e peso */
export interface WeaponTraits {
    range?: string
    categ?: string
    kind?: string
    magazineSize?: number
    effectType?: string | null
    bonus?: string
}

export interface WeaponBaseStats {
    damage: string
    critDamage: string
    critMargin: number
    hitBonus: number
    weight: number
    description: string
    traits?: WeaponTraits
}

export const NO_ACCESSORY = 'Não possui acessórios'

const DAMAGE_TERM = /^\+?(\d*d\d+|\d+)$/i

export const isDamageTerm = (term: string): boolean => term.trim() === '' || DAMAGE_TERM.test(term.trim())

const number = (value: unknown): number => (Number.isFinite(Number(value)) ? Number(value) : 0)

const traitsOf = (weapon: Record<string, any>): WeaponTraits => ({
    range: weapon['range'],
    categ: weapon['categ'],
    kind: weapon['kind'],
    magazineSize: weapon['magazineSize'],
    effectType: weapon['effect']?.effectType,
    bonus: weapon['bonus']
})

/** Os valores originais da arma: os guardados ou, na primeira edição, os de agora */
export function baseStatsOf(weapon: Record<string, any>): WeaponBaseStats {
    if (weapon['baseStats']) {
        const saved = weapon['baseStats'] as WeaponBaseStats
        return saved.traits ? saved : { ...saved, traits: traitsOf(weapon) }
    }
    return {
        traits: traitsOf(weapon),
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
    const list = mods.map(mod => {
        const text = mod.auto ? mod.note : describeAccessory(mod)
        return `• ${mod.name}${mod.element ? ` (${mod.element})` : ''}${text ? `: ${text}` : ''}`
    })

    const automatic = mods.filter(mod => mod.auto)
    const names = automatic.map(mod => mod.name)
    // primeiro as regras que mexem no dado da arma (Estriada, Tungstênio, Teleguiada, Ponta oca), depois os dados somados
    const dice = names.length
        ? transformDamage(base.damage, base.critDamage, names)
        : { damage: base.damage, critical: base.critDamage, critMultiplierBonus: 0 }
    const original: WeaponTraits = base.traits ?? traitsOf(weapon)
    const { effectType, hitExpertise, autoHit, paralyzing, onHitNotes, ...changed } = weaponTraits(
        { ...original, name: weapon['name'], weaponKind: weapon['weaponKind'] },
        names,
        automatic.find(mod => mod.element)?.element
    )

    return {
        ...weapon,
        // só o que o catálogo pode trocar, e nunca `undefined`
        ...Object.fromEntries(Object.entries(changed).filter(([, value]) => value !== undefined)),
        hitExpertise,
        autoHit,
        paralyzing,
        onHitNotes,
        critMultiplierBonus: dice.critMultiplierBonus,
        effect: {
            ...weapon['effect'],
            ...(effectType !== undefined ? { effectType } : {}),
            value: withDamage(dice.damage),
            critValue: dice.critical ? withDamage(dice.critical) : '',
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

/** O acessório do catálogo como `AccessoryMod`; `undefined` se o nome não está no catálogo */
export function catalogMod(weapon: Record<string, any>, name: string, element?: string): AccessoryMod | undefined {
    const def = findAccessory('weapon', name)
    if (!def) return undefined
    return {
        name: def.name,
        auto: true,
        note: def.summary,
        weight: def.weight,
        ...(def.damage ? { damage: def.damage } : {}),
        ...(def.hit ? { hit: def.hit } : {}),
        ...(def.special === 'piercing' ? { critMargin: piercingMargin(weapon) } : {}),
        ...(def.special === 'element' && element ? { element } : {})
    }
}

/** Uma arma nova com os acessórios escolhidos pelo nome (modal da ficha e loja); sem acessórios ela volta como veio */
export function equipWeapon(weapon: Record<string, any>, names: unknown, element?: string): Record<string, any> {
    const chosen = accessoryNames(names)
    if (chosen.length === 0) return { ...weapon, accessories: [] }
    const mods = chosen.map(name => catalogMod(weapon, name, element) ?? { name })
    return composeWeapon(weapon, baseStatsOf({ ...weapon, baseStats: undefined }), mods)
}

/** A arma já montada de volta aos valores originais (com os nomes dos acessórios), para servir de modelo a outra */
export function unequipWeapon(weapon: Record<string, any>): Record<string, any> {
    if (!weapon['baseStats']) return weapon
    return { ...composeWeapon(weapon, baseStatsOf(weapon), []), accessories: weapon['accessories'] }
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
