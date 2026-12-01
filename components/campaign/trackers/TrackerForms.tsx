'use client'

import { Add, Delete } from '@mui/icons-material'
import { Box, Button, FormControlLabel, IconButton, MenuItem, Switch, TextField, Typography } from '@mui/material'
import { REDUCIBLE_STATS } from '@utils/tempReductions'
import {
    BAR_COLORS,
    DECAY_UNIT_LABEL,
    type BarColor,
    type CampaignBar,
    type CampaignStatus,
    type CampaignTrackers,
    type DecayUnit
} from '@utils/trackers'
import { useState, type ReactElement, type ReactNode } from 'react'

const COLOR_LABEL: Record<BarColor, string> = {
    amber: 'Âmbar',
    cyan: 'Ciano',
    success: 'Verde',
    danger: 'Vermelho',
    warning: 'Laranja'
}

const row = { display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' } as const
const num = (value: string): number => Math.max(0, Math.floor(Number(value) || 0))

function NumberField(props: { label: string; value: string; onChange: (value: string) => void }): ReactElement {
    return (
        <TextField
            size="small"
            type="number"
            label={props.label}
            value={props.value}
            inputProps={{ min: 0 }}
            onChange={event => {
                props.onChange(event.target.value)
            }}
            sx={{ width: 140 }}
        />
    )
}

function Select<T extends string>(props: {
    label: string
    value: T | ''
    options: ReadonlyArray<{ value: T; label: string }>
    onChange: (value: T) => void
    width?: number
}): ReactElement {
    return (
        <TextField
            select
            size="small"
            label={props.label}
            value={props.value}
            onChange={event => {
                props.onChange(event.target.value as T)
            }}
            sx={{ minWidth: props.width ?? 160 }}
        >
            {props.options.map(option => (
                <MenuItem key={option.value} value={option.value}>
                    {option.label}
                </MenuItem>
            ))}
        </TextField>
    )
}

function FormShell(props: {
    title: string
    canSave: boolean
    onSave: () => void
    onCancel: () => void
    children: ReactNode
}): ReactElement {
    return (
        <Box
            sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 2, display: 'flex', flexDirection: 'column', gap: 2 }}
        >
            <Typography variant="subtitle2" fontWeight={600}>
                {props.title}
            </Typography>
            {props.children}
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                <Button color="secondary" onClick={props.onCancel}>
                    Cancelar
                </Button>
                <Button variant="contained" disabled={!props.canSave} onClick={props.onSave}>
                    Salvar
                </Button>
            </Box>
        </Box>
    )
}

export function BarForm({
    bar,
    statuses,
    onSave,
    onCancel
}: {
    bar: CampaignBar | null
    statuses: CampaignStatus[]
    onSave: (bar: Record<string, unknown>) => void
    onCancel: () => void
}): ReactElement {
    const [name, setName] = useState(bar?.name ?? '')
    const [max, setMax] = useState(String(bar?.max ?? 100))
    const [barColor, setBarColor] = useState<BarColor>(bar?.color ?? 'amber')
    const [decaying, setDecaying] = useState(bar?.decay.active ?? false)
    const [amount, setAmount] = useState(String(bar?.decay.amount ?? 1))
    const [every, setEvery] = useState(String(bar?.decay.every ?? 1))
    const [unit, setUnit] = useState<DecayUnit>(bar?.decay.unit ?? 'minute')
    const [rules, setRules] = useState(
        () => bar?.rules.map(rule => ({ below: String(rule.below), statusId: rule.statusId })) ?? []
    )
    const patchRule = (index: number, change: Partial<{ below: string; statusId: string }>): void => {
        setRules(current => current.map((rule, position) => (position === index ? { ...rule, ...change } : rule)))
    }

    return (
        <FormShell
            title={bar ? `Editar ${bar.name}` : 'Nova barra'}
            canSave={name.trim() !== '' && num(max) > 0 && rules.every(rule => rule.statusId !== '')}
            onCancel={onCancel}
            onSave={() => {
                onSave({
                    id: bar?.id,
                    name,
                    max: num(max),
                    color: barColor,
                    decay: { active: decaying, amount: num(amount), every: num(every), unit },
                    rules: rules.map(rule => ({ below: num(rule.below), statusId: rule.statusId }))
                })
            }}
        >
            <Box sx={row}>
                <TextField
                    size="small"
                    label="Nome"
                    value={name}
                    inputProps={{ maxLength: 40 }}
                    onChange={event => {
                        setName(event.target.value)
                    }}
                />
                <NumberField label="Máximo" value={max} onChange={setMax} />
                <Select
                    label="Cor"
                    value={barColor}
                    onChange={setBarColor}
                    options={BAR_COLORS.map(value => ({ value, label: COLOR_LABEL[value] }))}
                />
            </Box>

            <Box>
                <FormControlLabel
                    control={
                        <Switch
                            checked={decaying}
                            onChange={event => {
                                setDecaying(event.target.checked)
                            }}
                        />
                    }
                    label="Cai com o tempo"
                />
                <Box sx={row}>
                    <NumberField label="Quanto cai" value={amount} onChange={setAmount} />
                    <NumberField label="A cada" value={every} onChange={setEvery} />
                    <Select
                        label="Unidade"
                        value={unit}
                        onChange={setUnit}
                        options={(Object.keys(DECAY_UNIT_LABEL) as DecayUnit[]).map(value => ({
                            value,
                            label: DECAY_UNIT_LABEL[value]
                        }))}
                    />
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    O tempo é o do relógio: continua contando com a campanha fechada. Desligue ao fim da sessão. Intervalo
                    mínimo de 10 segundos.
                </Typography>
            </Box>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Typography variant="body2" fontWeight={600}>
                    Status automáticos
                </Typography>
                {statuses.length === 0 && (
                    <Typography variant="body2" color="text.secondary">
                        Crie um status na aba Status para ligá-lo a esta barra.
                    </Typography>
                )}
                {rules.map((rule, index) => (
                    <Box key={index} sx={row}>
                        <NumberField
                            label="Abaixo de"
                            value={rule.below}
                            onChange={below => {
                                patchRule(index, { below })
                            }}
                        />
                        <Select
                            label="Ganha o status"
                            value={rule.statusId}
                            onChange={statusId => {
                                patchRule(index, { statusId })
                            }}
                            options={statuses.map(status => ({ value: status.id, label: status.name }))}
                            width={200}
                        />
                        <IconButton
                            aria-label="Tirar regra"
                            onClick={() => {
                                setRules(current => current.filter((_, position) => position !== index))
                            }}
                        >
                            <Delete fontSize="small" />
                        </IconButton>
                    </Box>
                ))}
                {statuses.length > 0 && (
                    <Button
                        size="small"
                        startIcon={<Add />}
                        sx={{ alignSelf: 'flex-start' }}
                        onClick={() => {
                            setRules(current => [
                                ...current,
                                { below: String(Math.ceil(num(max) / 2)), statusId: statuses[0]!.id }
                            ])
                        }}
                    >
                        Nova regra
                    </Button>
                )}
            </Box>
        </FormShell>
    )
}

const toTexts = (map: Record<string, number | undefined>): Record<string, string> =>
    Object.fromEntries(Object.entries(map).map(([key, value]) => [key, String(value)]))
/** Campo vazio ou zero não é penalidade */
const toAmounts = (map: Record<string, string>): Record<string, number> =>
    Object.fromEntries(
        Object.entries(map)
            .map(([key, value]) => [key, num(value)] as const)
            .filter(([, value]) => value > 0)
    )

export function StatusForm({
    status,
    trackers,
    expertiseNames,
    onSave,
    onCancel
}: {
    status: CampaignStatus | null
    trackers: CampaignTrackers
    expertiseNames: string[]
    onSave: (status: Record<string, unknown>) => void
    onCancel: () => void
}): ReactElement {
    const [name, setName] = useState(status?.name ?? '')
    const [description, setDescription] = useState(status?.description ?? '')
    const [stats, setStats] = useState(() => toTexts(status?.penalties.stats ?? {}))
    const [bars, setBars] = useState(() => toTexts(status?.penalties.bars ?? {}))
    const [expertises, setExpertises] = useState(() => toTexts(status?.penalties.expertises ?? {}))

    return (
        <FormShell
            title={status ? `Editar ${status.name}` : 'Novo status'}
            canSave={name.trim() !== ''}
            onCancel={onCancel}
            onSave={() => {
                onSave({
                    id: status?.id,
                    name,
                    description,
                    penalties: { stats: toAmounts(stats), bars: toAmounts(bars), expertises: toAmounts(expertises) }
                })
            }}
        >
            <TextField
                size="small"
                label="Nome"
                value={name}
                inputProps={{ maxLength: 40 }}
                onChange={event => {
                    setName(event.target.value)
                }}
            />
            <TextField
                size="small"
                label="Descrição (opcional)"
                value={description}
                multiline
                inputProps={{ maxLength: 300 }}
                onChange={event => {
                    setDescription(event.target.value)
                }}
            />

            <Typography variant="body2" color="text.secondary">
                Quanto o status tira enquanto estiver ativo. Vazio não tira nada; ao sair, o que ele tirou volta.
            </Typography>
            <Box sx={row}>
                {REDUCIBLE_STATS.map(stat => (
                    <NumberField
                        key={stat.key}
                        label={stat.label}
                        value={stats[stat.key] ?? ''}
                        onChange={value => {
                            setStats(current => ({ ...current, [stat.key]: value }))
                        }}
                    />
                ))}
                {trackers.bars.map(bar => (
                    <NumberField
                        key={bar.id}
                        label={`${bar.name} (máx.)`}
                        value={bars[bar.id] ?? ''}
                        onChange={value => {
                            setBars(current => ({ ...current, [bar.id]: value }))
                        }}
                    />
                ))}
            </Box>

            <Box sx={row}>
                {Object.entries(expertises).map(([expertise, value]) => (
                    <Box key={expertise} sx={{ display: 'flex', alignItems: 'center' }}>
                        <NumberField
                            label={expertise}
                            value={value}
                            onChange={next => {
                                setExpertises(current => ({ ...current, [expertise]: next }))
                            }}
                        />
                        <IconButton
                            size="small"
                            aria-label={`Tirar penalidade em ${expertise}`}
                            onClick={() => {
                                setExpertises(current =>
                                    Object.fromEntries(Object.entries(current).filter(([key]) => key !== expertise))
                                )
                            }}
                        >
                            <Delete fontSize="small" />
                        </IconButton>
                    </Box>
                ))}
                <Select
                    label="Reduzir perícia"
                    value=""
                    onChange={expertise => {
                        setExpertises(current => ({ ...current, [expertise]: '1' }))
                    }}
                    options={expertiseNames
                        .filter(expertise => !(expertise in expertises))
                        .map(value => ({ value, label: value }))}
                    width={200}
                />
            </Box>
        </FormShell>
    )
}
