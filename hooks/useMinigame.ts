'use client'

import { db } from '@utils/database'
import { errorMessage } from '@utils/errors'
import type { MinigameAction, MinigameTable } from '@utils/minigames/actions'
import { doc, onSnapshot } from 'firebase/firestore'
import { useSnackbar } from 'notistack'
import { useCallback, useEffect, useState } from 'react'
import { useFirebaseAuth } from './useFirebaseAuth'

interface Hand {
    matchId: string
    dice?: number[]
    tiles?: string[]
}

export interface Minigame {
    table: MinigameTable | null
    /** Os dados de quem está vendo (dados de blefe), só da partida atual */
    dice: number[]
    /** As peças de quem está vendo (dominó), só da partida atual */
    tiles: string[]
    busy: boolean
    /** `true` se o servidor aceitou; a mesa nova chega pelo listener */
    send: (action: MinigameAction) => Promise<boolean>
}

const NO_DICE: number[] = []
const NO_TILES: string[] = []

/** A mesa de minijogo da campanha em tempo real: a mesa pública e a mão de quem está vendo (que só ele lê) */
export function useMinigame(campaignId: string): Minigame {
    const { ready, uid } = useFirebaseAuth()
    const { enqueueSnackbar } = useSnackbar()
    const [table, setTable] = useState<MinigameTable | null>(null)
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
                setTable((snapshot.data() as MinigameTable | undefined) ?? null)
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

    const mine = table && hand?.matchId === table.id ? hand : null
    return { table, dice: mine?.dice ?? NO_DICE, tiles: mine?.tiles ?? NO_TILES, busy, send }
}
