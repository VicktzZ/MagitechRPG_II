import admin from 'firebase-admin'
import type { Campaign, Charsheet } from '@models/entities'
import { savePerkToCharsheet } from '@features/roguelite/utils'
import { badRequest, forbidden, notFound } from '@utils/api/errors'
import { initFirebaseAdmin } from '@utils/initializeFireOrm'
import { alreadyOwned, asPurchasedData, canSeeShop, purchaseRestriction, shopKind, toSheetMoney } from '@utils/shop'
import { planUpgrade, type UpgradeKind } from '@utils/shopUpgrade'
import { randomUUID } from 'crypto'

export interface ShopUpgradeResult {
    itemName: string
    rarity: string
    cost: number
    currency: 'SCRAP' | 'YEN'
    buyerName: string
    buyerUserId: string
}

/** Sobe a raridade de uma arma ou armadura da ficha numa transação: confere a loja, o saldo e a raridade que a tela mostrava */
export async function upgradeShopItem(input: {
    campaignId: string
    charsheetId: string
    kind: UpgradeKind
    itemKey: string
    fromRarity: string
    userId: string
    isGM: boolean
}): Promise<ShopUpgradeResult> {
    initFirebaseAdmin()
    const db = admin.firestore()
    const campaignRef = db.collection('campaigns').doc(input.campaignId)
    const sheetRef = db.collection('charsheets').doc(input.charsheetId)

    return await db.runTransaction(async transaction => {
        const [campaignSnapshot, sheetSnapshot] = await transaction.getAll(campaignRef, sheetRef)
        const campaign = campaignSnapshot?.data() as Campaign | undefined
        const sheet = sheetSnapshot?.data() as Charsheet | undefined

        if (!campaign) throw notFound('Campanha não encontrada')
        if (!sheet) throw notFound('Personagem não encontrado')
        if (campaign.status === 'finished') throw forbidden('Campanha finalizada: a loja está bloqueada')
        if (!campaign.shop?.isOpen) throw badRequest('A loja está fechada')
        if (!canSeeShop(campaign.shop, input.userId, input.isGM))
            throw forbidden('Essa loja não está disponível para você')

        const plan = planUpgrade(sheet, input.kind, input.itemKey, input.fromRarity, campaign.shop.currency)
        if (typeof plan === 'string') throw badRequest(plan)

        transaction.update(sheetRef, { ...plan.fields, updatedAt: admin.firestore.FieldValue.serverTimestamp() })

        return {
            itemName: plan.option.name,
            rarity: plan.option.next,
            cost: plan.cost,
            currency: campaign.shop.currency === 'YEN' ? ('YEN' as const) : ('SCRAP' as const),
            buyerName: String(sheet.name ?? 'Alguém'),
            buyerUserId: String(sheet.userId ?? '')
        }
    })
}

export interface ShopPurchase {
    itemName: string
    perkType: string
    price: number
    newMoney: number
    currency: 'SCRAP' | 'YEN'
    buyerName: string
    buyerUserId: string
}

/**
 * Uma compra inteira numa transação: campanha e ficha são lidas e gravadas juntas. Sem isso, duas compras quase juntas liam o
 * mesmo saldo e o mesmo estoque: o item saía duas vezes, voltava para a loja ou um dos pagamentos se perdia.
 * Preço e dados vêm sempre do estoque salvo, nunca do navegador.
 */
export async function purchaseShopItem(input: {
    campaignId: string
    charsheetId: string
    itemId: string
    userId: string
    isGM: boolean
}): Promise<ShopPurchase> {
    initFirebaseAdmin()
    const db = admin.firestore()
    const campaignRef = db.collection('campaigns').doc(input.campaignId)
    const sheetRef = db.collection('charsheets').doc(input.charsheetId)

    return await db.runTransaction(async transaction => {
        const [campaignSnapshot, sheetSnapshot] = await transaction.getAll(campaignRef, sheetRef)
        const campaign = campaignSnapshot?.data() as Campaign | undefined
        const sheet = sheetSnapshot?.data() as Charsheet | undefined

        if (!campaign) throw notFound('Campanha não encontrada')
        if (!sheet) throw notFound('Personagem não encontrado')
        if (campaign.status === 'finished') throw forbidden('Campanha finalizada: a loja está bloqueada')
        if (!campaign.shop?.isOpen) throw badRequest('A loja está fechada')
        if (!canSeeShop(campaign.shop, input.userId, input.isGM))
            throw forbidden('Essa loja não está disponível para você')

        const stock: any[] = campaign.shop.items ?? []
        const item = stock.find(entry => entry.id === input.itemId)
        if (!item) throw badRequest('Esse item não está mais na loja')

        const restriction = purchaseRestriction(sheet, item.perkType, campaign.mode)
        if (restriction) throw badRequest(restriction)

        const price = toSheetMoney(Number(item.price) || 0, campaign.shop.currency)
        const money = Number(sheet.inventory?.money) || 0
        if (money < price) throw badRequest('Dinheiro insuficiente')

        // Equipamento ganha id próprio a cada compra: com estoque que não esgota, dois iguais na ficha não podem dividir o id
        const perCopy = ['weapon', 'armor', 'item'].includes(shopKind(item.perkType))
        const data = asPurchasedData(item.perkType, { ...(item.data ?? {}), ...(perCopy ? { id: randomUUID() } : {}) })
        const owned = alreadyOwned(sheet, item.perkType, data)
        if (owned) throw badRequest(owned)
        let fields: Record<string, unknown> = {}
        const saved = await savePerkToCharsheet({
            perk: {
                ...data,
                name: data.name || item.name,
                perkType: data.perkType || item.perkType,
                rarity: data.rarity || item.rarity,
                rogueliteRarity: data.rogueliteRarity || item.rarity
            },
            charsheetId: input.charsheetId,
            campaignCode: campaign.campaignCode,
            campaignMode: campaign.mode,
            currentCharsheet: sheet,
            // Só junta os campos: quem grava é a transação, junto com o dinheiro e o estoque
            updateCharsheet: async (_id, update) => {
                fields = update
            }
        })
        if (!saved.success) throw badRequest(saved.message || 'Não deu para aplicar o item')

        const newMoney = Number(fields['inventory.money'] ?? money) - price
        transaction.update(sheetRef, {
            ...fields,
            'inventory.money': newMoney,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        })
        // O mestre escolhe ao abrir a loja se o estoque esgota; sem esgotar, a compra não muda a loja de ninguém
        if (campaign.shop.depletes !== false) {
            transaction.update(campaignRef, {
                'shop.items': stock.filter(entry => entry.id !== input.itemId),
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            })
        }

        return {
            itemName: String(item.name),
            perkType: String(item.perkType ?? ''),
            price,
            newMoney,
            currency: campaign.shop.currency === 'YEN' ? ('YEN' as const) : ('SCRAP' as const),
            buyerName: String(sheet.name ?? 'Alguém'),
            buyerUserId: String(sheet.userId ?? '')
        }
    })
}
