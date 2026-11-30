/**
 * Regras puras da loja da campanha: quem a vê, o que pode comprar, como o mestre mexe no estoque e como o jogador filtra a lista.
 * Decisões do dono (30/11/2026): só o mestre renova o estoque; limites de inventário só no Roguelite (2 armas e 1 armadura).
 */

export type ShopKind = 'weapon' | 'armor' | 'item' | 'spell' | 'skill' | 'upgrade' | 'other'

export const SHOP_KIND_LABEL: Record<ShopKind, string> = {
    weapon: 'Arma',
    armor: 'Armadura',
    item: 'Item',
    spell: 'Magia',
    skill: 'Habilidade',
    upgrade: 'Aprimoramento',
    other: 'Outro'
}

const KIND_BY_TYPE: Record<string, ShopKind> = {
    WEAPON: 'weapon',
    ARMA: 'weapon',
    ARMOR: 'armor',
    ARMADURA: 'armor',
    ITEM: 'item',
    SPELL: 'spell',
    MAGIA: 'spell',
    SKILL: 'skill',
    HABILIDADE: 'skill',
    UPGRADE: 'upgrade',
    APRIMORAMENTO: 'upgrade',
    ACCESSORY: 'upgrade',
    ACESSÓRIO: 'upgrade'
}

export const shopKind = (perkType: unknown): ShopKind => KIND_BY_TYPE[String(perkType ?? '').trim().toUpperCase()] ?? 'other'

export interface ShopVisibility {
    visibleToAll?: boolean
    visibleToPlayers?: string[]
}

/** O mestre sempre vê; sem a opção marcada, a loja é de todos. `visibleToPlayers` guarda IDs de usuário */
export function canSeeShop(shop: ShopVisibility | null | undefined, userId: string | null | undefined, isGM: boolean): boolean {
    if (isGM || shop?.visibleToAll !== false) return true
    return Boolean(userId && shop.visibleToPlayers?.includes(userId))
}

interface BuyerSheet {
    inventory?: { money?: number | null; weapons?: unknown[] | null; armors?: unknown[] | null } | null
}

export const ROGUELITE_WEAPON_LIMIT = 2
export const ROGUELITE_ARMOR_LIMIT = 1

/** Por que o inventário não aceita este item (o dinheiro é conferido à parte); `null` se aceita */
export function purchaseRestriction(sheet: BuyerSheet | null | undefined, perkType: unknown, campaignMode?: string | null): string | null {
    if (campaignMode !== 'Roguelite') return null

    const kind = shopKind(perkType)
    if (kind === 'weapon' && (sheet?.inventory?.weapons?.length ?? 0) >= ROGUELITE_WEAPON_LIMIT) return 'Você já possui 2 armas'
    if (kind === 'armor' && (sheet?.inventory?.armors?.length ?? 0) >= ROGUELITE_ARMOR_LIMIT) return 'Você já possui uma armadura'
    return null
}

export const MAX_SHOP_PRICE = 1_000_000

export type StockEdit = { itemId: string; price: number } | { itemId: string; remove: true }

/** O pedido do mestre sobre um item do estoque, conferido; `null` se está fora do formato */
export function parseStockEdit(body: unknown): StockEdit | null {
    const source = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
    const itemId = source['itemId']
    if (typeof itemId !== 'string' || itemId.length === 0 || itemId.length > 200) return null
    if (source['remove'] === true) return { itemId, remove: true }

    const price = source['price']
    if (typeof price !== 'number' || !Number.isInteger(price) || price < 0 || price > MAX_SHOP_PRICE) return null
    return { itemId, price }
}

/** O estoque depois da mexida; `null` se o item não está mais lá */
export function applyStockEdit<T extends { id: string; price: number }>(items: readonly T[], edit: StockEdit): T[] | null {
    if (!items.some(item => item.id === edit.itemId)) return null
    if ('remove' in edit) return items.filter(item => item.id !== edit.itemId)
    return items.map(item => (item.id === edit.itemId ? { ...item, price: edit.price } : item))
}

export type ShopSort = 'default' | 'cheapest' | 'expensive' | 'name'

export interface ShopFilter {
    search: string
    kind: ShopKind | 'all'
    sort: ShopSort
    /** Só o que o dinheiro paga */
    affordableOnly: boolean
}

export const EMPTY_SHOP_FILTER: ShopFilter = { search: '', kind: 'all', sort: 'default', affordableOnly: false }

const plain = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

export function filterShopItems<T extends { name: string; perkType: string; rarity: string; price: number }>(
    items: readonly T[],
    filter: ShopFilter,
    money: number
): T[] {
    const search = plain(filter.search)
    const found = items.filter(item =>
        (filter.kind === 'all' || shopKind(item.perkType) === filter.kind) &&
        (!filter.affordableOnly || item.price <= money) &&
        (!search || plain(`${item.name} ${item.rarity} ${SHOP_KIND_LABEL[shopKind(item.perkType)]}`).includes(search))
    )
    const byName = (a: T, b: T): number => a.name.localeCompare(b.name, 'pt-BR')

    if (filter.sort === 'cheapest') return found.sort((a, b) => a.price - b.price || byName(a, b))
    if (filter.sort === 'expensive') return found.sort((a, b) => b.price - a.price || byName(a, b))
    if (filter.sort === 'name') return found.sort(byName)
    return found
}

/** O texto de um campo do catálogo, que ora é texto ou número, ora um objeto com `description`, `value` ou `name` */
export function shopText(value: unknown): string {
    if (typeof value === 'string') return value
    if (typeof value === 'number') return String(value)
    if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>
        return shopText(record['description'] ?? record['value'] ?? record['name'] ?? '')
    }
    return ''
}

export interface ShopStat {
    label: string
    value: string
}

/** Os números que decidem a compra, para ficar à vista no cartão: dano, defesa ou custo, conforme o tipo */
export function shopHighlights(perkType: string, data: Record<string, any> | null | undefined): ShopStat[] {
    const kind = shopKind(perkType)
    const entries: Array<[string, unknown]> =
        kind === 'weapon'
            ? [['Dano', data?.['effect']?.value], ['Crítico', data?.['effect']?.critValue], ['Acerto', data?.['hit']?.toUpperCase?.()], ['Alcance', data?.['range']]]
            : kind === 'armor'
                ? [['AP', data?.['ap'] ?? data?.['value']], ['Peso', data?.['weight']]]
                : kind === 'spell'
                    ? [['MP', data?.['mpCost']], ['Elemento', data?.['element']], ['Execução', data?.['execution']]]
                    : kind === 'item'
                        ? [['Tipo', data?.['kind']], ['Peso', data?.['weight']]]
                        : []

    return entries.map(([label, value]) => ({ label, value: shopText(value) })).filter(stat => stat.value !== '')
}
