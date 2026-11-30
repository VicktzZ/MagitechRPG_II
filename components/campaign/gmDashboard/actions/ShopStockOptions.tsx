'use client'

import { Box, FormControlLabel, Switch, TextField, Typography } from '@mui/material'
import { allocateByWeight } from '@utils/shop'
import type { ReactElement } from 'react'
import type { ShopConfig } from './types'

interface ShopStockOptionsProps {
    config: ShopConfig
    onChange: (change: Partial<ShopConfig>) => void
}

/** Como o estoque é montado e consumido: a proporção entre os tipos escolhidos (com 2 ou mais) e se o que é comprado esgota */
export default function ShopStockOptions({ config, onChange }: ShopStockOptionsProps): ReactElement {
    const weights = config.typeWeights ?? {}
    const preview = allocateByWeight(config.itemCount, config.types, weights)

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {config.types.length > 1 && (
                <Box>
                    <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                        Proporção entre os tipos
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        Em partes: 2 e 1 dão o dobro de itens ao primeiro. 0 deixa o tipo de fora. Se um tipo não tiver itens
                        suficientes com os filtros escolhidos, a loja fica com menos itens.
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
                        {config.types.map(type => (
                            <TextField
                                key={type}
                                size="small"
                                type="number"
                                label={type}
                                inputProps={{ min: 0, max: 100, 'aria-label': `Partes de ${type}` }}
                                value={weights[type] ?? 1}
                                onChange={event => {
                                    const part = Math.min(100, Math.max(0, Math.floor(Number(event.target.value) || 0)))
                                    onChange({ typeWeights: { ...weights, [type]: part } })
                                }}
                                helperText={`${preview[type]} ${preview[type] === 1 ? 'item' : 'itens'}`}
                                sx={{ width: 130 }}
                            />
                        ))}
                    </Box>
                </Box>
            )}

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
        </Box>
    )
}
