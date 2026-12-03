'use client'

import { Box, Button, Slider, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { poolBall } from '@themes/tokens'
import type { MinigameAction } from '@utils/minigames/actions'
import { canPlaceCue, HEAD_STRING, POOL_MIN_POWER, remainingOf, targetOf, teamSeats, type PoolGroup, type PoolTable } from '@utils/minigames/pool'
import {
    BALL_RADIUS,
    BREAK_SPEED,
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
import { lastPoolSentence, POOL_GROUP_LABEL, poolDetail, poolHint, poolScoreboard, tableHeadline } from '@utils/minigames/view'
import { useEffect, useId, useMemo, useState, type PointerEvent, type ReactElement } from 'react'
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
        const { frames } = simulateShot(last.from, last.angle, last.power, true, last.opening ? BREAK_SPEED : undefined)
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

/** A cor de uma bola numerada: 1 a 7 e, nas listradas, 9 a 15 repetem as mesmas */
const ballColor = (id: number): string => poolBall[(id > 8 ? id - 8 : id) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8]

/** Uma bola na mesa: lisa, listrada (faixa colorida sobre o branco), a 8 preta ou a branca */
function BallShape({ ball, clip }: { ball: Ball; clip: string }): ReactElement {
    const { palette } = useTheme()
    const stripe = ball.id > 8
    return (
        <g data-ball={ball.id}>
            <circle
                cx={ball.x}
                cy={ball.y}
                r={BALL_RADIUS}
                fill={ball.id === 0 || stripe ? poolBall.cue : ballColor(ball.id)}
                stroke={ball.id === 8 ? palette.text.secondary : palette.background.default}
                strokeWidth={ball.id === 8 ? 0.6 : 0.4}
            />
            {stripe && (
                <>
                    <clipPath id={`${clip}-${ball.id}`}>
                        <circle cx={ball.x} cy={ball.y} r={BALL_RADIUS} />
                    </clipPath>
                    <rect
                        x={ball.x - BALL_RADIUS}
                        y={ball.y - BALL_RADIUS * 0.55}
                        width={BALL_RADIUS * 2}
                        height={BALL_RADIUS * 1.1}
                        fill={ballColor(ball.id)}
                        clipPath={`url(#${clip}-${ball.id})`}
                    />
                </>
            )}
            {ball.id === 8 && <circle cx={ball.x} cy={ball.y} r={BALL_RADIUS * 0.45} fill={palette.text.primary} />}
        </g>
    )
}

type FeltMode = 'aim' | 'place'

function Felt({
    balls,
    aim,
    mode,
    called,
    kitchen,
    blocked,
    onPoint
}: {
    balls: readonly Ball[]
    /** Os caminhos previstos, quando é a vez de quem olha */
    aim: Prediction | null
    /** O que o toque faz: mira a partir da branca ou põe a branca (`null`: nada) */
    mode: FeltMode | null
    /** A caçapa cantada para a bola 8 */
    called: number | null
    /** A abertura: mostra a linha de saída */
    kitchen: boolean
    /** A branca está num ponto onde não cabe */
    blocked: boolean
    onPoint: (x: number, y: number) => void
}): ReactElement {
    const { palette } = useTheme()
    const clip = useId().replace(/:/g, '')
    const onTable = balls.filter(ball => !ball.pocketed)
    const width = TABLE_WIDTH + RAIL * 2
    const height = TABLE_HEIGHT + RAIL * 2

    const point = (event: PointerEvent<SVGSVGElement>): void => {
        if (!mode) return
        const box = event.currentTarget.getBoundingClientRect()
        onPoint(((event.clientX - box.left) / box.width) * width - RAIL, ((event.clientY - box.top) / box.height) * height - RAIL)
    }

    return (
        <Box
            component="svg"
            viewBox={`${-RAIL} ${-RAIL} ${width} ${height}`}
            role="img"
            aria-label={`Mesa de sinuca: ${onTable.some(ball => ball.id === 0) ? 'a branca e ' : ''}${onTable.filter(ball => ball.id !== 0).length} bolas`}
            onPointerDown={(event: PointerEvent<SVGSVGElement>) => {
                event.currentTarget.setPointerCapture(event.pointerId)
                point(event)
            }}
            onPointerMove={(event: PointerEvent<SVGSVGElement>) => {
                if (event.buttons) point(event)
            }}
            sx={{ display: 'block', width: '100%', height: 'auto', touchAction: mode ? 'none' : 'auto', cursor: mode ? 'crosshair' : 'default' }}
        >
            <rect x={-RAIL} y={-RAIL} width={width} height={height} rx={4} fill={palette.divider} />
            <rect width={TABLE_WIDTH} height={TABLE_HEIGHT} fill={palette.background.paper} />
            {kitchen && <line data-kitchen x1={HEAD_STRING} x2={HEAD_STRING} y1={0} y2={TABLE_HEIGHT} stroke={palette.text.disabled} strokeWidth={0.4} strokeDasharray="2 2" />}
            {POCKETS.map(([x, y], index) => (
                <circle
                    key={`${x}-${y}`}
                    data-pocket={index}
                    data-called={called === index || undefined}
                    cx={x}
                    cy={y}
                    r={POCKET_RADIUS}
                    fill={palette.background.default}
                    stroke={called === index ? palette.primary.main : palette.text.disabled}
                    strokeWidth={called === index ? 1.4 : 0.6}
                />
            ))}
            {aim && !blocked && (
                <>
                    <Trail name="cue" path={aim.cue} color={palette.text.primary} />
                    <Trail name="after" path={aim.after} color={palette.text.primary} />
                    {aim.target && <Trail name="target" path={aim.target.path} color={palette.primary.main} />}
                </>
            )}
            {onTable.map(ball => (
                <BallShape key={ball.id} ball={ball} clip={clip} />
            ))}
            {blocked &&
                onTable
                    .filter(ball => ball.id === 0)
                    .map(ball => <circle key="blocked" data-blocked cx={ball.x} cy={ball.y} r={BALL_RADIUS + 0.8} fill="none" stroke={palette.error.main} strokeWidth={0.7} />)}
        </Box>
    )
}

/** Uma bola do grupo na lista: lisa preenchida, listrada com borda colorida */
function BallChip({ id }: { id: number }): ReactElement {
    const { palette } = useTheme()
    const stripe = id > 8
    return (
        <Box
            component="span"
            data-chip={id}
            sx={{
                width: 24,
                height: 24,
                borderRadius: '50%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: 12,
                fontWeight: 700,
                bgcolor: stripe ? poolBall.cue : ballColor(id),
                border: `3px solid ${id === 8 ? palette.text.secondary : ballColor(id)}`,
                color: id === 8 ? palette.text.secondary : palette.background.default
            }}
        >
            {id}
        </Box>
    )
}

/** As bolas que ainda faltam a cada equipe */
function GroupTray({ table }: { table: PoolTable }): ReactElement {
    return (
        <Stack spacing={0.75}>
            {[0, 1].map(team => {
                const group = table.groups[team] as PoolGroup | null
                const left = group ? table.balls.filter(ball => !ball.pocketed && (group === 'solids' ? ball.id >= 1 && ball.id <= 7 : ball.id >= 9)).map(ball => ball.id) : []
                const done = group !== null && remainingOf(table.balls, group) === 0
                return (
                    <Stack key={team} direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
                        <Typography variant="body2" color="text.secondary" sx={{ minWidth: 96 }}>
                            {`${teamSeats(table, team).map(seat => seat.name).join(' e ')}: ${group ? POOL_GROUP_LABEL[group] : 'mesa aberta'}`}
                        </Typography>
                        {done ? <BallChip id={8} /> : left.map(id => <BallChip key={id} id={id} />)}
                    </Stack>
                )
            })}
        </Stack>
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

/** O nome das seis caçapas, na ordem de `POCKETS` */
const POCKET_NAMES = ['Sup. esq.', 'Sup. meio', 'Sup. dir.', 'Inf. esq.', 'Inf. meio', 'Inf. dir.']

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max)

function PoolTableView({ table, userId, isGM, busy, send, onNewMatch }: PoolViewProps): ReactElement {
    const [degrees, setDegrees] = useState(0)
    // a abertura pede a força toda; as outras tacadas começam em 60%
    const [power, setPower] = useState(table.breaking ? 100 : 60)
    const [mode, setMode] = useState<FeltMode>('aim')
    // a branca posta e a caçapa cantada valem só para a mesa em que foram escolhidas
    const [chosen, setChosen] = useState<{ version: number; spot: { x: number; y: number } | null; pocket: number | null }>({
        version: table.version,
        spot: null,
        pocket: null
    })
    const rolling = useShotReplay(table)
    const playing = table.status === 'playing'
    const aiming = playing && table.turnId === userId && !rolling
    const mine = table.seats.find(seat => seat.id === userId)
    const fresh = chosen.version === table.version ? chosen : { version: table.version, spot: null, pocket: null }
    const hand = aiming ? table.ballInHand : null
    const spot = hand ? fresh.spot : null
    const needsPocket = aiming && targetOf(table, userId) === 'eight'
    const angle = (degrees * Math.PI) / 180
    const balls = useMemo(
        () => (spot ? table.balls.map(ball => (ball.id === 0 ? { ...ball, ...spot, pocketed: false } : ball)) : table.balls),
        [table.balls, spot]
    )
    const blocked = Boolean(hand && spot && !canPlaceCue(table.balls, spot, hand === 'kitchen'))
    // a mesma conta que o servidor fará com este ângulo e esta força
    const guess = useMemo(() => (aiming ? predictShot(balls, angle, power / 100, table.breaking ? BREAK_SPEED : undefined) : null), [aiming, balls, angle, power, table.breaking])

    const point = (x: number, y: number): void => {
        if (mode === 'place' && hand) {
            const next = { x: clamp(x, BALL_RADIUS, hand === 'kitchen' ? HEAD_STRING : TABLE_WIDTH - BALL_RADIUS), y: clamp(y, BALL_RADIUS, TABLE_HEIGHT - BALL_RADIUS) }
            setChosen({ ...fresh, spot: next })
            return
        }
        const cue = balls.find(ball => ball.id === 0 && !ball.pocketed)
        if (!cue) return
        const turn = (Math.atan2(y - cue.y, x - cue.x) * 180) / Math.PI
        setDegrees(Math.round(((turn + 360) % 360) * 10) / 10)
    }
    const shoot = (): void => {
        send({
            type: 'move',
            matchId: table.id,
            version: table.version,
            move: {
                type: 'shoot',
                angle,
                power: power / 100,
                ...(spot ? { cue: spot } : {}),
                ...(needsPocket && fresh.pocket !== null ? { pocket: fresh.pocket } : {})
            }
        })
    }

    return (
        <Stack spacing={1.5}>
            <Headline title={tableHeadline(table, userId)} subtitle={poolScoreboard(table) ?? poolHint(table, userId)} />

            <Panel title={rolling ? 'As bolas estão rolando' : (lastPoolSentence(table) ?? (aiming ? 'Toque na mesa para mirar' : 'Aguardando a tacada'))}>
                <Stack spacing={1}>
                    <Felt
                        balls={rolling ?? balls}
                        aim={guess}
                        mode={aiming ? (hand ? mode : 'aim') : null}
                        called={needsPocket ? fresh.pocket : null}
                        kitchen={table.breaking && playing}
                        blocked={blocked}
                        onPoint={point}
                    />
                    <GroupTray table={table} />
                    {aiming && (
                        <>
                            {hand && (
                                <ToggleButtonGroup
                                    exclusive
                                    size="small"
                                    aria-label="O que o toque na mesa faz"
                                    value={mode}
                                    onChange={(_, value: FeltMode | null) => {
                                        if (value) setMode(value)
                                    }}
                                >
                                    <ToggleButton value="aim" sx={{ minHeight: 44 }}>
                                        Mirar
                                    </ToggleButton>
                                    <ToggleButton value="place" sx={{ minHeight: 44 }}>
                                        {hand === 'kitchen' ? 'Pôr a branca (atrás da linha)' : 'Pôr a branca (bola na mão)'}
                                    </ToggleButton>
                                </ToggleButtonGroup>
                            )}
                            {blocked && (
                                <Typography role="alert" variant="body2" color="error.light">
                                    A branca não cabe nesse ponto: fique longe das caçapas e das outras bolas.
                                </Typography>
                            )}
                            {needsPocket && (
                                <Stack spacing={0.5}>
                                    <Typography variant="body2" color="text.secondary">
                                        Cante a caçapa da bola 8
                                    </Typography>
                                    <ToggleButtonGroup
                                        exclusive
                                        size="small"
                                        aria-label="Caçapa da bola 8"
                                        value={fresh.pocket}
                                        onChange={(_, value: number | null) => {
                                            setChosen({ ...fresh, pocket: value })
                                        }}
                                        sx={{ flexWrap: 'wrap' }}
                                    >
                                        {POCKET_NAMES.map((name, index) => (
                                            <ToggleButton key={name} value={index} sx={{ minHeight: 44 }}>
                                                {name}
                                            </ToggleButton>
                                        ))}
                                    </ToggleButtonGroup>
                                </Stack>
                            )}
                            <AimSlider name="Mira" label="Mira em graus" shown={`${degrees}°`} value={degrees} min={0} max={359.5} step={0.5} onChange={setDegrees} />
                            <AimSlider name="Força" label="Força em %" shown={`${power}%`} value={power} min={POOL_MIN_POWER * 100} max={100} step={1} onChange={setPower} />
                            <Button
                                variant="contained"
                                disabled={busy || blocked || (needsPocket && fresh.pocket === null)}
                                sx={{ alignSelf: 'flex-end', minHeight: 44 }}
                                onClick={shoot}
                            >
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

/** Uma mesa gravada antes do 8 Ball Pool (sete bolas, com pontos) não tem grupos: a tela não a desenha, só deixa abrir outra */
export default function PoolView(props: PoolViewProps): ReactElement {
    if (Array.isArray(props.table.groups)) return <PoolTableView {...props} />
    return (
        <Stack spacing={1.5} alignItems="flex-start">
            <Typography>Esta mesa foi aberta com as regras antigas da sinuca e não pode continuar.</Typography>
            {props.isGM ? (
                <Button variant="contained" sx={{ minHeight: 44 }} onClick={props.onNewMatch}>
                    Abrir outra mesa
                </Button>
            ) : (
                <Typography color="text.secondary">Peça ao mestre para abrir outra.</Typography>
            )}
        </Stack>
    )
}
