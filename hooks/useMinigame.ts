'use client'

import { db } from '@utils/database'
import { errorMessage } from '@utils/errors'
import type { MinigameAction } from '@utils/minigames/actions'
import type { LiarsDiceTable } from '@utils/minigames/liarsDice'
import { doc, onSnapshot } from 'firebase/firestore'
import { useSnackbar } from 'notistack'
import { useCallback, useEffect, useState } from 'react'
import { useFirebaseAuth } from './useFirebaseAuth'

interface Hand {
    matchId: string
    dice: number[]
}

export interface Minigame {
    table: LiarsDiceTable | null
    /** Os dados de quem está vendo, só da partida atual */
    dice: number[]
    busy: boolean
    /** `true` se o servidor aceitou; a mesa nova chega pelo listener */
    send: (action: MinigameAction) => Promise<boolean>
}

const NO_DICE: number[] = []

/** A mesa de minijogo da campanha em tempo real: a mesa pública e a mão de quem está vendo (que só ele lê) */
export function useMinigame(campaignId: string): Minigame {
    const { ready, uid } = useFirebaseAuth()
    const { enqueueSnackbar } = useSnackbar()
    const [table, setTable] = useState<LiarsDiceTable | null>(null)
    const [hand, setHand] = useState<Hand | null>(null)
    const [busy, setBusy] = useState(false)

    useEffect(() => {
        setTable(null)
        setHand(null)
        if (!campaignId || !ready || !uid) return

        // sem a regra publicada ou sem conexão: a campanha segue sem a mesa
        const failed = (error: unknown): void => {
            console.error('[minijogos] Erro ao ler a mesa:', error)
        }
        const stopTable = onSnapshot(
            doc(db, 'campaigns', campaignId, 'minigames', 'current'),
            snapshot => {
                setTable((snapshot.data() as LiarsDiceTable | undefined) ?? null)
            },
            failed
        )
        const stopHand = onSnapshot(
            doc(db, 'campaigns', campaignId, 'minigames', 'current', 'hands', uid),
            snapshot => {
                setHand((snapshot.data() as Hand | undefined) ?? null)
            },
            failed
        )
        return () => {
            stopTable()
            stopHand()
        }
    }, [campaignId, ready, uid])

    const send = useCallback(
        async (action: MinigameAction) => {
            setBusy(true)
            try {
                const response = await fetch(`/api/campaign/${campaignId}/minigame`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(action)
                })
                if (!response.ok) {
                    const result = await response.json().catch(() => ({}))
                    throw new Error(result.message || 'Erro no minijogo')
                }
                return true
            } catch (error) {
                enqueueSnackbar(errorMessage(error, 'Erro no minijogo'), { variant: 'error' })
                return false
            } finally {
                setBusy(false)
            }
        },
        [campaignId, enqueueSnackbar]
    )

    const dice = table && hand?.matchId === table.id ? hand.dice : NO_DICE
    return { table, dice, busy, send }
}
