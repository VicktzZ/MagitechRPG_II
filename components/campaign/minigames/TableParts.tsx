'use client'

import { Box, Button, Chip, Stack, Typography } from '@mui/material'
import type { MinigameAction, MinigameTable } from '@utils/minigames/actions'
import { useState, type ReactElement, type ReactNode } from 'react'

/** O que toda mesa tem: quem está sentado, de quem é a vez e os controles de sair, pular e encerrar */

export function Panel({ title, children }: { title: string; children: ReactNode }): ReactElement {
    return (
        <Box sx={{ p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>
                {title}
            </Typography>
            {children}
        </Box>
    )
}

export function Headline({ title, subtitle }: { title: string; subtitle: string }): ReactElement {
    return (
        <Box role="status" aria-live="polite">
            <Typography variant="h5" component="p">
                {title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
                {subtitle}
            </Typography>
        </Box>
    )
}

export interface SeatRow {
    id: string
    name: string
    /** "5 dados", "3 peças", "fora" */
    detail: string
    out: boolean
    /** O que o jogo mostra à vista debaixo do nome (as cartas, no vinte e um) */
    shown?: ReactNode
}

interface ControlsProps {
    userId: string
    isGM: boolean
    busy: boolean
    send: (action: MinigameAction) => void
}

export function SeatList({
    table,
    seats,
    userId,
    isGM,
    busy,
    send
}: ControlsProps & { table: MinigameTable; seats: SeatRow[] }): ReactElement {
    const playing = table.status === 'playing'
    return (
        <Stack component="ul" spacing={0.5} sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {seats.map(seat => {
                const turn = playing && seat.id === table.turnId
                return (
                    <Box
                        component="li"
                        key={seat.id}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 1,
                            px: 1.5,
                            py: 0.75,
                            borderLeft: '3px solid',
                            borderColor: turn ? 'primary.main' : 'divider'
                        }}
                    >
                        <Typography sx={{ flex: 1, minWidth: 120 }} color={seat.out ? 'text.secondary' : 'text.primary'}>
                            {seat.id === userId ? `${seat.name} · você` : seat.name}
                        </Typography>
                        {turn && <Chip size="small" color="primary" variant="outlined" label="Vez" />}
                        <Typography variant="body2" color="text.secondary">
                            {seat.detail}
                        </Typography>
                        {isGM && playing && !seat.out && seat.id !== userId && (
                            <Button
                                size="small"
                                color="secondary"
                                disabled={busy}
                                aria-label={`Tirar ${seat.name}`}
                                onClick={() => {
                                    send({ type: 'leave', seatId: seat.id })
                                }}
                            >
                                Tirar
                            </Button>
                        )}
                        {seat.shown && <Box sx={{ flexBasis: '100%' }}>{seat.shown}</Box>}
                    </Box>
                )
            })}
        </Stack>
    )
}

export function TableFooter({
    table,
    canLeave,
    isGM,
    busy,
    send,
    onNewMatch
}: Omit<ControlsProps, 'userId'> & { table: MinigameTable; canLeave: boolean; onNewMatch: () => void }): ReactElement {
    // encerrar uma partida em andamento pede um segundo clique
    const [closing, setClosing] = useState(false)
    const playing = table.status === 'playing'

    return (
        <Stack direction="row" flexWrap="wrap" justifyContent="flex-end" gap={1}>
            {playing && canLeave && (
                <Button
                    color="secondary"
                    disabled={busy}
                    onClick={() => {
                        send({ type: 'leave' })
                    }}
                >
                    Sair da mesa
                </Button>
            )}
            {isGM && playing && (
                <Button
                    color="secondary"
                    disabled={busy}
                    onClick={() => {
                        send({ type: 'skip', matchId: table.id, version: table.version })
                    }}
                >
                    Pular a vez
                </Button>
            )}
            {isGM && !playing && (
                <Button variant="contained" onClick={onNewMatch}>
                    Nova partida
                </Button>
            )}
            {isGM && (
                <Button
                    color="error"
                    variant={closing ? 'contained' : 'text'}
                    disabled={busy}
                    onClick={() => {
                        if (closing || !playing) send({ type: 'close' })
                        else setClosing(true)
                    }}
                >
                    {closing && playing ? 'Encerrar mesmo' : 'Encerrar mesa'}
                </Button>
            )}
        </Stack>
    )
}
