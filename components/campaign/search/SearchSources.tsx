'use client'

import { useCampaignContext } from '@contexts'
import { useChatContext } from '@contexts/chatContext'
import { useState, type ReactElement } from 'react'
import CustomBarsDialog from '../gmDashboard/actions/CustomBarsDialog'
import { useGMWindowActions } from '../gmDashboard/windows/GMWindowProvider'
import { command } from './commands'
import { gmNavCommands, playerNavCommands } from './navCommands'
import { useSearchCommands } from './SearchProvider'

/** Navegação do jogador: só o que o painel dele passa (as seções que ele desenha) */
export function PlayerSearchSource({ sections }: { sections: ReadonlyArray<{ id: string; label: string }> }): null {
    const { campaign } = useCampaignContext()
    const { setIsChatOpen } = useChatContext()
    useSearchCommands('player:nav', () =>
        playerNavCommands(
            sections,
            () => {
                setIsChatOpen(true)
            },
            (campaign.notes?.length ?? 0) > 0
        )
    )
    return null
}

/** Navegação do mestre. Montar SÓ dentro da árvore do mestre (e do provedor de janelas) */
export function GmSearchSource(): ReactElement {
    const { campaign, charsheets } = useCampaignContext()
    const { setIsChatOpen } = useChatContext()
    const { openWindow } = useGMWindowActions()
    const [ customBarsOpen, setCustomBarsOpen ] = useState(false)

    // Comando só do mestre (esta árvore só existe para ele): abre o modal de consumo das barras personalizadas
    useSearchCommands('gm:customBars', () => [
        command('gm:customBars', 'Mestre', 'Desativar/ativar barras personalizadas', () => { setCustomBarsOpen(true) }, {
            keywords: 'consumo recursos barras personalizadas bloquear gastar'
        })
    ])

    useSearchCommands('gm:nav', () => {
        const combat = campaign.session?.combat
        return gmNavCommands({
            charsheets,
            creatures: campaign.custom?.creatures ?? [],
            combatants: combat?.isActive ? combat.combatants ?? [] : [],
            combatActive: Boolean(combat?.isActive),
            openWindow,
            openChat: () => {
                setIsChatOpen(true)
            }
        })
    })
    return <CustomBarsDialog open={customBarsOpen} onClose={() => { setCustomBarsOpen(false) }} />
}
