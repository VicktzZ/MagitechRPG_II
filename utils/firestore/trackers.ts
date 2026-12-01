import admin from 'firebase-admin'
import { randomUUID } from 'crypto'
import type { Campaign } from '@models/entities'
import { badRequest, forbidden, notFound } from '@utils/api/errors'
import { isSameValue } from '@utils/charsheetDiff'
import { initFirebaseAdmin } from '@utils/initializeFireOrm'
import {
    applyTrackerAction,
    planSheetStatus,
    readTrackers,
    syncTrackers,
    type CampaignTrackers,
    type TrackerAction
} from '@utils/trackers'

const playerSheetIds = (campaign: Campaign): string[] => [
    ...new Set((campaign.players ?? []).map(player => player.charsheetId).filter(Boolean))
]

/** Quem joga e quem ainda tem dados nas barras (saiu da campanha e precisa receber de volta o que os status tiraram) */
const involvedSheetIds = (campaign: Campaign, trackers: CampaignTrackers): string[] => [
    ...new Set([
        ...playerSheetIds(campaign),
        ...Object.keys(trackers.applied),
        ...Object.keys(trackers.active),
        ...trackers.bars.flatMap(bar => Object.keys(bar.values))
    ])
]

/**
 * Uma mudança nas barras e status, numa transação com a campanha e as fichas: acerta o tempo que passou, aplica o pedido,
 * recalcula os status e grava nas fichas o que eles tiram ou devolvem. Só grava o que mudou
 */
export async function updateTrackers(campaignId: string, action: TrackerAction): Promise<CampaignTrackers> {
    initFirebaseAdmin()
    const db = admin.firestore()
    const campaignRef = db.collection('campaigns').doc(campaignId)

    return await db.runTransaction(async transaction => {
        const campaign = (await transaction.get(campaignRef)).data() as (Campaign & { trackers?: unknown }) | undefined
        if (!campaign) throw notFound('Campanha não encontrada')
        if (campaign.status === 'finished') throw forbidden('Campanha finalizada: barras e status estão bloqueados')

        const current = readTrackers(campaign.trackers)
        const next = applyTrackerAction(current, action, Date.now(), randomUUID)
        if (typeof next === 'string') throw badRequest(next)

        const refs = involvedSheetIds(campaign, next).map(id => db.collection('charsheets').doc(id))
        const snapshots = refs.length > 0 ? await transaction.getAll(...refs) : []
        const sheets = Object.fromEntries(
            snapshots.filter(snapshot => snapshot.exists).map(snapshot => [snapshot.id, snapshot.data()])
        )

        const synced = syncTrackers(next, campaignId, playerSheetIds(campaign), sheets)

        if (!isSameValue(campaign.trackers ?? null, synced.trackers)) {
            transaction.update(campaignRef, {
                trackers: synced.trackers,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            })
        }
        for (const [id, fields] of Object.entries(synced.sheetFields)) {
            transaction.update(db.collection('charsheets').doc(id), {
                ...fields,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            })
        }

        return synced.trackers
    })
}

/**
 * A campanha acabou (finalizada ou excluída): as fichas recebem de volta o que os status tiravam e as quedas param. As barras e
 * os status continuam definidos, para o caso de a campanha ser reaberta
 */
export async function releaseTrackers(campaignId: string): Promise<void> {
    initFirebaseAdmin()
    const db = admin.firestore()
    const campaignRef = db.collection('campaigns').doc(campaignId)

    await db.runTransaction(async transaction => {
        const campaign = (await transaction.get(campaignRef)).data() as (Campaign & { trackers?: unknown }) | undefined
        if (!campaign?.trackers) return

        const trackers = readTrackers(campaign.trackers)
        const refs = involvedSheetIds(campaign, trackers).map(id => db.collection('charsheets').doc(id))
        const snapshots = refs.length > 0 ? await transaction.getAll(...refs) : []

        for (const snapshot of snapshots.filter(each => each.exists)) {
            const fields = planSheetStatus(snapshot.data(), campaignId, { stats: {}, expertises: {}, bars: {} })
            if (Object.keys(fields).length > 0) transaction.update(snapshot.ref, fields)
        }
        transaction.update(campaignRef, {
            trackers: {
                ...trackers,
                active: {},
                applied: {},
                bars: trackers.bars.map(bar => ({ ...bar, clocks: {}, decay: { ...bar.decay, active: false, since: null } }))
            }
        })
    })
}
