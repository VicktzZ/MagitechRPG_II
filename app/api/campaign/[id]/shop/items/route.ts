import { NextResponse, type NextRequest } from 'next/server'
// Admin SDK no servidor: o SDK do navegador aqui não tem usuário autenticado e
// seria recusado pelas regras do Firestore
import { adminGetDoc, adminUpdateDoc } from '@utils/firestore/adminDocs'
import type { Campaign, Charsheet } from '@models/entities'
import { processCollectionsFlat, type ProcessorFilters } from '@app/api/roguelite/perks/processors'
import { selectRandomItems, generateRandomSeed } from '@utils/roguelite'
import { handleRouteError, readJsonBody, requireCampaignGM, requireCampaignMember, requireUser } from '@utils/api'
import { badRequest, notFound } from '@utils/api/errors'
import { adminUpdateDocInTransaction } from '@utils/firestore/adminDocs'
import { accessorize } from '@utils/accessories/shopStock'
import { applyStockEdit, canSeeShop, hasStockQuantity, MAX_SHOP_QUANTITY, parseStockEdit, pickByProportion, proportionShortages, parseReprice, repriceStock } from '@utils/shop'

/** O mestre mexe no estoque sem fechar a loja: `{ itemId, price }`, `{ itemId, quantity }` ou `{ itemId, remove: true }` */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
    try {
        const { id } = await params
        const user = await requireUser()
        const { campaign } = await requireCampaignGM(id, user)
        const body = await readJsonBody(request)

        // `{ priceMultiplier }`: refaz o preço de todo o estoque que já está na loja
        const multiplier = parseReprice(body)
        if (multiplier !== null) {
            const repriced = await adminUpdateDocInTransaction<any[], Campaign>('campaigns', campaign.id, data => {
                if (!data?.shop?.isOpen) throw badRequest('A loja está fechada')
                const next = repriceStock<any>(data.shop.items ?? [], data.shop.priceMultiplier || 1, multiplier)
                return { fields: { 'shop.items': next, 'shop.priceMultiplier': multiplier }, result: next }
            })
            return NextResponse.json({ success: true, items: repriced })
        }

        const edit = parseStockEdit(body)
        if (!edit)
            throw badRequest(
                `Alteração inválida: informe o item e um preço inteiro ou uma quantidade de 1 a ${MAX_SHOP_QUANTITY}, ou peça para removê-lo`
            )

        const items = await adminUpdateDocInTransaction<any[], Campaign>('campaigns', campaign.id, data => {
            if (!data?.shop?.isOpen) throw badRequest('A loja está fechada')
            const next = applyStockEdit<any>(data.shop.items ?? [], edit)
            if (!next) throw notFound('Esse item não está mais na loja')
            if ('quantity' in edit && !hasStockQuantity(next.find(item => item.id === edit.itemId)))
                throw badRequest('Esse item não tem quantidade')
            return { fields: { 'shop.items': next }, result: next }
        })

        return NextResponse.json({ success: true, items })
    } catch (error) {
        return handleRouteError(error, 'Erro ao alterar o estoque')
    }
}

// Cache de perks para evitar leituras excessivas no Firestore (1 hora)
const PERKS_CACHE_TTL = 60 * 60 * 1000 // 1 hora em ms
interface PerksCache {
    data: any[]
    timestamp: number
    key: string
}
let perksCache: PerksCache | null = null

function normalizeTypeValue(value: unknown): string {
    return String(value ?? '')
        .trim()
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
}

function toCanonicalPerkType(value: unknown): string {
    const normalized = normalizeTypeValue(value)

    switch (normalized) {
        case 'WEAPON':
        case 'ARMA':
            return 'WEAPON'
        case 'ARMOR':
        case 'ARMADURA':
            return 'ARMOR'
        case 'ITEM':
            return 'ITEM'
        case 'SPELL':
        case 'MAGIA':
            return 'SPELL'
        case 'SKILL':
        case 'HABILIDADE':
            return 'SKILL'
        case 'BONUS':
        case 'BONIFICACAO':
            return 'BONUS'
        case 'UPGRADE':
        case 'APRIMORAMENTO':
            return 'UPGRADE'
        case 'ACCESSORY':
        case 'ACESSORIO':
            return 'ACCESSORY'
        case 'EXPERTISE':
        case 'PERICIA':
            return 'EXPERTISE'
        case 'STATS':
            return 'STATS'
        default:
            return normalized
    }
}

function isOriginalMagicalWeapon(perk: any): boolean {
    const perkType = toCanonicalPerkType(perk?.perkType)
    if (perkType !== 'WEAPON') return false

    // Campo preenchido pelo weaponsProcessor; fallback para bases antigas
    return perk?.originalRarity === 'Mágico' || perk?.rarity === 'Mágico'
}

function getCacheKey(collections: string[], filters: ProcessorFilters): string {
    return JSON.stringify({ collections: collections.sort(), filters })
}

function getPerksFromCache(key: string): any[] | null {
    if (!perksCache) return null
    if (perksCache.key !== key) return null
    if (Date.now() - perksCache.timestamp > PERKS_CACHE_TTL) {
        perksCache = null
        return null
    }
    console.log('[shop/items] Usando perks do cache')
    return perksCache.data
}

function setPerksCache(key: string, data: any[]): void {
    perksCache = {
        data,
        timestamp: Date.now(),
        key
    }
    console.log('[shop/items] Perks salvos no cache')
}

// Preços base por raridade (para Armas, Itens e Armaduras)
const RARITY_PRICES: Record<string, number> = {
    Comum: 10,
    Incomum: 25,
    Raro: 50,
    Épico: 100,
    Lendário: 150,
    Único: 250,
    Mágico: 50,
    Amaldiçoado: 25,
    Especial: 100
}

// Preços de magias por nível
const SPELL_LEVEL_PRICES: Record<number, number> = {
    1: 25,
    2: 50,
    3: 75,
    4: 100
}

// Preços de acessórios por tipo
const ACCESSORY_PRICES: Record<string, number> = {
    Científico: 100,
    Mágico: 150
}

interface PriceParams {
    perkType: string
    rarity: string
    spellLevel?: number | null
    accessoryType?: string | null
    playerLevel: number
    priceMultiplier: number
}

/**
 * Calcula o preço de um item na loja
 * Fórmula: (preçoBase + (nível * 5)) * multiplicador
 */
function calculatePrice(params: PriceParams): number {
    const { perkType, rarity, spellLevel, accessoryType, playerLevel, priceMultiplier } = params

    let basePrice = 10 // Preço padrão

    // Normaliza o tipo (suporta PT e EN)
    const normalizedType = perkType.toUpperCase()

    // Determina preço base pelo tipo
    if (normalizedType === 'SPELL' || normalizedType === 'MAGIA') {
        // Magias: preço por nível
        basePrice = SPELL_LEVEL_PRICES[spellLevel || 1] || 25
    } else if (normalizedType === 'UPGRADE' || accessoryType) {
        // Acessórios
        if (accessoryType === 'Mágico' || accessoryType === 'Magico') {
            basePrice = ACCESSORY_PRICES['Mágico']
        } else {
            basePrice = ACCESSORY_PRICES['Científico']
        }
    } else {
        // Armas, itens, armaduras, habilidades: preço por raridade
        basePrice = RARITY_PRICES[rarity] || 10
    }

    // Aplica progressão: preço base + (nível * 5)
    const levelBonus = Math.max(1, playerLevel) * 5
    const finalPrice = basePrice + levelBonus

    // Aplica multiplicador do GM
    return Math.round(finalPrice * priceMultiplier)
}

/**
 * Endpoint para obter/gerar itens da loja
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
    try {
        const { id } = await params
        const user = await requireUser()
        const { campaign: authorizedCampaign, isGM } = await requireCampaignMember(id, user)
        const campaignId = authorizedCampaign.id

        const campaign = await adminGetDoc<Campaign>('campaigns', campaignId)
        if (!campaign) {
            return NextResponse.json({ error: 'Campanha não encontrada' }, { status: 404 })
        }

        if (!campaign.shop?.isOpen) {
            return NextResponse.json({
                success: false,
                message: 'A loja está fechada',
                items: []
            })
        }

        if (!canSeeShop(campaign.shop, user.id, isGM)) {
            return NextResponse.json({ success: false, message: 'A loja não está disponível para você', items: [] })
        }

        // Só o mestre renova o estoque (regra do dono): na primeira geração depois de abrir a loja, ou quando pede com
        // `refresh=true`. Sem validade por tempo, e estoque esgotado continua esgotado
        const shopItems = campaign.shop?.items || []
        const { searchParams } = new URL(request.url)
        const generate = isGM && (searchParams.get('refresh') === 'true' || !campaign.shop.itemsGeneratedAt)

        if (!generate) {
            return NextResponse.json({ success: true, items: shopItems, cached: true })
        }

        console.log('[shop/items] Gerando novos itens...')

        // Gera novos itens
        const config = campaign.shop
        const itemCount = config.itemCount || 5
        const priceMultiplier = config.priceMultiplier || 1.0

        // Calcula os níveis dos jogadores da campanha
        const campaignPlayers = campaign.players || []
        let averageLevel = 1
        let minLevel = 1
        let maxLevel = 1
        const playerLevels: number[] = []

        if (campaignPlayers.length > 0) {
            const charsheetIds = campaignPlayers.map((p: any) => p.charsheetId).filter(Boolean)

            for (const csId of charsheetIds) {
                try {
                    const cs = await adminGetDoc<Charsheet>('charsheets', csId)
                    if (cs?.level !== undefined) {
                        playerLevels.push(cs.level)
                    }
                } catch (e) {
                    // Ignora erros
                }
            }

            if (playerLevels.length > 0) {
                minLevel = Math.min(...playerLevels)
                maxLevel = Math.max(...playerLevels)
                averageLevel = Math.ceil(playerLevels.reduce((a, b) => a + b, 0) / playerLevels.length)
            }
        }

        // Determina níveis de magia permitidos baseado no nível mínimo dos jogadores
        // Nível 0-4: apenas magias nível 1
        // Nível 5-9: magias nível 1 e 2
        // Nível 10-14: magias nível 1, 2 e 3
        // Nível 15-20: magias nível 2, 3 e 4
        let allowedSpellLevels: number[] = [1]
        if (minLevel >= 15) {
            allowedSpellLevels = [2, 3, 4]
        } else if (minLevel >= 10) {
            allowedSpellLevels = [1, 2, 3]
        } else if (minLevel >= 5) {
            allowedSpellLevels = [1, 2]
        }

        console.log('[shop/items] Níveis dos jogadores:', { minLevel, maxLevel, averageLevel, allowedSpellLevels })

        // Busca perks usando a lógica direta
        // Determina quais collections buscar baseado nos tipos configurados
        const typeToCollection: Record<string, string[]> = {
            WEAPON: ['weapons'],
            ARMOR: ['armors'],
            ITEM: ['items'],
            SPELL: ['spells'],
            SKILL: ['skills'],
            UPGRADE: ['perks'],
            BONUS: ['perks'],
            STATS: ['perks'],
            ACCESSORY: ['perks'],
            EXPERTISE: ['perks']
        }

        let collections: string[] = ['items', 'weapons', 'armors', 'spells', 'skills', 'perks']

        // Se tipos específicos foram configurados, usa apenas essas collections
        const configuredTypes = config.types && Array.isArray(config.types) ? config.types : []
        const canonicalConfiguredTypes = configuredTypes.map(toCanonicalPerkType).filter(Boolean)
        if (canonicalConfiguredTypes.length > 0) {
            collections = canonicalConfiguredTypes.flatMap((t: string) => typeToCollection[t] || [])
            collections = [...new Set(collections)] // Remove duplicatas
        }

        // Configura os filtros
        const filters: ProcessorFilters = {
            rarities: config.rarities && config.rarities.length > 0 ? config.rarities : null,
            itemKinds: config.itemKinds && config.itemKinds.length > 0 ? config.itemKinds : null,
            userLevel: averageLevel
        }

        console.log('[shop/items] Buscando perks com filtros:', { collections, filters })

        let perks: any[] = []
        let warning: string | undefined
        try {
            // Tenta usar cache primeiro
            const cacheKey = getCacheKey(collections, filters)
            let allPerks = getPerksFromCache(cacheKey)

            if (!allPerks) {
                // Cache miss - busca do Firestore
                console.log('[shop/items] Cache miss - buscando do Firestore...')
                allPerks = await processCollectionsFlat(collections, filters)
                setPerksCache(cacheKey, allPerks)
            }

            console.log('[shop/items] Perks encontrados:', allPerks.length)

            // Filtra magias pelos níveis permitidos baseado no nível mínimo dos jogadores
            let filteredPerks = allPerks.filter((perk: any) => {
                const perkType = toCanonicalPerkType(perk.perkType)

                // Se for magia, verifica se o nível é permitido
                if (perkType === 'SPELL') {
                    const spellLevel = perk.level || 1
                    return allowedSpellLevels.includes(spellLevel)
                }

                // Outros tipos passam
                return true
            })

            // Se o GM configurou tipos, filtra de forma robusta (funciona para PT/EN)
            if (canonicalConfiguredTypes.length > 0) {
                filteredPerks = filteredPerks.filter((perk: any) => {
                    const perkType = toCanonicalPerkType(perk.perkType)
                    return canonicalConfiguredTypes.includes(perkType)
                })
            }

            // Armas originalmente mágicas só aparecem se a raridade "Mágico" estiver selecionada
            const configuredRarities = config.rarities && config.rarities.length > 0 ? config.rarities : null
            const allowsMagicalOriginalWeapons = !configuredRarities || configuredRarities.includes('Mágico')
            if (!allowsMagicalOriginalWeapons) {
                filteredPerks = filteredPerks.filter((perk: any) => !isOriginalMagicalWeapon(perk))
            }

            console.log('[shop/items] Perks após filtro de nível de magia:', filteredPerks.length)

            // Seleciona itens aleatórios
            const seed = generateRandomSeed()
            const total = Math.min(itemCount, filteredPerks.length)
            if (canonicalConfiguredTypes.length > 1) {
                // Com dois ou mais tipos vale a proporção que o mestre deu a cada um
                const weights = Object.fromEntries(
                    Object.entries(config.typeWeights ?? {}).map(([type, part]) => [
                        toCanonicalPerkType(type),
                        Number(part)
                    ])
                )
                const types = [...new Set(canonicalConfiguredTypes)] as string[]
                const typeOf = (perk: any): string => toCanonicalPerkType(perk.perkType)
                // A conta é sobre os itens pedidos (a mesma da prévia do mestre), não sobre o que o catálogo tem
                perks = pickByProportion<any>(filteredPerks, itemCount, types, weights, typeOf, (pool, count) =>
                    count > 0 ? selectRandomItems(pool, Math.min(count, pool.length), seed) : []
                )
                const shortages = proportionShortages(perks, itemCount, types, weights, typeOf)
                if (shortages.length > 0) {
                    const parts = shortages.map(each => {
                        const label = configuredTypes.find(type => toCanonicalPerkType(type) === each.type) ?? each.type
                        return `${label} ${each.got} de ${each.wanted}`
                    })
                    warning = `A loja ficou com menos itens: com esses filtros o catálogo não tem o bastante (${parts.join(
                        ', '
                    )}).`
                }
            } else {
                perks = selectRandomItems(filteredPerks, total, seed)
            }
        } catch (error) {
            console.error('[shop/items] Erro ao buscar perks:', error)
        }

        // Se não conseguiu buscar perks, retorna erro
        if (perks.length === 0) {
            return NextResponse.json({
                success: false,
                items: [],
                message: 'Nenhum item disponível com os filtros selecionados'
            })
        }

        // Formata itens para a loja com preços
        console.log(
            '[shop/items] Formatando perks:',
            perks.slice(0, 2).map(p => ({
                name: p.name,
                rogueliteRarity: p.rogueliteRarity,
                perkType: p.perkType
            }))
        )

        const formattedItems = perks.slice(0, itemCount).map((perk: any, index: number) => {
            // O perk já vem com todas as propriedades do item/arma/armadura/magia
            const name = perk.name || 'Item sem nome'
            const description = perk.description || perk.effect || perk.stages?.[0] || ''
            const rarity = perk.rogueliteRarity || perk.rarity || 'Comum'
            const perkType = perk.perkType || 'ITEM'
            const canonicalPerkType = toCanonicalPerkType(perkType)
            const spellLevel = perk.level || 1
            const accessoryType = perk.accessoryType || null
            const priceRarity = isOriginalMagicalWeapon(perk) ? 'Lendário' : rarity

            console.log(`[shop/items] Item ${index}: ${name} (${rarity}, ${perkType})`)

            // Armas e armaduras podem sair já com acessórios, que somam ao preço
            const target = canonicalPerkType === 'WEAPON' ? 'weapon' : canonicalPerkType === 'ARMOR' ? 'armor' : null
            const equipped = target
                ? accessorize(target, perk, {
                      chance: Number(config.accessoryChance) || 0,
                      multiplier: (config.accessoryMultiplier || 1) * priceMultiplier
                  })
                : { data: perk, extraPrice: 0 }

            const item: Record<string, any> = {
                id: `shop-${campaignId}-${Date.now()}-${index}`,
                name,
                description,
                perkType,
                rarity,
                price: calculatePrice({
                    perkType: canonicalPerkType,
                    rarity: priceRarity,
                    spellLevel: canonicalPerkType === 'SPELL' ? spellLevel : null,
                    accessoryType,
                    playerLevel: averageLevel,
                    priceMultiplier
                })
            }
            item.price += equipped.extraPrice

            if (canonicalPerkType === 'SPELL') {
                item.spellLevel = spellLevel
            }

            item.data = JSON.parse(JSON.stringify(equipped.data))

            return item
        })

        // Salva itens na campanha
        await adminUpdateDoc('campaigns', campaignId, {
            'shop.items': formattedItems,
            'shop.itemsGeneratedAt': new Date().toISOString()
        })

        return NextResponse.json({
            success: true,
            items: formattedItems,
            warning
        })
    } catch (error) {
        return handleRouteError(error, 'Erro ao obter itens da loja')
    }
}
