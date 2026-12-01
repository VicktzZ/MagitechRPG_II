'use client'

import { Add, Delete } from '@mui/icons-material'
import { Box, Button, FormControlLabel, IconButton, MenuItem, Switch, TextField, Typography } from '@mui/material'
import { REDUCIBLE_STATS } from '@utils/tempReductions'
import {
    barColor,
    DECAY_UNIT_LABEL,
    type CampaignBar,
    type CampaignStatus,
    type CampaignTrackers,
    type DecayMode,
    type DecayUnit
} from '@utils/trackers'
import { useState, type ReactElement, type ReactNode } from 'react'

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
    const [hex, setHex] = useState(() => barColor(bar?.color))
    const [decaying, setDecaying] = useState(bar?.decay.active ?? false)
    const [amount, setAmount] = useState(String(bar?.decay.amount ?? 1))
    const [every, setEvery] = useState(String(bar?.decay.every ?? 1))
    const [unit, setUnit] = useState<DecayUnit>(bar?.decay.unit ?? 'minute')
    const [rules, setRules] = useState(
        () =>
            bar?.rules.map(rule => ({
                below: String(rule.below),
                percent: Boolean(rule.percent),
                statusId: rule.statusId
            })) ?? []
    )
    const patchRule = (index: number, change: Partial<{ below: string; percent: boolean; statusId: string }>): void => {
        setRules(current => current.map((rule, position) => (position === index ? { ...rule, ...change } : rule)))
    }

    return (
        <FormShell
            title={bar ? `Editar ${bar.name}` : 'Nova barra'}
            canSave={
                name.trim() !== '' &&
                num(max) > 0 &&
                rules.every(
                    rule => rule.statusId !== '' && (!rule.percent || (num(rule.below) >= 1 && num(rule.below) <= 100))
                )
            }
            onCancel={onCancel}
            onSave={() => {
                onSave({
                    id: bar?.id,
                    name,
                    max: num(max),
                    color: hex,
                    decay: { active: decaying, amount: num(amount), every: num(every), unit },
                    rules: rules.map(rule => ({
                        below: num(rule.below),
                        percent: rule.percent,
                        statusId: rule.statusId
                    }))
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
                <TextField
                    type="color"
                    size="small"
                    label="Cor"
                    value={hex}
                    onChange={event => {
                        setHex(event.target.value)
                    }}
                    sx={{ width: 100 }}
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
                <Typography variant="body2" color="text.secondary">
                    Nesta barra vale só o limite mais baixo atingido: ele toma o lugar do anterior, que volta quando a barra
                    sobe. Status de barras diferentes se somam.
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
                            label="Unidade"
                            value={rule.percent ? 'percent' : 'flat'}
                            onChange={unit => {
                                patchRule(index, { percent: unit === 'percent' })
                            }}
                            options={[
                                { value: 'flat', label: 'pontos' },
                                { value: 'percent', label: '% do máximo' }
                            ]}
                            width={130}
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
                                { below: '50', percent: true, statusId: statuses[0]!.id }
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

type Unit = 'flat' | 'percent'
/** Uma penalidade em um máximo: quanto, em pontos ou em porcentagem */
type Cut = { value: string; unit: Unit }

const toCuts = (flat: Record<string, number | undefined> = {}, percent: Record<string, number | undefined> = {}): Record<string, Cut> => ({
    ...Object.fromEntries(Object.entries(flat).map(([key, value]) => [key, { value: String(value), unit: 'flat' as const }])),
    ...Object.fromEntries(Object.entries(percent).map(([key, value]) => [key, { value: String(value), unit: 'percent' as const }]))
})
const fromCuts = (cuts: Record<string, Cut>, unit: Unit): Record<string, number> =>
    toAmounts(
        Object.fromEntries(
            Object.entries(cuts)
                .filter(([, cut]) => cut.unit === unit)
                .map(([key, cut]) => [key, cut.value])
        )
    )

function CutField({ label, cut, onChange }: { label: string; cut?: Cut; onChange: (cut: Cut) => void }): ReactElement {
    const current = cut ?? { value: '', unit: 'flat' as const }
    return (
        <Box sx={{ display: 'flex', gap: 0.5 }}>
            <NumberField
                label={label}
                value={current.value}
                onChange={value => {
                    onChange({ ...current, value })
                }}
            />
            <TextField
                select
                size="small"
                value={current.unit}
                inputProps={{ 'aria-label': `Unidade de ${label}` }}
                onChange={event => {
                    onChange({ ...current, unit: event.target.value as Unit })
                }}
                sx={{ width: 92 }}
            >
                <MenuItem value="flat">pontos</MenuItem>
                <MenuItem value="percent">%</MenuItem>
            </TextField>
        </Box>
    )
}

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
    const [stats, setStats] = useState(() => toCuts(status?.penalties.stats, status?.penalties.percent?.stats))
    const [bars, setBars] = useState(() => toCuts(status?.penalties.bars, status?.penalties.percent?.bars))
    const [decay, setDecay] = useState<Record<string, { factor: string; mode: DecayMode }>>(() =>
        Object.fromEntries(
            Object.entries(status?.decay ?? {}).map(([barId, effect]) => [
                barId,
                { factor: String(effect.factor), mode: effect.mode }
            ])
        )
    )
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
                    penalties: {
                        stats: fromCuts(stats, 'flat'),
                        bars: fromCuts(bars, 'flat'),
                        percent: { stats: fromCuts(stats, 'percent'), bars: fromCuts(bars, 'percent') },
                        expertises: toAmounts(expertises)
                    },
                    // vazio é "não mexe"; o resto o servidor confere
                    decay: Object.fromEntries(
                        Object.entries(decay)
                            .filter(([, effect]) => effect.factor.trim() !== '')
                            .map(([barId, effect]) => [
                                barId,
                                { factor: Number(effect.factor.replace(',', '.')), mode: effect.mode }
                            ])
                    )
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
                    <CutField
                        key={stat.key}
                        label={stat.label}
                        cut={stats[stat.key]}
                        onChange={cut => {
                            setStats(current => ({ ...current, [stat.key]: cut }))
                        }}
                    />
                ))}
                {trackers.bars.map(bar => (
                    <CutField
                        key={bar.id}
                        label={`${bar.name} (máx.)`}
                        cut={bars[bar.id]}
                        onChange={cut => {
                            setBars(current => ({ ...current, [bar.id]: cut }))
                        }}
                    />
                ))}
            </Box>

            {trackers.bars.length > 0 && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <Typography variant="body2" fontWeight={600}>
                        Queda das barras enquanto o status vale
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        2 dobra, 3 triplica, 0,5 corta pela metade. Vários status na mesma barra multiplicam entre si (2x e 3x
                        dão 6x). Só vale em barra que está caindo.
                    </Typography>
                    {trackers.bars.map(bar => {
                        const effect = decay[bar.id] ?? { factor: '', mode: 'speed' as const }
                        return (
                            <Box key={bar.id} sx={row}>
                                <TextField
                                    size="small"
                                    label={`${bar.name}: multiplicar por`}
                                    value={effect.factor}
                                    inputProps={{ inputMode: 'decimal' }}
                                    onChange={event => {
                                        setDecay(current => ({
                                            ...current,
                                            [bar.id]: { ...effect, factor: event.target.value }
                                        }))
                                    }}
                                    sx={{ width: 220 }}
                                />
                                <Select
                                    label="O que multiplicar"
                                    value={effect.mode}
                                    onChange={mode => {
                                        setDecay(current => ({ ...current, [bar.id]: { ...effect, mode } }))
                                    }}
                                    options={[
                                        { value: 'speed', label: 'a velocidade' },
                                        { value: 'amount', label: 'as unidades' }
                                    ]}
                                />
                            </Box>
                        )
                    })}
                </Box>
            )}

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
