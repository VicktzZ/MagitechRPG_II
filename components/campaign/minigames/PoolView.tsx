'use client'

import { Box, Button, Slider, Stack, Typography } from '@mui/material'
import { useTheme } from '@mui/material/styles'
import type { MinigameAction } from '@utils/minigames/actions'
import { POOL_MIN_POWER, type PoolTable } from '@utils/minigames/pool'
import {
    BALL_RADIUS,
    POCKET_RADIUS,
    POCKETS,
    predictShot,
    simulateShot,
    TABLE_HEIGHT,
    TABLE_WIDTH,
    type Ball,
    type Point,
    type Prediction
} from '@utils/minigames/poolPhysics'
import { lastPoolSentence, poolDetail, poolScoreboard, tableHeadline } from '@utils/minigames/view'
import { useEffect, useMemo, useState, type PointerEvent, type ReactElement } from 'react'
import { Headline, Panel, SeatList, TableFooter } from './TableParts'

/** A borda em volta do pano */
const RAIL = 6
const FRAMES_PER_MS = 60 / 1000

/**
 * Repete no navegador a tacada que acabou de chegar: enquanto as bolas rolam devolve onde elas estão; depois, `null` (valem as
 * posições do servidor). A tacada que já estava na mesa ao abrir não se repete.
 */
function useShotReplay(table: PoolTable): readonly Ball[] | null {
    const [replay, setReplay] = useState<{ version: number; balls: Ball[] | null }>({ version: table.version, balls: null })

    useEffect(() => {
        const { version, last } = table
        if (replay.version === version) return
        // não olha `prefers-reduced-motion`: as bolas rolando são o próprio jogo, não enfeite (e some com as animações do Windows)
        if (!last) {
            setReplay({ version, balls: null })
            return
        }
        const { frames } = simulateShot(last.from, last.angle, last.power, true)
        let started: number | null = null
        let handle = 0
        const tick = (now: number): void => {
            started ??= now
            const balls = frames[Math.floor((now - started) * FRAMES_PER_MS)] ?? null
            setReplay({ version, balls })
            if (balls) handle = window.requestAnimationFrame(tick)
        }
        handle = window.requestAnimationFrame(tick)
        return () => {
            window.cancelAnimationFrame(handle)
        }
        // só uma tacada nova reinicia a animação: o mesmo lance chega de novo a cada mudança do documento
    }, [table.version])

    // entre a mesa nova chegar e o primeiro quadro, mostra de onde a tacada saiu
    return replay.version === table.version ? replay.balls : (table.last?.from ?? null)
}

/** Um trecho da mira: a ida da branca é tracejada; a saída dela e o caminho da bola atingida são lisos */
function Trail({ name, path, color }: { name: 'cue' | 'after' | 'target'; path: readonly Point[]; color: string }): ReactElement | null {
    if (!path.length) return null
    return (
        <polyline
            data-path={name}
            points={path.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}
            fill="none"
            stroke={color}
            strokeWidth={0.7}
            strokeDasharray={name === 'cue' ? '3 2' : undefined}
        />
    )
}

function Felt({
    balls,
    aim,
    onAim
}: {
    balls: readonly Ball[]
    /** Os caminhos previstos, quando é a vez de quem olha */
    aim: Prediction | null
    onAim: (degrees: number) => void
}): ReactElement {
    const { palette } = useTheme()
    const onTable = balls.filter(ball => !ball.pocketed)
    const cue = onTable.find(ball => ball.id === 0)
    const width = TABLE_WIDTH + RAIL * 2
    const height = TABLE_HEIGHT + RAIL * 2

    const point = (event: PointerEvent<SVGSVGElement>): void => {
        if (!aim || !cue) return
        const box = event.currentTarget.getBoundingClientRect()
        const x = ((event.clientX - box.left) / box.width) * width - RAIL
        const y = ((event.clientY - box.top) / box.height) * height - RAIL
        const degrees = (Math.atan2(y - cue.y, x - cue.x) * 180) / Math.PI
        onAim(Math.round(((degrees + 360) % 360) * 10) / 10)
    }

    return (
        <Box
            component="svg"
            viewBox={`${-RAIL} ${-RAIL} ${width} ${height}`}
            role="img"
            aria-label={`Mesa de sinuca: ${cue ? 'a branca e ' : ''}${onTable.filter(ball => ball.id !== 0).length} bolas`}
            onPointerDown={(event: PointerEvent<SVGSVGElement>) => {
                event.currentTarget.setPointerCapture(event.pointerId)
                point(event)
            }}
            onPointerMove={(event: PointerEvent<SVGSVGElement>) => {
                if (event.buttons) point(event)
            }}
            sx={{ display: 'block', width: '100%', height: 'auto', touchAction: aim ? 'none' : 'auto', cursor: aim ? 'crosshair' : 'default' }}
        >
            <rect x={-RAIL} y={-RAIL} width={width} height={height} rx={4} fill={palette.divider} />
            <rect width={TABLE_WIDTH} height={TABLE_HEIGHT} fill={palette.background.paper} />
            {POCKETS.map(([x, y]) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r={POCKET_RADIUS} fill={palette.background.default} stroke={palette.text.disabled} strokeWidth={0.6} />
            ))}
            {aim && (
                <>
                    <Trail name="cue" path={aim.cue} color={palette.text.primary} />
                    <Trail name="after" path={aim.after} color={palette.text.primary} />
                    {aim.target && <Trail name="target" path={aim.target.path} color={palette.primary.main} />}
                </>
            )}
            {onTable.map(ball => (
                <circle
                    key={ball.id}
                    cx={ball.x}
                    cy={ball.y}
                    r={BALL_RADIUS}
                    fill={ball.id === 0 ? palette.text.primary : palette.primary.main}
                    stroke={palette.background.default}
                    strokeWidth={0.4}
                />
            ))}
        </Box>
    )
}

function AimSlider({
    name,
    label,
    shown,
    value,
    min,
    max,
    step,
    onChange
}: {
    name: string
    label: string
    shown: string
    value: number
    min: number
    max: number
    step: number
    onChange: (value: number) => void
}): ReactElement {
    return (
        <Stack direction="row" alignItems="center" spacing={2} sx={{ pr: 1 }}>
            <Typography variant="body2" color="text.secondary" sx={{ width: 96, flexShrink: 0 }}>
                {`${name} ${shown}`}
            </Typography>
            <Slider
                aria-label={label}
                value={value}
                min={min}
                max={max}
                step={step}
                onChange={(_, next) => {
                    onChange(next as number)
                }}
            />
        </Stack>
    )
}

export interface PoolViewProps {
    table: PoolTable
    userId: string
    isGM: boolean
    busy: boolean
    send: (action: MinigameAction) => void
    onNewMatch: () => void
}

export default function PoolView({ table, userId, isGM, busy, send, onNewMatch }: PoolViewProps): ReactElement {
    const [degrees, setDegrees] = useState(0)
    const [power, setPower] = useState(60)
    const rolling = useShotReplay(table)
    const playing = table.status === 'playing'
    const aiming = playing && table.turnId === userId && !rolling
    const mine = table.seats.find(seat => seat.id === userId)
    const angle = (degrees * Math.PI) / 180
    // a mesma conta que o servidor fará com este ângulo e esta força
    const guess = useMemo(() => (aiming ? predictShot(table.balls, angle, power / 100) : null), [aiming, table.balls, angle, power])
    const shoot = (): void => {
        send({ type: 'move', matchId: table.id, version: table.version, move: { type: 'shoot', angle, power: power / 100 } })
    }

    return (
        <Stack spacing={1.5}>
            <Headline
                title={tableHeadline(table, userId)}
                subtitle={poolScoreboard(table) ?? (playing ? 'Cada bola vale um ponto e dá outra tacada' : 'Partida encerrada')}
            />

            <Panel title={rolling ? 'As bolas estão rolando' : (lastPoolSentence(table) ?? (aiming ? 'Toque na mesa para mirar' : 'Aguardando a tacada'))}>
                <Stack spacing={1}>
                    <Felt balls={rolling ?? table.balls} aim={guess} onAim={setDegrees} />
                    {aiming && (
                        <>
                            <AimSlider name="Mira" label="Mira em graus" shown={`${degrees}°`} value={degrees} min={0} max={359.5} step={0.5} onChange={setDegrees} />
                            <AimSlider name="Força" label="Força em %" shown={`${power}%`} value={power} min={POOL_MIN_POWER * 100} max={100} step={1} onChange={setPower} />
                            <Button variant="contained" disabled={busy} sx={{ alignSelf: 'flex-end', minHeight: 44 }} onClick={shoot}>
                                Tacar
                            </Button>
                        </>
                    )}
                </Stack>
            </Panel>

            <SeatList
                table={table}
                seats={table.seats.map(seat => ({ id: seat.id, name: seat.name, detail: poolDetail(table, seat), out: seat.out }))}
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
