'use client'

import { useCampaignContext } from '@contexts'
import { useTrackerActions } from '@hooks/useTrackers'
import { Add, Remove } from '@mui/icons-material'
import { Box, Chip, IconButton, LinearProgress, TextField, Tooltip, Typography } from '@mui/material'
import { color, font } from '@themes/tokens'
import { barMaxFor, describePenalties, readTrackers, sumPenalties, type CampaignBar } from '@utils/trackers'
import { useState, type ReactElement } from 'react'

function BarRow({
    bar,
    value,
    max,
    onAdjust
}: {
    bar: CampaignBar
    value: number
    max: number
    onAdjust?: (delta: number) => void
}): ReactElement {
    const [amount, setAmount] = useState('1')
    const step = Math.max(1, Math.floor(Number(amount) || 1))

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{bar.name}</Typography>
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
                        bgcolor: 'background.raised',
                        '& .MuiLinearProgress-bar': { bgcolor: color[bar.color] }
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
                    <TextField
                        variant="standard"
                        type="number"
                        value={amount}
                        onChange={event => {
                            setAmount(event.target.value)
                        }}
                        inputProps={{ min: 1, 'aria-label': `Quanto mudar em ${bar.name}` }}
                        sx={{ width: 52 }}
                    />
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
        </Box>
    )
}

/**
 * As barras e os status da campanha de um personagem. Só leitura para o jogador; com `editable` o mestre muda os valores e
 * liga ou desliga status. Sem nada para mostrar, não desenha
 */
export default function TrackerPanel({
    charsheetId,
    editable = false
}: {
    charsheetId: string
    editable?: boolean
}): ReactElement | null {
    const { campaign } = useCampaignContext()
    const send = useTrackerActions(campaign?.id ?? '')
    const trackers = readTrackers((campaign as { trackers?: unknown } | undefined)?.trackers)

    const active = trackers.active[charsheetId] ?? []
    const manual = trackers.applied[charsheetId] ?? []
    // o mestre vê todos os status para ligar; o jogador, só os que valem para ele
    const statuses = trackers.statuses.filter(status => editable || active.includes(status.id))
    if (trackers.bars.length === 0 && statuses.length === 0) return null

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {trackers.bars.map(bar => (
                <BarRow
                    key={bar.id}
                    bar={bar}
                    value={bar.values[charsheetId] ?? bar.max}
                    max={barMaxFor(trackers, bar, charsheetId)}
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
                        const penalties = describePenalties(trackers, sumPenalties(trackers, [status.id]))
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
