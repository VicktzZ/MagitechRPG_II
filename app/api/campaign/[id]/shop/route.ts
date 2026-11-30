import { NextResponse, type NextRequest } from 'next/server'
// Admin SDK no servidor: o SDK do navegador aqui não tem usuário autenticado e
// seria recusado pelas regras do Firestore
import { adminGetDoc, adminUpdateDoc } from '@utils/firestore/adminDocs'
import type { Campaign } from '@models/entities'
import { canSeeShop } from '@utils/shop'
import {
    assertIdList,
    badRequest,
    handleRouteError,
    readJsonBody,
    requireCampaignGM,
    requireCampaignMember,
    requireUser
} from '@utils/api'

/** Lista opcional de textos curtos (raridades, tipos, categorias) */
function assertShortStringList(value: unknown, field: string): void {
    if (value === undefined) return
    if (!Array.isArray(value) || value.length > 50 || value.some(v => typeof v !== 'string' || v.length > 60)) {
        throw badRequest(`"${field}" inválido`)
    }
}

/** A proporção entre os tipos, em partes inteiras de 0 a 100 */
function assertTypeWeights(value: unknown): void {
    if (value === undefined) return
    const entries = value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : null
    if (
        !entries ||
        entries.length > 20 ||
        entries.some(
            ([key, part]) =>
                key.length > 60 || !Number.isInteger(part) || (part as number) < 0 || (part as number) > 100
        )
    ) {
        throw badRequest('"typeWeights" inválido')
    }
}

interface ShopConfig {
    /** O item comprado sai do estoque (padrão) ou continua à venda para todos */
    depletes?: boolean
    typeWeights?: Record<string, number>
    /** `typeWeights` são quantidades escolhidas à mão (a soma é o `itemCount`) */
    manualCounts?: boolean
    /** Chance (0 a 100) de uma arma ou armadura vir com acessórios; 0 desliga */
    accessoryChance?: number
    /** Multiplica o preço dos acessórios */
    accessoryMultiplier?: number
    itemCount: number
    rarities: string[]
    types: string[]
    itemKinds: string[]
    priceMultiplier: number
    currency?: 'SCRAP' | 'YEN'
    visibleToAll?: boolean
    visibleToPlayers?: string[]
}

interface ShopBody {
    isOpen: boolean
    config?: ShopConfig
}

/**
 * Endpoint para gerenciar a loja da campanha
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
    try {
        const { id } = await params
        const user = await requireUser()
        // Abrir/fechar/configurar a loja é ação do mestre
        const { campaign: authorizedCampaign } = await requireCampaignGM(id, user)
        const campaignId = authorizedCampaign.id

        const body: ShopBody = await readJsonBody(request)
        const { isOpen, config } = body

        if (config) {
            if (
                config.itemCount !== undefined &&
                (!Number.isInteger(config.itemCount) || config.itemCount < 1 || config.itemCount > 99)
            ) {
                throw badRequest('"itemCount" deve ser um inteiro entre 1 e 99')
            }
            if (
                config.priceMultiplier !== undefined &&
                (typeof config.priceMultiplier !== 'number' ||
                    !(config.priceMultiplier > 0) ||
                    config.priceMultiplier > 100)
            ) {
                throw badRequest('"priceMultiplier" deve ser um número entre 0 e 100')
            }
            if (config.currency !== undefined && config.currency !== 'SCRAP' && config.currency !== 'YEN') {
                throw badRequest('"currency" inválida')
            }
            assertShortStringList(config.rarities, 'rarities')
            assertShortStringList(config.types, 'types')
            assertShortStringList(config.itemKinds, 'itemKinds')
            assertTypeWeights(config.typeWeights)
            if (config.depletes !== undefined && typeof config.depletes !== 'boolean')
                throw badRequest('"depletes" inválido')
            if (config.manualCounts !== undefined && typeof config.manualCounts !== 'boolean')
                throw badRequest('"manualCounts" inválido')
            const { accessoryChance: chance, accessoryMultiplier: factor } = config
            if (chance !== undefined && (!Number.isInteger(chance) || chance < 0 || chance > 100))
                throw badRequest('"accessoryChance" deve ser um inteiro entre 0 e 100')
            if (factor !== undefined && (typeof factor !== 'number' || !(factor > 0) || factor > 100))
                throw badRequest('"accessoryMultiplier" deve ser um número entre 0 e 100')
            if (config.visibleToPlayers?.length) assertIdList(config.visibleToPlayers, 'visibleToPlayers')
        }

        // Atualiza a configuração da loja
        const shopData =
            isOpen && config
                ? {
                      isOpen: true,
                      itemCount: config.itemCount || 5,
                      rarities: config.rarities || [],
                      types: config.types || [],
                      itemKinds: config.itemKinds || [],
                      priceMultiplier: config.priceMultiplier || 1.0,
                      currency: config.currency || 'SCRAP',
                      visibleToAll: config.visibleToAll ?? true,
                      visibleToPlayers: config.visibleToPlayers || [],
                      depletes: config.depletes !== false,
                      typeWeights: config.typeWeights || {},
                      manualCounts: config.manualCounts === true,
                      accessoryChance: config.accessoryChance || 0,
                      accessoryMultiplier: config.accessoryMultiplier || 1,
                      lastUpdated: new Date().toISOString(),
                      items: [] // Será preenchido quando jogadores acessarem
                  }
                : {
                      isOpen: false,
                      lastUpdated: new Date().toISOString()
                  }

        await adminUpdateDoc('campaigns', campaignId, {
            shop: shopData
        })

        return NextResponse.json({
            success: true,
            message: isOpen ? 'Loja aberta com sucesso!' : 'Loja fechada.',
            shop: shopData
        })
    } catch (error) {
        return handleRouteError(error, 'Erro ao gerenciar loja')
    }
}

/**
 * Endpoint para obter itens da loja para jogadores
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
    try {
        const { id } = await params
        const user = await requireUser()
        const { campaign: authorizedCampaign, isGM } = await requireCampaignMember(id, user)

        const campaign = await adminGetDoc<Campaign>('campaigns', authorizedCampaign.id)
        if (!campaign) {
            return NextResponse.json({ error: 'Campanha não encontrada' }, { status: 404 })
        }

        if (!campaign.shop?.isOpen || !canSeeShop(campaign.shop, user.id, isGM)) {
            return NextResponse.json({
                success: false,
                message: 'A loja está fechada',
                isOpen: false
            })
        }

        // Se a loja está aberta, retorna a configuração
        return NextResponse.json({
            success: true,
            isOpen: true,
            shop: campaign.shop
        })
    } catch (error) {
        return handleRouteError(error, 'Erro ao obter loja')
    }
}
