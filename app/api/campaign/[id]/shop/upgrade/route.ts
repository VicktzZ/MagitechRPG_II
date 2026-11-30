import { NextResponse, type NextRequest } from 'next/server'
import { Message } from '@models'
import { MessageType } from '@enums'
import { recordCampaignStats } from '@utils/campaignStatsHelper'
import {
    assertId,
    campaignHasCharsheet,
    forbidden,
    handleRouteError,
    readJsonBody,
    requireCampaignMember,
    requireUser
} from '@utils/api'
import { badRequest } from '@utils/api/errors'
import { appendCampaignMessage } from '@utils/firestore/campaignMessages'
import { upgradeShopItem } from '@utils/firestore/shopPurchase'

/** Sobe a raridade de uma arma ou armadura da ficha: body `{ charsheetId, kind, key, fromRarity }` */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
    try {
        const { id } = await params
        const user = await requireUser()
        const { campaign, isGM } = await requireCampaignMember(id, user)

        const { charsheetId, kind, key, fromRarity } = await readJsonBody<Record<string, unknown>>(request)
        if (
            typeof charsheetId !== 'string' ||
            (kind !== 'weapon' && kind !== 'armor') ||
            typeof key !== 'string' ||
            !key ||
            typeof fromRarity !== 'string'
        ) {
            throw badRequest('Dados incompletos')
        }
        assertId(charsheetId, 'charsheetId')

        const isOwnSheet = campaign.players?.some(p => p.charsheetId === charsheetId && p.userId === user.id)
        if (!campaignHasCharsheet(campaign, charsheetId) || (!isOwnSheet && !isGM)) {
            throw forbidden('Você só pode melhorar itens do seu próprio personagem')
        }

        const result = await upgradeShopItem({
            campaignId: campaign.id,
            charsheetId,
            kind,
            itemKey: key,
            fromRarity,
            userId: user.id,
            isGM
        })

        // O upgrade já foi gravado: aviso no chat e estatísticas não podem transformá-lo em erro
        try {
            const shownCost = result.currency === 'YEN' ? `¥${result.cost * 1000}` : `¢${result.cost}`
            await appendCampaignMessage(
                campaign.id,
                new Message({
                    id: crypto.randomUUID(),
                    text: `**${result.buyerName}** melhorou **${result.itemName}** para ${result.rarity} por ${shownCost}.`,
                    type: MessageType.TEXT,
                    by: { id: 'shop-system', name: 'Loja', image: '', isBot: true },
                    timestamp: new Date().toISOString()
                })
            )
            await recordCampaignStats(campaign.id, [
                {
                    charsheetId,
                    userId: result.buyerUserId,
                    charsheetName: result.buyerName,
                    inc: { 'resources.moneySpent': result.cost }
                }
            ])
        } catch (error) {
            console.error('[shop/upgrade] Upgrade feito, mas o aviso falhou:', error)
        }

        return NextResponse.json({ success: true, ...result })
    } catch (error) {
        return handleRouteError(error, 'Erro ao melhorar o item')
    }
}
