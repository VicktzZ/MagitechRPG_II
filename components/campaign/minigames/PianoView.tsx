'use client'

import { Box, Button, ButtonBase, Stack, Typography } from '@mui/material'
import type { MinigameAction } from '@utils/minigames/actions'
import { checkNotes, type PianoTable } from '@utils/minigames/piano'
import { lastPianoSentence, pianoDetail, tableHeadline } from '@utils/minigames/view'
import { useEffect, useRef, useState, type ReactElement } from 'react'
import { playNote, unlockAudio } from './pianoSound'
import { Headline, Panel, SeatList, TableFooter } from './TableParts'

const KEYS = ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si', 'Dó agudo']
const STEP_MS = 600
const LIT_MS = 400

/** Ouvir e repetir. A mesa muda, o teclado renasce (`key`) e o que foi tocado se apaga */
function Keyboard({
    table,
    myTurn,
    busy,
    send
}: {
    table: PianoTable
    myTurn: boolean
    busy: boolean
    send: (action: MinigameAction) => void
}): ReactElement {
    const [typed, setTyped] = useState<number[]>([])
    const [lit, setLit] = useState<number | null>(null)
    const [listening, setListening] = useState(false)
    const timers = useRef<number[]>([])
    const done = typed.length > 0 && checkNotes(table.melody, typed) !== 'more'

    const stopTimers = (): void => {
        timers.current.forEach(timer => {
            window.clearTimeout(timer)
        })
        timers.current = []
    }
    useEffect(() => stopTimers, [])

    const later = (delay: number, run: () => void): void => {
        timers.current.push(window.setTimeout(run, delay))
    }
    const light = (note: number): void => {
        setLit(note)
        playNote(note)
        later(LIT_MS, () => {
            setLit(null)
        })
    }
    const listen = (): void => {
        unlockAudio()
        stopTimers()
        setListening(true)
        table.melody.forEach((note, index) => {
            later(index * STEP_MS + 100, () => {
                light(note)
            })
        })
        later(table.melody.length * STEP_MS + 100, () => {
            setListening(false)
        })
    }
    const submit = (notes: number[]): void => {
        send({ type: 'move', matchId: table.id, version: table.version, move: { type: 'repeat', notes } })
    }
    const press = (note: number): void => {
        stopTimers()
        light(note)
        const notes = [...typed, note]
        setTyped(notes)
        if (checkNotes(table.melody, notes) !== 'more') submit(notes)
    }

    return (
        <Stack spacing={1}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(4, 1fr)', sm: 'repeat(8, 1fr)' }, gap: 0.5 }}>
                {KEYS.map((name, note) => (
                    <ButtonBase
                        key={name}
                        aria-label={`Tecla ${name}`}
                        data-lit={lit === note}
                        disabled={!myTurn || busy || listening || done}
                        focusRipple
                        onClick={() => {
                            press(note)
                        }}
                        sx={{
                            alignItems: 'flex-end',
                            pb: 1,
                            minHeight: 80,
                            border: '1px solid',
                            borderColor: 'text.disabled',
                            borderRadius: 1,
                            bgcolor: lit === note ? 'primary.main' : 'background.default',
                            color: lit === note ? 'primary.contrastText' : 'text.primary',
                            '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 }
                        }}
                    >
                        <Typography component="span" variant="body2">
                            {name.split(' ')[0]}
                        </Typography>
                    </ButtonBase>
                ))}
            </Box>
            <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1}>
                <Button variant="outlined" color="secondary" disabled={listening || typed.length > 0} onClick={listen}>
                    {listening ? 'Tocando...' : 'Ouvir a melodia'}
                </Button>
                {myTurn && (
                    <Typography role="status" color="text.secondary">
                        {`${typed.length} de ${table.melody.length} notas`}
                    </Typography>
                )}
                {done && (
                    <Button
                        disabled={busy}
                        onClick={() => {
                            submit(typed)
                        }}
                    >
                        Enviar de novo
                    </Button>
                )}
            </Stack>
        </Stack>
    )
}

export interface PianoViewProps {
    table: PianoTable
    userId: string
    isGM: boolean
    busy: boolean
    send: (action: MinigameAction) => void
    onNewMatch: () => void
}

export default function PianoView({ table, userId, isGM, busy, send, onNewMatch }: PianoViewProps): ReactElement {
    const playing = table.status === 'playing'
    const mine = table.seats.find(seat => seat.id === userId)

    return (
        <Stack spacing={1.5}>
            <Headline
                title={tableHeadline(table, userId)}
                subtitle={playing ? `Melodia de ${table.melody.length} notas` : 'Partida encerrada'}
            />

            {playing && (
                <Panel title={lastPianoSentence(table) ?? 'Ouça a melodia e repita no teclado'}>
                    <Keyboard key={table.version} table={table} myTurn={table.turnId === userId} busy={busy} send={send} />
                </Panel>
            )}

            <SeatList
                table={table}
                seats={table.seats.map(seat => ({ id: seat.id, name: seat.name, detail: pianoDetail(seat), out: seat.out }))}
                userId={userId}
                isGM={isGM}
                busy={busy}
                send={send}
            />

            <TableFooter
                table={table}
                canLeave={Boolean(mine && !mine.out)}
                isGM={isGM}
                busy={busy}
                send={send}
                onNewMatch={onNewMatch}
            />
        </Stack>
    )
}
