'use client'

import { useCampaignContext } from '@contexts'
import { useTrackerActions } from '@hooks/useTrackers'
import { Add, Remove, Visibility, VisibilityOff } from '@mui/icons-material'
import { Box, Button, Chip, IconButton, LinearProgress, Tooltip, Typography } from '@mui/material'
import { font } from '@themes/tokens'
import { barColor, barMaxFor, describePenalties, isConcealed, readTrackers, sumPenalties, visibleBars, type CampaignBar } from '@utils/trackers'
import type { ReactElement } from 'react'
import { SearchSource } from '../search/SearchProvider'
import { PLAYER_TRACKERS_ID, playerTrackerCommands } from '../search/trackerCommands'

function BarRow({
    bar,
    value,
    max,
    step,
    hidden,
    onAdjust,
    onToggleHidden
}: {
    bar: CampaignBar
    value: number
    max: number
    step: number
    /** Oculta deste jogador (só o mestre chega a ver a linha) */
    hidden: boolean
    onAdjust?: (delta: number) => void
    onToggleHidden?: () => void
}): ReactElement {
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
                        {bar.name}
                        {hidden && (
                            <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>
                                {' '}
                                (oculta do jogador)
                            </Box>
                        )}
                    </Typography>
                    <Typography sx={{ fontSize: 13, fontFamily: font.mono }}>
                        {value}/{max}
                    </Typography>
                </Box>
                <LinearProgress
                    variant="determinate"
                    aria-label={`${bar.name}: ${value} de ${max}`}
                    value={max > 0 ? Math.min(100, (value / max) * 100) : 0}
                    sx={{
                        height: 8,
                        borderRadius: 1,
                        opacity: hidden ? 0.5 : 1,
                        bgcolor: 'background.raised',
                        '& .MuiLinearProgress-bar': { bgcolor: barColor(bar.color) }
                    }}
                />
            </Box>
            {onAdjust && (
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                    <IconButton
                        size="small"
                        aria-label={`Tirar ${step} de ${bar.name}`}
                        onClick={() => {
                            onAdjust(-step)
                        }}
                    >
                        <Remove fontSize="small" />
                    </IconButton>
                    <IconButton
                        size="small"
                        aria-label={`Pôr ${step} em ${bar.name}`}
                        onClick={() => {
                            onAdjust(step)
                        }}
                    >
                        <Add fontSize="small" />
                    </IconButton>
                </Box>
            )}
            {onToggleHidden && (
                <Tooltip title={hidden ? 'Mostrar ao jogador' : 'Ocultar do jogador'} arrow>
                    <IconButton
                        size="small"
                        aria-label={`${hidden ? 'Mostrar' : 'Ocultar'} ${bar.name}`}
                        aria-pressed={hidden}
                        onClick={onToggleHidden}
                    >
                        {hidden ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                    </IconButton>
                </Tooltip>
            )}
        </Box>
    )
}

/**
 * As barras e os status da campanha de um personagem. `viewer="player"` esconde o que o mestre ocultou dele; `editable` (do
 * mestre) muda os valores pelo `step`, oculta barras e liga ou desliga status. Sem nada para mostrar, não desenha
 */
export default function TrackerPanel({
    charsheetId,
    viewer = 'player',
    editable = false,
    step = 1
}: {
    charsheetId: string
    viewer?: 'player' | 'gm'
    editable?: boolean
    step?: number
}): ReactElement | null {
    const { campaign } = useCampaignContext()
    const send = useTrackerActions(campaign?.id ?? '')
    const trackers = readTrackers((campaign as { trackers?: unknown } | undefined)?.trackers)
    const gm = viewer === 'gm' || editable

    const active = trackers.active[charsheetId] ?? []
    const manual = trackers.applied[charsheetId] ?? []
    const bars = gm ? trackers.bars : visibleBars(trackers, charsheetId)
    // o nome de uma barra oculta também não pode aparecer na descrição de um status
    const secret = gm ? [] : trackers.bars.filter(bar => !bars.includes(bar)).map(bar => bar.id)
    // o mestre vê todos os status para ligar; o jogador, só os que valem para ele
    const statuses = trackers.statuses.filter(status => editable || active.includes(status.id))
    const concealed = isConcealed(trackers, charsheetId)
    if ((!gm && concealed) || (bars.length === 0 && statuses.length === 0)) return null
    // há algo para o botão "Exibir tudo" desfazer
    const partlyHidden = trackers.bars.some(bar => bar.hiddenFrom?.includes(charsheetId))
    const conceal = (value: boolean): void => {
        void send({ type: 'setConcealed', charsheetIds: [charsheetId], concealed: value })
    }

    return (
        <Box
            id={gm ? undefined : PLAYER_TRACKERS_ID}
            sx={{ display: 'flex', flexDirection: 'column', gap: 1, scrollMarginTop: 'var(--campaign-sticky-offset)' }}
        >
            {!gm && <SearchSource source="player:trackers" build={playerTrackerCommands} />}
            {gm && concealed && (
                <Typography sx={{ fontSize: 12, color: 'warning.light' }}>
                    Barras e status ocultos deste jogador
                </Typography>
            )}
            {editable && (
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    {!concealed && (
                        <Button
                            size="small"
                            color="secondary"
                            startIcon={<VisibilityOff />}
                            onClick={() => {
                                conceal(true)
                            }}
                        >
                            Ocultar tudo
                        </Button>
                    )}
                    {(concealed || partlyHidden) && (
                        <Button
                            size="small"
                            color="secondary"
                            startIcon={<Visibility />}
                            onClick={() => {
                                conceal(false)
                            }}
                        >
                            Exibir tudo
                        </Button>
                    )}
                </Box>
            )}
            {bars.map(bar => (
                <BarRow
                    key={bar.id}
                    bar={bar}
                    value={bar.values[charsheetId] ?? bar.max}
                    max={barMaxFor(trackers, bar, charsheetId)}
                    step={step}
                    hidden={gm && (concealed || Boolean(bar.hiddenFrom?.includes(charsheetId)))}
                    onToggleHidden={
                        editable && !concealed
                            ? () => {
                                  void send({
                                      type: 'setHidden',
                                      barId: bar.id,
                                      charsheetIds: [charsheetId],
                                      hidden: !bar.hiddenFrom?.includes(charsheetId)
                                  })
                              }
                            : undefined
                    }
                    onAdjust={
                        editable
                            ? delta => {
                                  void send({ type: 'adjustValue', barId: bar.id, charsheetId, delta })
                              }
                            : undefined
                    }
                />
            ))}

            {statuses.length > 0 && (
                <Box role="group" sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }} aria-label="Status da campanha">
                    {statuses.map(status => {
                        const on = active.includes(status.id)
                        const automatic = on && !manual.includes(status.id)
                        const penalties = describePenalties(
                            trackers,
                            sumPenalties(trackers, [status.id]),
                            [status.decay],
                            secret
                        )
                        const detail = [
                            status.description,
                            penalties.join(', '),
                            automatic ? 'Ligado por uma barra baixa' : ''
                        ]
                            .filter(Boolean)
                            .join(' · ')
                        return (
                            <Tooltip key={status.id} title={detail} arrow>
                                <Chip
                                    size="small"
                                    label={automatic ? `${status.name} (automático)` : status.name}
                                    color={on ? 'warning' : 'default'}
                                    variant={on ? 'filled' : 'outlined'}
                                    aria-pressed={editable ? on : undefined}
                                    onClick={
                                        editable && !automatic
                                            ? () => {
                                                  void send({
                                                      type: 'setStatus',
                                                      charsheetId,
                                                      statusId: status.id,
                                                      on: !manual.includes(status.id)
                                                  })
                                              }
                                            : undefined
                                    }
                                />
                            </Tooltip>
                        )
                    })}
                </Box>
            )}
        </Box>
    )
}
