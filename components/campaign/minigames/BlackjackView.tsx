'use client'

import { Box, Button, Stack, Typography } from '@mui/material'
import { alpha, keyframes } from '@mui/material/styles'
import type { MinigameAction } from '@utils/minigames/actions'
import type { BlackjackTable } from '@utils/minigames/blackjack'
import {
    DEALER_CARD_FADE_MS,
    dealerReveal,
    nextReveal,
    revealDelay,
    visibleDealer,
    type DealerReveal
} from '@utils/minigames/dealerReveal'
import { blackjackDetail, cardLabel, dealerSentence, dealerTurnHeadline, tableHeadline } from '@utils/minigames/view'
import { useEffect, useState, type ReactElement } from 'react'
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

const fadeIn = keyframes`
    from {
        opacity: 0;
    }
    to {
        opacity: 1;
    }
`

/** `drawn`: a carta que a banca acabou de comprar, que aparece com um fade */
function Card({ card, drawn }: { card: string; drawn?: boolean }): ReactElement {
    const suit = card.slice(-1)
    return (
        <Box
            component="span"
            role="img"
            aria-label={`carta ${cardLabel(card)}`}
            sx={{
                ...CARD,
                bgcolor: 'background.default',
                color: suit === 'H' || suit === 'D' ? 'error.light' : 'text.primary',
                ...(drawn && {
                    animation: `${fadeIn} ${DEALER_CARD_FADE_MS}ms ease-out both`,
                    '@media (prefers-reduced-motion: reduce)': { animation: 'none' }
                })
            }}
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

function Cards({ cards, hidden, drawnFrom }: { cards: readonly string[]; hidden?: boolean; drawnFrom?: number }): ReactElement {
    return (
        <Stack direction="row" flexWrap="wrap" gap={0.5} sx={{ py: 0.5 }}>
            {cards.map((card, index) => (
                <Card key={card} card={card} drawn={drawnFrom !== undefined && index >= drawnFrom} />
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

/**
 * A vez da banca, vista de quem estava na mesa: quando a partida acaba, as cartas que a banca mostra (a fechada e as compradas)
 * aparecem uma por uma e o resultado fica guardado até a última. `null` fora disso.
 */
function useDealerReveal(table: BlackjackTable): DealerReveal | null {
    const [seen, setSeen] = useState(table)
    const [reveal, setReveal] = useState<DealerReveal | null>(null)
    // ajusta durante a renderização (e não num efeito) para a mesa encerrada nunca aparecer inteira antes da reencenação
    if (seen !== table) {
        setSeen(table)
        const cards = dealerReveal(seen, table)
        if (cards) setReveal({ base: seen.dealer, cards, shown: 0 })
    }

    useEffect(() => {
        if (!reveal) return undefined
        const timer = setTimeout(() => {
            setReveal(nextReveal(reveal))
        }, revealDelay(reveal))
        return () => {
            clearTimeout(timer)
        }
    }, [reveal])

    return reveal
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
    const reveal = useDealerReveal(table)
    const dealer = reveal ? visibleDealer(reveal) : { cards: table.dealer, hidden: playing }
    const mine = table.seats.find(seat => seat.id === userId)
    const move = (type: 'hit' | 'stand'): void => {
        send({ type: 'move', matchId: table.id, version: table.version, move: { type } })
    }

    return (
        <Stack spacing={1.5}>
            <Headline
                title={reveal ? dealerTurnHeadline() : tableHeadline(table, userId)}
                subtitle="Chegue mais perto de 21 que a banca, sem passar"
            />

            <Panel title={dealerSentence({ ...table, status: reveal ? 'playing' : table.status, dealer: dealer.cards })}>
                <Cards cards={dealer.cards} hidden={dealer.hidden} drawnFrom={reveal ? reveal.base.length : undefined} />
            </Panel>

            <SeatList
                table={table}
                seats={table.seats.map(seat => ({
                    id: seat.id,
                    name: seat.name,
                    detail: blackjackDetail(reveal ? { ...seat, result: null } : seat),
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

            {!reveal && (
                <TableFooter
                    table={table}
                    canLeave={Boolean(mine && mine.state !== 'out')}
                    isGM={isGM}
                    busy={busy}
                    send={send}
                    onNewMatch={onNewMatch}
                />
            )}
        </Stack>
    )
}
