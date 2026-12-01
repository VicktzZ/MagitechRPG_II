'use client'

import { errorMessage } from '@utils/errors'
import { isConcealed, needsSync, newHarmfulStatuses, nextDecayAt, readTrackers, type TrackerAction } from '@utils/trackers'
import { useSnackbar } from 'notistack'
import { useCallback, useEffect, useRef, useState } from 'react'

async function postTrackers(campaignId: string, action: TrackerAction): Promise<void> {
    const response = await fetch(`/api/campaign/${campaignId}/trackers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action)
    })
    if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        throw new Error(result.message || result.error || 'Erro nas barras e status')
    }
}

/** Os pedidos do mestre; `true` se o servidor aceitou. O que mudou chega pela campanha em tempo real */
export function useTrackerActions(campaignId: string): (action: TrackerAction) => Promise<boolean> {
    const { enqueueSnackbar } = useSnackbar()

    return useCallback(
        async (action: TrackerAction) => {
            try {
                await postTrackers(campaignId, action)
                return true
            } catch (error) {
                enqueueSnackbar(errorMessage(error, 'Erro nas barras e status'), { variant: 'error' })
                return false
            }
        },
        [campaignId, enqueueSnackbar]
    )
}

interface TickingCampaign {
    id?: string
    status?: string
    trackers?: unknown
    players?: Array<{ charsheetId?: string }>
}

/**
 * Com a campanha aberta, pede ao servidor que acerte as barras quando uma queda vence (ou quando entrou ou saiu jogador). O
 * mestre pede na hora; os jogadores esperam uns segundos, para cobrir a ausência dele sem pedirem todos juntos
 */
export function useTrackerTicker(campaign: TickingCampaign | null | undefined, isGM: boolean): void {
    // refaz o agendamento depois de um pedido que não mudou nada (relógio adiantado, sem conexão)
    const [attempt, setAttempt] = useState(0)
    const id = campaign?.id
    const finished = campaign?.status === 'finished'
    const stored = campaign?.trackers
    const players = (campaign?.players ?? []).map(player => player.charsheetId ?? '').join(',')

    useEffect(() => {
        if (!id || finished || !stored) return
        const trackers = readTrackers(stored)
        const due = needsSync(trackers, players.split(',').filter(Boolean)) ? Date.now() : nextDecayAt(trackers)
        if (due === null) return

        const wait = Math.max(attempt > 0 ? 10_000 : 1000, due - Date.now())
        const delay = wait + (isGM ? 500 : 8000 + Math.random() * 5000)
        const timer = setTimeout(() => {
            postTrackers(id, { type: 'tick' })
                .catch((error: unknown) => {
                    console.error('[barras] Não deu para acertar o tempo:', error)
                })
                .finally(() => {
                    setAttempt(current => current + 1)
                })
        }, Math.min(delay, 2_000_000_000))

        return () => {
            clearTimeout(timer)
        }
    }, [id, finished, stored, players, isGM, attempt])
}

/**
 * Avisa quando um status que pesa contra o jogador **entra**: o jogador é avisado do dele, o mestre de todos. O que já valia
 * quando a campanha foi aberta não avisa
 */
export function useStatusToasts(
    campaign: TickingCampaign | null | undefined,
    viewer: { isGM: boolean; charsheetId?: string | null },
    sheets: ReadonlyArray<{ id?: string; name?: string }>
): void {
    const { enqueueSnackbar } = useSnackbar()
    const seen = useRef<{ id: string; active: Record<string, string[]> } | null>(null)
    const id = campaign?.id
    const stored = campaign?.trackers
    // lidos na hora do aviso: mudar de nome ou chegar uma ficha não é motivo para avisar de novo
    const latest = useRef({ viewer, sheets })
    latest.current = { viewer, sheets }

    useEffect(() => {
        if (!id) return
        const trackers = readTrackers(stored)
        const previous = seen.current?.id === id ? seen.current.active : null
        seen.current = { id, active: trackers.active }
        if (!previous) return

        const { viewer: who, sheets: all } = latest.current
        for (const { charsheetId, status } of newHarmfulStatuses(previous, trackers)) {
            // quem está com tudo oculto não é avisado; o mestre continua sendo
            if (!who.isGM && (charsheetId !== who.charsheetId || isConcealed(trackers, charsheetId))) continue
            const name = all.find(sheet => sheet.id === charsheetId)?.name ?? 'Um jogador'
            enqueueSnackbar(
                who.isGM ? `${name} adquiriu o status ${status.name}` : `Você adquiriu o status ${status.name}`,
                { variant: 'warning', autoHideDuration: 8000, key: `status:${charsheetId}:${status.id}`, preventDuplicate: true }
            )
        }
    }, [id, stored, enqueueSnackbar])
}

