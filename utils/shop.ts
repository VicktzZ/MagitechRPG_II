/**
 * Regras puras da loja da campanha: quem a vê, o que pode comprar, como o mestre mexe no estoque e como o jogador filtra a lista.
 * Decisões do dono (30/11/2026): só o mestre renova o estoque; limites de inventário só no Roguelite (2 armas e 1 armadura).
 */

import { getWeaponDamageBonus } from './roguelite/damageBonus'
import { spellCastDifficulty } from './spellDifficulty'
import { accessoryNames } from './accessories'
import { itemCargoWeight, sheetCargo, type CargoInventory } from './cargo'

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

export const shopKind = (perkType: unknown): ShopKind =>
    KIND_BY_TYPE[
        String(perkType ?? '')
            .trim()
            .toUpperCase()
    ] ?? 'other'

export interface ShopVisibility {
    visibleToAll?: boolean
    visibleToPlayers?: string[]
}

/** O mestre sempre vê; sem a opção marcada, a loja é de todos. `visibleToPlayers` guarda IDs de usuário */
export function canSeeShop(
    shop: ShopVisibility | null | undefined,
    userId: string | null | undefined,
    isGM: boolean
): boolean {
    if (isGM || shop?.visibleToAll !== false) return true
    return Boolean(userId && shop.visibleToPlayers?.includes(userId))
}

interface BuyerSheet {
    inventory?: { money?: number | null; weapons?: unknown[] | null; armors?: unknown[] | null } | null
}

export const ROGUELITE_WEAPON_LIMIT = 2
export const ROGUELITE_ARMOR_LIMIT = 1

/** Por que o inventário não aceita este item (o dinheiro é conferido à parte); `null` se aceita */
export function purchaseRestriction(
    sheet: BuyerSheet | null | undefined,
    perkType: unknown,
    campaignMode?: string | null
): string | null {
    if (campaignMode !== 'Roguelite') return null

    const kind = shopKind(perkType)
    if (kind === 'weapon' && (sheet?.inventory?.weapons?.length ?? 0) >= ROGUELITE_WEAPON_LIMIT)
        return 'Você já possui 2 armas'
    if (kind === 'armor' && (sheet?.inventory?.armors?.length ?? 0) >= ROGUELITE_ARMOR_LIMIT)
        return 'Você já possui uma armadura'
    return null
}

/**
 * Quantos itens cada tipo recebe, pela proporção que o mestre deu (em "partes": 2, 1, 1). Sobras do arredondamento vão para as
 * maiores frações. Sem parte nenhuma, divide por igual
 */
export function allocateByWeight(
    total: number,
    types: readonly string[],
    weights: Record<string, number> = {}
): Record<string, number> {
    const parts = types.map(type => Math.max(0, weights[type] ?? 1))
    const sum = parts.reduce((acc, part) => acc + part, 0)
    const shares = (sum > 0 ? parts : types.map(() => 1)).map(
        part => (total * part) / (sum > 0 ? sum : types.length || 1)
    )
    const counts = shares.map(Math.floor)
    const missing = total - counts.reduce((acc, count) => acc + count, 0)

    shares
        .map((share, index) => ({ index, rest: share - Math.floor(share) }))
        .sort((a, b) => b.rest - a.rest || a.index - b.index)
        .slice(0, types.length > 0 ? missing : 0)
        .forEach(({ index }) => {
            counts[index]! += 1
        })

    return Object.fromEntries(types.map((type, index) => [type, counts[index]!]))
}

export const MAX_SHOP_ITEMS = 99

/**
 * Quantidade escolhida à mão para cada tipo (sem número, 1). As quantidades vão como partes e o total é a soma delas, então
 * `allocateByWeight` devolve exatamente o que o mestre digitou
 */
export function manualStock(
    types: readonly string[],
    counts: Record<string, number> = {}
): { itemCount: number; typeWeights: Record<string, number> } {
    const typeWeights = Object.fromEntries(types.map(type => [type, counts[type] ?? 1]))
    return { itemCount: Object.values(typeWeights).reduce((sum, count) => sum + count, 0), typeWeights }
}

/**
 * Sorteia o estoque respeitando a proporção **à risca**: a quantidade de cada tipo é um teto. Tipo sem itens suficientes no
 * catálogo deixa a loja menor, e não é completado com os outros (antes as vagas iam para os outros tipos e o mestre via mais
 * armas do que pediu). Tipo com parte 0 não entra. `pick` é o sorteio de `count` itens de uma lista
 */
export function pickByProportion<T>(
    pool: readonly T[],
    total: number,
    types: readonly string[],
    weights: Record<string, number>,
    typeOf: (entry: T) => string,
    pick: (entries: T[], count: number) => T[]
): T[] {
    const counts = allocateByWeight(total, types, weights)
    return types.flatMap(type =>
        pick(
            pool.filter(entry => typeOf(entry) === type),
            counts[type]!
        )
    )
}

/** Os tipos que não tinham itens suficientes para a parte deles: quantos entraram e quantos eram pedidos */
export function proportionShortages<T>(
    chosen: readonly T[],
    total: number,
    types: readonly string[],
    weights: Record<string, number>,
    typeOf: (entry: T) => string
): Array<{ type: string; got: number; wanted: number }> {
    const counts = allocateByWeight(total, types, weights)
    return types
        .map(type => ({ type, got: chosen.filter(entry => typeOf(entry) === type).length, wanted: counts[type]! }))
        .filter(each => each.got < each.wanted)
}

/** Magia e habilidade não se compram duas vezes; `null` se a ficha ainda não tem */
export function alreadyOwned(
    sheet: { spells?: unknown; skills?: unknown } | null | undefined,
    perkType: unknown,
    data: { id?: unknown; name?: unknown } | null | undefined
): string | null {
    const kind = shopKind(perkType)
    if (kind !== 'spell' && kind !== 'skill') return null

    const listOf = (value: unknown): unknown[] =>
        Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value) : []
    // magias ficam como ids ou objetos; habilidades, em listas por origem
    const owned = kind === 'spell' ? listOf(sheet?.spells) : listOf(sheet?.skills).flatMap(listOf)
    const keys = [data?.id, data?.name].filter(Boolean)
    const has = owned.some(entry => {
        const record = entry as { id?: unknown; name?: unknown } | string | null
        if (typeof record === 'string') return keys.includes(record)
        return Boolean(record) && (keys.includes(record!.id) || keys.includes(record!.name))
    })

    if (!has) return null
    return kind === 'spell' ? 'Essa magia já está na ficha' : 'Essa habilidade já está na ficha'
}

/**
 * Habilidade comprada na loja entra em "Bônus" na ficha, seja qual for o tipo dela no catálogo (antes ia para a lista do tipo:
 * Classe, Linhagem, Raça...). O tipo de origem fica guardado em `origin`
 */
export function asPurchasedData<T extends Record<string, any>>(perkType: unknown, data: T): T {
    if (shopKind(perkType) !== 'skill') return data
    return { ...data, type: 'Bônus', origin: data['origin'] || data['type'] || 'Loja' }
}

export const MAX_SHOP_PRICE = 1_000_000

/**
 * O preço do estoque (e o custo do upgrade) na unidade em que a ficha guarda o dinheiro. Com a moeda Iene o estoque é em
 * milhares (253 = ¥253000), e a ficha guarda o iene cheio. Tudo que mostra, compara ou desconta passa por aqui
 */
export const toSheetMoney = (price: number, currency: unknown): number => price * (currency === 'YEN' ? 1000 : 1)

export const MAX_SHOP_QUANTITY = 999

export type StockEdit =
    | { itemId: string; price: number }
    | { itemId: string; quantity: number }
    | { itemId: string; remove: true }

/** O pedido do mestre sobre um item do estoque, conferido; `null` se está fora do formato */
export function parseStockEdit(body: unknown): StockEdit | null {
    const source = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
    const itemId = source['itemId']
    if (typeof itemId !== 'string' || itemId.length === 0 || itemId.length > 200) return null
    if (source['remove'] === true) return { itemId, remove: true }

    const quantity = source['quantity']
    if (quantity !== undefined) {
        // um pedido muda uma coisa só: com preço junto, um dos dois seria ignorado em silêncio
        if (source['price'] !== undefined) return null
        if (typeof quantity !== 'number' || !Number.isInteger(quantity)) return null
        return quantity >= 1 && quantity <= MAX_SHOP_QUANTITY ? { itemId, quantity } : null
    }

    const price = source['price']
    if (typeof price !== 'number' || !Number.isInteger(price) || price < 0 || price > MAX_SHOP_PRICE) return null
    return { itemId, price }
}

export const MIN_PRICE_MULTIPLIER = 0.1
export const MAX_PRICE_MULTIPLIER = 100

/** O novo multiplicador pedido para o estoque que já está na loja; `null` se o pedido não é esse ou está fora da faixa */
export function parseReprice(body: unknown): number | null {
    const value = (body && typeof body === 'object' ? (body as Record<string, unknown>)['priceMultiplier'] : null)
    return typeof value === 'number' && value >= MIN_PRICE_MULTIPLIER && value <= MAX_PRICE_MULTIPLIER ? value : null
}

/**
 * O estoque com outro multiplicador, sem gerar itens novos. A conta parte do preço sem multiplicador (`basePrice`, guardado na
 * primeira troca), então trocar várias vezes não acumula arredondamento e voltar ao valor de antes devolve o preço de antes.
 * Preço mudado à mão pelo mestre vale como está e passa a ser a base da próxima troca
 */
export function repriceStock<T extends { price: number; basePrice?: number }>(
    items: readonly T[],
    from: number,
    to: number
): Array<T & { basePrice: number }> {
    return items.map(item => {
        const basePrice = item.basePrice ?? item.price / (from > 0 ? from : 1)
        return { ...item, basePrice, price: Math.min(MAX_SHOP_PRICE, Math.round(basePrice * to)) }
    })
}

/** Só o cartão que mostra "Quantidade" a edita: item do inventário que já tem uma */
export function hasStockQuantity(item: { perkType?: unknown; data?: Record<string, any> | null }): boolean {
    return shopKind(item.perkType) === 'item' && shopText(item.data?.['quantity']) !== ''
}

/** O estoque depois da mexida; `null` se o item não está mais lá */
export function applyStockEdit<T extends { id: string; price: number; data?: Record<string, any> }>(
    items: readonly T[],
    edit: StockEdit
): T[] | null {
    if (!items.some(item => item.id === edit.itemId)) return null
    if ('remove' in edit) return items.filter(item => item.id !== edit.itemId)
    return items.map(item => {
        if (item.id !== edit.itemId) return item
        // A quantidade não mexe no preço, que é do cartão inteiro
        if ('quantity' in edit) return { ...item, data: { ...item.data, quantity: edit.quantity } }
        // O preço escrito à mão é o novo ponto de partida do multiplicador (o Firestore não aceita `undefined`: a chave sai)
        const next: T & { basePrice?: number } = { ...item, price: edit.price }
        delete next.basePrice
        return next
    })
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
    const found = items.filter(
        item =>
            (filter.kind === 'all' || shopKind(item.perkType) === filter.kind) &&
            (!filter.affordableOnly || item.price <= money) &&
            (!search ||
                plain(`${item.name} ${item.rarity} ${SHOP_KIND_LABEL[shopKind(item.perkType)]}`).includes(search))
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

const joined = (...parts: unknown[]): string => parts.map(shopText).filter(Boolean).join(' ')

const weightText = (weight: unknown, unit: string): string => (typeof weight === 'number' ? joined(weight, unit) : '')

/** "1d8 + 2 · d20 ≥ 19": o dano crítico e a margem da arma */
function criticalText(effect: Record<string, any> | undefined): string {
    const margin = Number.parseInt(String(effect?.['critChance'] ?? ''), 10)
    return [shopText(effect?.['critValue']), margin >= 2 && margin <= 20 ? `d20 ≥ ${margin}` : '']
        .filter(Boolean)
        .join(' · ')
}

/** A DT de conjuração de cada estágio da magia ("15/17/20") */
function spellDifficulties(level: unknown): string {
    return [1, 2, 3]
        .map(stage => spellCastDifficulty(level, stage))
        .filter(dt => dt !== null)
        .join('/')
}

/**
 * Quanto a arma ou a armadura ganhou por sair naquela raridade. Conta o que está **mesmo** no item: o sorteio da loja guarda o
 * valor de antes (`originalValue`) quando soma o bônus; item que já é daquela raridade no catálogo não recebe nada. Na armadura
 * vale o AP que a compra entrega (`ap`, ou `value`). Comum e outros tipos de item não têm essa linha
 */
export function rarityBonusText(perkType: string, data: Record<string, any> | null | undefined): string {
    const kind = shopKind(perkType)
    if (kind !== 'weapon' && kind !== 'armor') return ''
    const rarity = String(data?.['rogueliteRarity'] || data?.['rarity'] || 'Comum')
    if (rarity === 'Comum') return ''

    if (kind === 'weapon') {
        const effect = data?.['effect']
        const bonus = effect?.originalValue ? getWeaponDamageBonus(rarity) : 0
        if (bonus <= 0) return 'Nenhum somado'
        return [`+${bonus} no dano`, effect?.originalCritValue ? `+${bonus * 2} no crítico` : '']
            .filter(Boolean)
            .join(' · ')
    }

    const original = data?.['originalValue']
    // o AP dos acessórios não é bônus de raridade
    const fromAccessories = Number(data?.['accessoryBonus']?.ap) || 0
    const gained =
        typeof original === 'number' ? Number(data?.['ap'] ?? data?.['value'] ?? 0) - original - fromAccessories : 0
    return gained > 0 ? `+${gained} de AP` : 'Nenhum somado'
}

const accessoriesText = (data: Record<string, any> | null | undefined): string =>
    accessoryNames(data?.['accessories']).join(', ')

/** Tudo que decide a compra, para ficar à vista no cartão: teste, dano, defesa, custo e peso, conforme o tipo. Campo vazio some */
export function shopHighlights(
    perkType: string,
    data: Record<string, any> | null | undefined,
    weightUnit: string = 'kg'
): ShopStat[] {
    const entriesByKind: Partial<Record<ShopKind, () => Array<[string, unknown]>>> = {
        weapon: () => [
            ['Teste de acerto', joined(data?.['hit']?.toUpperCase?.(), data?.['bonus'])],
            ['Dano', joined(data?.['effect']?.value, data?.['effect']?.effectType)],
            ['Crítico', criticalText(data?.['effect'])],
            ['Bônus da raridade', rarityBonusText(perkType, data)],
            ['Alcance', data?.['range']],
            ['Categoria', data?.['categ']],
            ['Munição', data?.['ammo']],
            ['Acessórios', accessoriesText(data)],
            ['Peso', weightText(data?.['weight'], weightUnit)]
        ],
        armor: () => [
            ['AP', data?.['ap'] ?? data?.['value']],
            ['Bônus da raridade', rarityBonusText(perkType, data)],
            ['Acessórios', accessoriesText(data)],
            ['Categoria', data?.['categ']],
            ['Deslocamento', data?.['displacementPenalty'] ? `−${data['displacementPenalty']} m` : ''],
            ['Peso', weightText(data?.['weight'], weightUnit)]
        ],
        item: () => [
            ['Tipo', data?.['kind']],
            ['Quantidade', data?.['quantity']],
            ['Peso', weightText(data?.['weight'], weightUnit)]
        ],
        spell: () => [
            ['Nível', data?.['level']],
            ['MP', data?.['mpCost']],
            ['DT por estágio', spellDifficulties(data?.['level'])],
            ['Elemento', data?.['element']],
            ['Execução', data?.['execution']],
            ['Alcance', data?.['range']],
            ['Tipo', data?.['type']]
        ],
        skill: () => [
            ['Tipo', data?.['type']],
            ['Origem', data?.['origin']]
        ]
    }

    return (entriesByKind[shopKind(perkType)]?.() ?? [])
        .map(([label, value]) => ({ label, value: shopText(value) }))
        .filter(stat => stat.value !== '')
}

export interface CarriedAfter {
    before: number
    after: number
    max: number
    /** Passa da capacidade depois da compra (capacidade 0 é ficha sem limite) */
    over: boolean
}

/** Como a carga de quem compra fica com este item; `null` se ele não pesa. O item de Capacidade soma ao máximo em vez de pesar */
export function carriedAfterPurchase(
    sheet:
        | { capacity?: { cargo?: number | null; max?: number | null } | null; inventory?: CargoInventory | null }
        | null
        | undefined,
    perkType: string,
    data: Record<string, any> | null | undefined
): CarriedAfter | null {
    const kind = shopKind(perkType)
    if (kind !== 'weapon' && kind !== 'armor' && kind !== 'item') return null

    const weight = Number(data?.['weight']) || 0
    if (weight === 0) return null

    const before = sheetCargo(sheet)
    const baseMax = Number(sheet?.capacity?.max) || 0
    const addsCapacity = data?.['kind'] === 'Capacidade'
    const round = (value: number): number => Math.round(value * 100) / 100
    const after = addsCapacity ? before : round(before + itemCargoWeight(data))
    const max = addsCapacity ? round(baseMax + Math.abs(weight)) : baseMax

    return { before, after, max, over: max > 0 && after > max }
}
