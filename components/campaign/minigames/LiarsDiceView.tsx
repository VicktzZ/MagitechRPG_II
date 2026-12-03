'use client'

import { Box, Button, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { diceFont } from '@themes/tokens'
import type { MinigameAction } from '@utils/minigames/actions'
import { totalDice, type LiarsDiceTable } from '@utils/minigames/liarsDice'
import { canBid, isSeated, lowestBid, nameOf, revealSentence, tableHeadline } from '@utils/minigames/view'
import { useState, type ReactElement } from 'react'
import { Headline, Panel, SeatList, TableFooter } from './TableParts'

const FACES = [1, 2, 3, 4, 5, 6]

function Die({ value, highlight }: { value: number; highlight?: boolean }): ReactElement {
    return (
        <Box
            component="span"
            role="img"
            aria-label={`face ${value}`}
            sx={{ fontFamily: diceFont(6), fontSize: 40, lineHeight: 1, color: highlight ? 'primary.main' : 'text.primary' }}
        >
            {value}
        </Box>
    )
}

function Dice({ values, face }: { values: number[]; face?: number }): ReactElement {
    return (
        <Stack direction="row" flexWrap="wrap" gap={1}>
            {values.map((value, index) => (
                <Die key={index} value={value} highlight={value === face} />
            ))}
        </Stack>
    )
}

function NumberSelect({
    label,
    value,
    max,
    onChange
}: {
    label: string
    value: number
    max: number
    onChange: (value: number) => void
}): ReactElement {
    return (
        <TextField
            select
            label={label}
            value={value}
            onChange={event => {
                onChange(Number(event.target.value))
            }}
            sx={{ width: 130 }}
        >
            {Array.from({ length: max }, (_, index) => index + 1).map(option => (
                <MenuItem key={option} value={option}>
                    {option}
                </MenuItem>
            ))}
        </TextField>
    )
}

/** O lance de quem tem a vez. Começa no menor lance que vale; a mesa muda, o formulário renasce (`key`) */
function BidForm({ table, userId, busy, send }: Omit<LiarsDiceViewProps, 'dice' | 'isGM' | 'onNewMatch'>): ReactElement {
    const lowest = lowestBid(table)
    const [quantity, setQuantity] = useState(lowest?.quantity ?? 1)
    const [face, setFace] = useState(lowest?.face ?? 1)
    const seen = { matchId: table.id, version: table.version }

    return (
        <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1}>
            {lowest && (
                <>
                    <NumberSelect label="Quantidade" value={quantity} max={totalDice(table.seats)} onChange={setQuantity} />
                    <NumberSelect label="Face" value={face} max={FACES.length} onChange={setFace} />
                    <Button
                        variant="contained"
                        disabled={busy || !canBid(table, quantity, face)}
                        onClick={() => {
                            send({ type: 'move', ...seen, move: { type: 'bid', quantity, face } })
                        }}
                    >
                        Dar lance
                    </Button>
                </>
            )}
            <Button
                variant="outlined"
                color="secondary"
                disabled={busy || !table.bid || table.bid.seatId === userId}
                onClick={() => {
                    send({ type: 'move', ...seen, move: { type: 'challenge' } })
                }}
            >
                Duvidar
            </Button>
        </Stack>
    )
}

export interface LiarsDiceViewProps {
    table: LiarsDiceTable
    /** Os dados de quem está vendo (vazio para quem só assiste) */
    dice: number[]
    userId: string
    isGM: boolean
    busy: boolean
    send: (action: MinigameAction) => void
    onNewMatch: () => void
}

export default function LiarsDiceView({ table, dice, userId, isGM, busy, send, onNewMatch }: LiarsDiceViewProps): ReactElement {
    const playing = table.status === 'playing'
    const mine = table.seats.find(seat => seat.id === userId)
    const sentence = revealSentence(table)
    const bid = table.bid
    const noDice = !isSeated(table, userId)
        ? 'Você está assistindo: os dados de cada um são secretos.'
        : mine?.dice === 0
          ? 'Você está fora desta partida.'
          : 'Recebendo os seus dados...'

    return (
        <Stack spacing={1.5}>
            <Headline title={tableHeadline(table, userId)} subtitle={`Rodada ${table.round} · ${totalDice(table.seats)} dados na mesa`} />

            <SeatList
                table={table}
                seats={table.seats.map(seat => ({
                    id: seat.id,
                    name: seat.name,
                    detail: seat.dice === 0 ? 'fora' : seat.dice === 1 ? '1 dado' : `${seat.dice} dados`,
                    out: seat.dice === 0
                }))}
                userId={userId}
                isGM={isGM}
                busy={busy}
                send={send}
            />

            {playing && (
                <Panel title={bid ? `Lance de ${nameOf(table, bid.seatId)}` : 'Sem lance nesta rodada'}>
                    {bid && (
                        <Stack direction="row" alignItems="center" gap={1}>
                            <Typography variant="h5" component="span">
                                {`${bid.quantity} ×`}
                            </Typography>
                            <Die value={bid.face} />
                        </Stack>
                    )}
                </Panel>
            )}

            {sentence && table.reveal && (
                <Panel title={sentence}>
                    <Stack spacing={0.5}>
                        {Object.entries(table.reveal.hands).map(([seatId, values]) => (
                            <Stack key={seatId} direction="row" alignItems="center" flexWrap="wrap" gap={1}>
                                <Typography sx={{ minWidth: 120 }}>{nameOf(table, seatId)}</Typography>
                                <Dice values={values} face={table.reveal?.face} />
                            </Stack>
                        ))}
                    </Stack>
                </Panel>
            )}

            {playing &&
                (dice.length > 0 ? (
                    <Panel title="Seus dados">
                        <Dice values={dice} face={bid?.face} />
                    </Panel>
                ) : (
                    <Typography color="text.secondary">{noDice}</Typography>
                ))}

            {playing && table.turnId === userId && (
                <BidForm key={table.version} table={table} userId={userId} busy={busy} send={send} />
            )}

            <TableFooter
                table={table}
                canLeave={Boolean(mine && mine.dice > 0)}
                isGM={isGM}
                busy={busy}
                send={send}
                onNewMatch={onNewMatch}
            />
        </Stack>
    )
}
