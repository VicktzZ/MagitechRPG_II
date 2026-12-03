'use client'

import { Box, Button, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { diceFont } from '@themes/tokens'
import type { MinigameAction } from '@utils/minigames/actions'
import { totalDice, type LiarsDiceTable } from '@utils/minigames/liarsDice'
import { canBid, isSeated, lowestBid, nameOf, revealSentence, tableHeadline } from '@utils/minigames/view'
import { useState, type ReactElement, type ReactNode } from 'react'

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

function Panel({ title, children }: { title: string; children: ReactNode }): ReactElement {
    return (
        <Box sx={{ p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>
                {title}
            </Typography>
            {children}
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
    // encerrar uma partida em andamento pede um segundo clique
    const [closing, setClosing] = useState(false)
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
            <Box role="status" aria-live="polite">
                <Typography variant="h5" component="p">
                    {tableHeadline(table, userId)}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    {`Rodada ${table.round} · ${totalDice(table.seats)} dados na mesa`}
                </Typography>
            </Box>

            <Stack component="ul" spacing={0.5} sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {table.seats.map(seat => {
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
                            <Typography sx={{ flex: 1, minWidth: 120 }} color={seat.dice > 0 ? 'text.primary' : 'text.secondary'}>
                                {seat.id === userId ? `${seat.name} · você` : seat.name}
                            </Typography>
                            {turn && <Chip size="small" color="primary" variant="outlined" label="Vez" />}
                            <Typography variant="body2" color="text.secondary">
                                {seat.dice === 0 ? 'fora' : seat.dice === 1 ? '1 dado' : `${seat.dice} dados`}
                            </Typography>
                            {isGM && playing && seat.dice > 0 && seat.id !== userId && (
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
                        </Box>
                    )
                })}
            </Stack>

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

            <Stack direction="row" flexWrap="wrap" justifyContent="flex-end" gap={1}>
                {playing && mine && mine.dice > 0 && (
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
        </Stack>
    )
}
