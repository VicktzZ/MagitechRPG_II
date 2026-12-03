'use client'

import { Box, Button, Stack, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import type { MinigameAction } from '@utils/minigames/actions'
import type { BlackjackTable } from '@utils/minigames/blackjack'
import { blackjackDetail, cardLabel, dealerSentence, tableHeadline } from '@utils/minigames/view'
import type { ReactElement } from 'react'
import { Headline, Panel, SeatList, TableFooter } from './TableParts'

// o seletor de variação (U+FE0E) pede o desenho de texto, sem virar emoji
const SUIT_GLYPH: Record<string, string> = { S: '♠︎', H: '♥︎', D: '♦︎', C: '♣︎' }

const CARD = {
    display: 'inline-flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    height: 56,
    border: '1px solid',
    borderColor: 'text.disabled',
    borderRadius: 1
} as const

function Card({ card }: { card: string }): ReactElement {
    const suit = card.slice(-1)
    return (
        <Box
            component="span"
            role="img"
            aria-label={`carta ${cardLabel(card)}`}
            sx={{ ...CARD, bgcolor: 'background.default', color: suit === 'H' || suit === 'D' ? 'error.light' : 'text.primary' }}
        >
            <Typography component="span" fontWeight={600} lineHeight={1.1}>
                {card.slice(0, -1)}
            </Typography>
            <Typography component="span" variant="h6" lineHeight={1.1}>
                {SUIT_GLYPH[suit]}
            </Typography>
        </Box>
    )
}

function Cards({ cards, hidden }: { cards: readonly string[]; hidden?: boolean }): ReactElement {
    return (
        <Stack direction="row" flexWrap="wrap" gap={0.5} sx={{ py: 0.5 }}>
            {cards.map(card => (
                <Card key={card} card={card} />
            ))}
            {hidden && (
                <Box
                    component="span"
                    role="img"
                    aria-label="carta virada"
                    sx={{ ...CARD, bgcolor: theme => alpha(theme.palette.primary.main, 0.14), borderColor: 'primary.main' }}
                />
            )}
        </Stack>
    )
}

export interface BlackjackViewProps {
    table: BlackjackTable
    userId: string
    isGM: boolean
    busy: boolean
    send: (action: MinigameAction) => void
    onNewMatch: () => void
}

export default function BlackjackView({ table, userId, isGM, busy, send, onNewMatch }: BlackjackViewProps): ReactElement {
    const playing = table.status === 'playing'
    const mine = table.seats.find(seat => seat.id === userId)
    const move = (type: 'hit' | 'stand'): void => {
        send({ type: 'move', matchId: table.id, version: table.version, move: { type } })
    }

    return (
        <Stack spacing={1.5}>
            <Headline title={tableHeadline(table, userId)} subtitle="Chegue mais perto de 21 que a banca, sem passar" />

            <Panel title={dealerSentence(table)}>
                <Cards cards={table.dealer} hidden={playing} />
            </Panel>

            <SeatList
                table={table}
                seats={table.seats.map(seat => ({
                    id: seat.id,
                    name: seat.name,
                    detail: blackjackDetail(seat),
                    out: seat.state === 'out',
                    shown: seat.cards.length > 0 && <Cards cards={seat.cards} />
                }))}
                userId={userId}
                isGM={isGM}
                busy={busy}
                send={send}
            />

            {playing && table.turnId === userId && (
                <Stack direction="row" flexWrap="wrap" gap={1}>
                    <Button
                        variant="contained"
                        disabled={busy}
                        onClick={() => {
                            move('hit')
                        }}
                    >
                        Pedir carta
                    </Button>
                    <Button
                        variant="outlined"
                        color="secondary"
                        disabled={busy}
                        onClick={() => {
                            move('stand')
                        }}
                    >
                        Parar
                    </Button>
                </Stack>
            )}

            <TableFooter
                table={table}
                canLeave={Boolean(mine && mine.state !== 'out')}
                isGM={isGM}
                busy={busy}
                send={send}
                onNewMatch={onNewMatch}
            />
        </Stack>
    )
}
