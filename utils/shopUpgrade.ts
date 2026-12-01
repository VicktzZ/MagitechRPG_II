import { toSheetMoney } from './shop'

/**
 * Upgrade de raridade na loja (regra do dono, 30/11/2026): cada degrau dá **+2 no dano** da arma e **+4 no crítico** ou **+1 no AP**
 * da armadura. Os custos usam a unidade da ficha: com a loja em Ienes, 30 aparece como ¥30000; em Sucata, ¢30.
 */

export const UPGRADE_STEPS: Record<string, { next: string; cost: number }> = {
    Comum: { next: 'Incomum', cost: 30 },
    Incomum: { next: 'Raro', cost: 70 },
    Raro: { next: 'Épico', cost: 150 },
    Épico: { next: 'Lendário', cost: 300 },
    Lendário: { next: 'Relíquia', cost: 550 }
}

export const WEAPON_UPGRADE_DAMAGE = 2
/** O crítico ganha o dobro (arma sem fórmula própria de crítico já dobra o dano ao acertar crítico) */
export const WEAPON_UPGRADE_CRITICAL = WEAPON_UPGRADE_DAMAGE * 2
export const ARMOR_UPGRADE_AP = 1

/** O próximo degrau de uma raridade; item sem raridade vale Comum, e as de fora da escada (Mágico, Único...) não sobem */
export const upgradeStep = (rarity: unknown): { next: string; cost: number } | null =>
    UPGRADE_STEPS[String(rarity || 'Comum')] ?? null

/** Soma um valor fixo a uma fórmula de dano, juntando com o fixo que ela já termina: "2d6+2" + 2 = "2d6+4". Vazia continua vazia */
export function addToFormula(formula: unknown, amount: number): string {
    const clean = String(formula ?? '').trim()
    if (!clean) return ''
    if (/^\d+$/.test(clean)) return String(Number(clean) + amount)

    const trailing = /^(.*\S)\s*([+-])\s*(\d+)$/.exec(clean)
    const base = trailing ? trailing[1]!.trim() : clean
    const total = amount + (trailing ? Number(trailing[3]) * (trailing[2] === '-' ? -1 : 1) : 0)

    if (total === 0) return base
    return `${base}${total > 0 ? '+' : '-'}${Math.abs(total)}`
}

export type UpgradeKind = 'weapon' | 'armor'

export interface UpgradeOption {
    kind: UpgradeKind
    /** Como o servidor acha o item: o id (ou o nome, em item antigo sem id) */
    key: string
    name: string
    rarity: string
    next: string
    cost: number
    /** O que muda, antes e depois: "2d6 → 2d6+2" */
    changes: string[]
    /** O item já com o upgrade */
    upgraded: Record<string, any>
}

const armorAp = (armor: Record<string, any>): number => Number(armor['ap'] || armor['value'] || 0) || 0

/** O upgrade de um item, ou `null` se a raridade dele não sobe */
export function upgradeOption(kind: UpgradeKind, item: Record<string, any>): UpgradeOption | null {
    const rarity = String(item['rarity'] || 'Comum')
    const step = upgradeStep(rarity)
    if (!step) return null

    const base = {
        kind,
        key: String(item['id'] || item['name']),
        name: String(item['name'] ?? ''),
        rarity,
        next: step.next,
        cost: step.cost
    }

    if (kind === 'weapon') {
        const damage = addToFormula(item['effect']?.value, WEAPON_UPGRADE_DAMAGE)
        if (!damage) return null
        const critical = addToFormula(item['effect']?.critValue, WEAPON_UPGRADE_CRITICAL)

        return {
            ...base,
            changes: [
                `Dano ${item['effect']?.value} → ${damage}`,
                ...(critical ? [`Crítico ${item['effect']?.critValue} → ${critical}`] : [])
            ],
            upgraded: {
                ...item,
                rarity: step.next,
                effect: { ...item['effect'], value: damage, ...(critical ? { critValue: critical } : {}) },
                // Arma já editada guarda os valores originais (`weaponEdit.ts`): o upgrade entra neles, senão a próxima edição o apagaria
                ...(item['baseStats']
                    ? {
                          baseStats: {
                              ...item['baseStats'],
                              damage: addToFormula(item['baseStats'].damage, WEAPON_UPGRADE_DAMAGE),
                              critDamage: addToFormula(item['baseStats'].critDamage, WEAPON_UPGRADE_CRITICAL)
                          }
                      }
                    : {})
            }
        }
    }

    const ap = armorAp(item)
    return {
        ...base,
        changes: [`AP ${ap} → ${ap + ARMOR_UPGRADE_AP}`],
        upgraded: {
            ...item,
            rarity: step.next,
            ap: ap + ARMOR_UPGRADE_AP,
            // quando `value` guarda o AP (itens antigos) ele sobe junto; quando é preço, fica
            ...(Number(item['value']) === ap ? { value: ap + ARMOR_UPGRADE_AP } : {})
        }
    }
}

/** A lista como veio do banco: array ou objeto de chaves numéricas */
const listOf = (value: unknown): Array<Record<string, any>> =>
    (Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value) : []).filter(
        Boolean
    ) as Array<Record<string, any>>

export interface UpgradeSheet {
    inventory?: { money?: number | null; weapons?: unknown; armors?: unknown } | null
    stats?: { ap?: number | null; maxAp?: number | null } | null
}

/** Tudo da ficha que ainda pode subir de raridade */
export function upgradeOptions(sheet: UpgradeSheet | null | undefined): UpgradeOption[] {
    return (['weapon', 'armor'] as const).flatMap(kind =>
        listOf(sheet?.inventory?.[kind === 'weapon' ? 'weapons' : 'armors']).flatMap(
            item => upgradeOption(kind, item) ?? []
        )
    )
}

export interface UpgradePlan {
    option: UpgradeOption
    /** O custo na unidade do dinheiro da ficha */
    cost: number
    /** Os campos da ficha a gravar (caminhos de campo), já com o dinheiro descontado */
    fields: Record<string, unknown>
}

/**
 * O que gravar para subir um item. `fromRarity` é a raridade que a tela mostrava: se o item já subiu (clique repetido, outra aba),
 * não cobra de novo. Devolve o motivo em texto quando não dá.
 */
export function planUpgrade(
    sheet: UpgradeSheet,
    kind: UpgradeKind,
    key: string,
    fromRarity: string,
    currency?: unknown
): UpgradePlan | string {
    const field = kind === 'weapon' ? 'weapons' : 'armors'
    const list = listOf(sheet.inventory?.[field])
    const index = list.findIndex(
        item => String(item['id'] || item['name']) === key && String(item['rarity'] || 'Comum') === fromRarity
    )
    if (index === -1) return 'Esse item mudou ou não está mais no inventário'

    const option = upgradeOption(kind, list[index]!)
    if (!option) return 'Esse item não pode subir de raridade'

    const money = Number(sheet.inventory?.money) || 0
    const cost = toSheetMoney(option.cost, currency)
    if (money < cost) return 'Dinheiro insuficiente'

    return {
        option,
        cost,
        fields: {
            [`inventory.${field}`]: list.map((item, position) => (position === index ? option.upgraded : item)),
            'inventory.money': money - cost,
            ...(kind === 'armor'
                ? {
                      'stats.ap': (Number(sheet.stats?.ap) || 0) + ARMOR_UPGRADE_AP,
                      'stats.maxAp': (Number(sheet.stats?.maxAp) || 0) + ARMOR_UPGRADE_AP
                  }
                : {})
        }
    }
}
