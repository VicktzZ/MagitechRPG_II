import { NextResponse, type NextRequest } from 'next/server'
import { Message } from '@models'
import { MessageType } from '@enums'
import { recordCampaignStats } from '@utils/campaignStatsHelper'
import { assertId, campaignHasCharsheet, forbidden, handleRouteError, readJsonBody, requireCampaignMember, requireUser } from '@utils/api'
import { badRequest } from '@utils/api/errors'
import { appendCampaignMessage } from '@utils/firestore/campaignMessages'
import { purchaseShopItem } from '@utils/firestore/shopPurchase'
import { shopKind } from '@utils/shop'

/** Compra um item da loja: body `{ charsheetId, itemId }` (preço e dados saem do estoque salvo) */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
    try {
        const { id } = await params
        const user = await requireUser()
        const { campaign, isGM } = await requireCampaignMember(id, user)

        const { charsheetId, itemId } = await readJsonBody<{ charsheetId?: unknown; itemId?: unknown }>(request)
        if (typeof charsheetId !== 'string' || typeof itemId !== 'string' || !charsheetId || !itemId) {
            throw badRequest('Dados incompletos')
        }
        assertId(charsheetId, 'charsheetId')

        // Só compra com uma ficha desta campanha: a própria (ou qualquer uma, se for o mestre)
        const isOwnSheet = campaign.players?.some(p => p.charsheetId === charsheetId && p.userId === user.id)
        if (!campaignHasCharsheet(campaign, charsheetId) || (!isOwnSheet && !isGM)) {
            throw forbidden('Você só pode comprar com o seu próprio personagem')
        }

        const purchase = await purchaseShopItem({ campaignId: campaign.id, charsheetId, itemId, userId: user.id, isGM })

        // A compra já foi gravada: aviso no chat e estatísticas não podem transformá-la em erro
        try {
            const symbol = purchase.currency === 'YEN' ? '¥' : '¢'
            const shownPrice = purchase.currency === 'YEN' ? purchase.price * 1000 : purchase.price
            await appendCampaignMessage(campaign.id, new Message({
                id: crypto.randomUUID(),
                text: `**${purchase.buyerName}** comprou **${purchase.itemName}** na loja por ${symbol}${shownPrice}.`,
                type: MessageType.TEXT,
                by: { id: 'shop-system', name: 'Loja', image: '', isBot: true },
                timestamp: new Date().toISOString()
            }))

            const kind = shopKind(purchase.perkType)
            await recordCampaignStats(campaign.id, [{
                charsheetId,
                userId: purchase.buyerUserId,
                charsheetName: purchase.buyerName,
                inc: {
                    'resources.moneySpent': purchase.price,
                    'resources.itemsPurchased': 1,
                    'progression.perksGained': 1,
                    ...(kind === 'spell' ? { 'progression.spellsLearned': 1 } : {}),
                    ...(kind === 'skill' ? { 'progression.skillsGained': 1 } : {})
                }
            }])
        } catch (error) {
            console.error('[shop/purchase] Compra feita, mas o aviso falhou:', error)
        }

        return NextResponse.json({ success: true, message: `${purchase.itemName} comprado com sucesso!`, newMoney: purchase.newMoney })
    } catch (error) {
        return handleRouteError(error, 'Erro ao comprar item')
    }
}
