'use client'

import { useCampaignContext } from '@contexts'
import { useMinigame, type Minigame } from '@hooks/useMinigame'
import { Casino, Close } from '@mui/icons-material'
import {
    Button,
    Chip,
    Dialog,
    DialogContent,
    DialogTitle,
    IconButton,
    useMediaQuery,
    type SxProps,
    type Theme
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import type { MinigameAction } from '@utils/minigames/actions'
import { isSeated, tableHeadline } from '@utils/minigames/view'
import { createContext, useContext, useEffect, useState, type ReactElement, type ReactNode } from 'react'
import { command } from '../search/commands'
import { gmBarCommands } from '../search/gmBarCommands'
import { SearchSource } from '../search/SearchProvider'
import LiarsDiceView from './LiarsDiceView'
import SetupForm from './SetupForm'

interface MinigamesApi {
    table: Minigame['table']
    userId: string
    open: () => void
}

const MinigamesContext = createContext<MinigamesApi | null>(null)

const openedKey = (campaignId: string): string => `minigame-opened:${campaignId}`

/** A mesa abre sozinha só uma vez por partida, também depois de recarregar a página */
function firstTime(campaignId: string, matchId: string): boolean {
    try {
        if (window.localStorage.getItem(openedKey(campaignId)) === matchId) return false
        window.localStorage.setItem(openedKey(campaignId), matchId)
    } catch {
        // sem armazenamento: abre de novo ao recarregar
    }
    return true
}

/** A mesa de minijogo da campanha: um listener e um diálogo só, iguais para o mestre e o jogador */
export function MinigamesProvider({ isGM, userId, children }: { isGM: boolean; userId: string; children: ReactNode }): ReactElement {
    const { campaign, charsheets } = useCampaignContext()
    const { table, dice, busy, send } = useMinigame(campaign.id)
    const [isOpen, setIsOpen] = useState(false)
    // o mestre pediu uma partida nova por cima de uma encerrada
    const [choosing, setChoosing] = useState(false)
    const fullScreen = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'))

    const invited = table?.status === 'playing' && isSeated(table, userId) ? table.id : null
    useEffect(() => {
        if (invited && firstTime(campaign.id, invited)) setIsOpen(true)
    }, [invited, campaign.id])

    // a mesa fechada pelo mestre não fica "aberta" no jogador, senão a próxima apareceria sem ele pedir
    const gone = !isGM && !table
    useEffect(() => {
        if (gone) setIsOpen(false)
    }, [gone])

    const setup = isGM && (!table || (choosing && table.status === 'finished'))
    const players = [...new Map((campaign.players ?? []).map(player => [player.userId, player])).values()]
        .filter(player => player.userId !== userId)
        .map(player => ({
            userId: player.userId,
            name: charsheets.find(sheet => sheet.id === player.charsheetId)?.name || 'Jogador'
        }))

    const close = (): void => {
        setIsOpen(false)
        setChoosing(false)
    }
    const act = (action: MinigameAction): void => {
        void send(action).then(accepted => {
            if (accepted && action.type === 'close') close()
            if (accepted && action.type === 'start') setChoosing(false)
        })
    }
    const open = (): void => {
        setIsOpen(true)
    }

    return (
        <MinigamesContext.Provider value={{ table, userId, open }}>
            {children}
            <Dialog open={isOpen && (setup || Boolean(table))} onClose={close} fullScreen={fullScreen} fullWidth maxWidth="sm">
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                    {setup ? 'Nova mesa' : 'Mesa'}
                    <IconButton aria-label="Fechar a janela da mesa" onClick={close}>
                        <Close />
                    </IconButton>
                </DialogTitle>
                <DialogContent>
                    {setup ? (
                        <SetupForm players={players} gmId={userId} busy={busy} onStart={act} />
                    ) : (
                        table && (
                            <LiarsDiceView
                                key={table.id}
                                table={table}
                                dice={dice}
                                userId={userId}
                                isGM={isGM}
                                busy={busy}
                                send={act}
                                onNewMatch={() => {
                                    setChoosing(true)
                                }}
                            />
                        )
                    )}
                </DialogContent>
            </Dialog>
        </MinigamesContext.Provider>
    )
}

/** Fechada a mesa, o convidado a reabre por aqui (no dock) */
export function MinigameDockCard(): ReactElement | null {
    const minigames = useContext(MinigamesContext)
    if (!minigames?.table || !isSeated(minigames.table, minigames.userId)) return null
    const { table, userId, open } = minigames
    const myTurn = table.status === 'playing' && table.turnId === userId

    return (
        <>
            <SearchSource
                source="minigame:table"
                build={() => [command('minigame:table', 'Ir para', 'Mesa de dados de blefe', open, { suggested: true })]}
            />
            <Button
                variant={myTurn ? 'contained' : 'outlined'}
                color={myTurn ? 'primary' : 'secondary'}
                startIcon={<Casino />}
                onClick={open}
                sx={{ minHeight: 44, ...(myTurn ? {} : { bgcolor: 'background.paper', '&:hover': { bgcolor: 'background.paper' } }) }}
            >
                {tableHeadline(table, userId)}
            </Button>
        </>
    )
}

/** O botão "Minijogos" da barra do mestre, com o atalho no Ctrl+K */
export function GmMinigamesButton({ sx }: { sx?: SxProps<Theme> }): ReactElement | null {
    const minigames = useContext(MinigamesContext)
    const { campaign } = useCampaignContext()
    if (!minigames) return null
    const { table, open } = minigames
    const disabled = campaign.status === 'finished' && !table

    return (
        <>
            <SearchSource
                source="gm:minigames"
                build={() =>
                    gmBarCommands([
                        { id: 'minigames', title: 'Minijogos', run: open, keywords: 'dados blefe mesa taverna', hidden: disabled }
                    ])
                }
            />
            <Button variant="outlined" color="secondary" startIcon={<Casino />} onClick={open} disabled={disabled} sx={sx}>
                Minijogos
                {table?.status === 'playing' && (
                    <Chip
                        label="Em andamento"
                        size="small"
                        sx={{ ml: 1, height: 20, bgcolor: theme => alpha(theme.palette.success.main, 0.14), color: 'success.main' }}
                    />
                )}
            </Button>
        </>
    )
}
