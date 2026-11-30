'use client'

import { Box, FormControlLabel, Radio, RadioGroup, Switch, TextField, Typography } from '@mui/material'
import { allocateByWeight, manualStock, MAX_SHOP_ITEMS } from '@utils/shop'
import type { ReactElement } from 'react'
import type { ShopConfig } from './types'

interface ShopStockOptionsProps {
    config: ShopConfig
    onChange: (change: Partial<ShopConfig>) => void
}

/**
 * Como o estoque é montado e consumido: quantos itens de cada tipo escolhido (por proporção, com 2 ou mais, ou à mão) e se o
 * que é comprado esgota
 */
export default function ShopStockOptions({ config, onChange }: ShopStockOptionsProps): ReactElement {
    const weights = config.typeWeights ?? {}
    const manual = Boolean(config.manualCounts) && config.types.length > 0
    const preview = allocateByWeight(config.itemCount, config.types, weights)
    const { itemCount: total, typeWeights: counts } = manualStock(config.types, weights)
    const invalidTotal = total < 1 || total > MAX_SHOP_ITEMS

    // Ao trocar de modo a loja continua com a mesma divisão
    const setManual = (next: boolean): void => {
        if (next) onChange({ manualCounts: true, typeWeights: { ...weights, ...preview } })
        else onChange({ manualCounts: false, itemCount: Math.min(MAX_SHOP_ITEMS, Math.max(1, total)) })
    }

    const shortageNote =
        '0 deixa o tipo de fora. Se um tipo não tiver itens suficientes com os filtros escolhidos, a loja fica com menos itens.'
    let help = 'Com um tipo só, todos os itens são dele.'
    if (config.types.length === 0) help = 'Escolha os tipos de itens acima para dividir a loja entre eles.'
    else if (manual)
        help = `Total: ${total} ${total === 1 ? 'item' : 'itens'} (de 1 a ${MAX_SHOP_ITEMS}). ${shortageNote}`
    else if (config.types.length > 1) help = `Em partes: 2 e 1 dão o dobro de itens ao primeiro. ${shortageNote}`

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box>
                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                    Itens de cada tipo
                </Typography>
                <RadioGroup
                    row
                    aria-label="Como dividir os itens entre os tipos"
                    value={manual ? 'manual' : 'proportion'}
                    onChange={event => {
                        setManual(event.target.value === 'manual')
                    }}
                >
                    <FormControlLabel value="proportion" control={<Radio size="small" />} label="Por proporção" />
                    <FormControlLabel
                        value="manual"
                        disabled={config.types.length === 0}
                        control={<Radio size="small" />}
                        label="Quantidade manual"
                    />
                </RadioGroup>
                <Typography
                    variant="body2"
                    color={manual && invalidTotal ? 'error.light' : 'text.secondary'}
                    sx={{ mb: 1 }}
                >
                    {help}
                </Typography>
                {(manual || config.types.length > 1) && (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
                        {config.types.map(type => (
                            <TextField
                                key={type}
                                size="small"
                                type="number"
                                label={type}
                                inputProps={{
                                    min: 0,
                                    max: manual ? MAX_SHOP_ITEMS : 100,
                                    'aria-label': manual ? `Quantidade de ${type}` : `Partes de ${type}`
                                }}
                                value={manual ? counts[type] : weights[type] ?? 1}
                                onChange={event => {
                                    const typed = Math.floor(Number(event.target.value) || 0)
                                    const value = Math.min(manual ? MAX_SHOP_ITEMS : 100, Math.max(0, typed))
                                    onChange({ typeWeights: { ...weights, [type]: value } })
                                }}
                                helperText={
                                    manual ? undefined : `${preview[type]} ${preview[type] === 1 ? 'item' : 'itens'}`
                                }
                                sx={{ width: 130 }}
                            />
                        ))}
                    </Box>
                )}
            </Box>

            <Box>
                <FormControlLabel
                    control={
                        <Switch
                            checked={config.depletes !== false}
                            onChange={event => {
                                onChange({ depletes: event.target.checked })
                            }}
                        />
                    }
                    label="O item comprado esgota"
                />
                <Typography variant="body2" color="text.secondary">
                    {config.depletes !== false
                        ? 'Todos veem a mesma loja; o que um compra some para os outros.'
                        : 'Todos veem a mesma loja, e ela não muda quando alguém compra.'}
                </Typography>
            </Box>

            <Box>
                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                    Armas e armaduras com acessórios
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    A chance de cada arma ou armadura vir com 1 a 3 acessórios, que somam ao preço. 0 desliga.
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
                    <TextField
                        size="small"
                        type="number"
                        label="Chance (%)"
                        inputProps={{ min: 0, max: 100, step: 5 }}
                        value={config.accessoryChance ?? 0}
                        onChange={event => {
                            const chance = Math.min(100, Math.max(0, Math.floor(Number(event.target.value) || 0)))
                            onChange({ accessoryChance: chance })
                        }}
                        sx={{ width: 130 }}
                    />
                    <TextField
                        size="small"
                        type="number"
                        label="Preço dos acessórios (x)"
                        inputProps={{ min: 0.1, max: 100, step: 0.1 }}
                        value={config.accessoryMultiplier ?? 1}
                        onChange={event => {
                            const factor = Math.min(100, Math.max(0, Number(event.target.value) || 0))
                            onChange({ accessoryMultiplier: factor })
                        }}
                        sx={{ width: 200 }}
                    />
                </Box>
            </Box>
        </Box>
    )
}
