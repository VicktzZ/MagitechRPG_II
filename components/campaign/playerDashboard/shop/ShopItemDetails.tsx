'use client'

import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material'
import { font } from '@themes/tokens'
import { accessoryNames, findAccessory } from '@utils/accessories'
import { shopKind, shopText } from '@utils/shop'
import type { ReactElement } from 'react'
import { kindLabel, RarityMark, ShopStats, type ShopItemView } from './ShopItemCard'

interface ShopItemDetailsProps {
    item: ShopItemView
    price: string
    /** Por que não dá para comprar; `null` se dá */
    blocked: string | null
    onClose: () => void
    /** Sem comprador não há botão de comprar */
    onBuy?: () => void
}

const listOf = (value: unknown): string[] => (Array.isArray(value) ? value.map(shopText).filter(Boolean) : [])

export default function ShopItemDetails({ item, price, blocked, onClose, onBuy }: ShopItemDetailsProps): ReactElement {
    const description = shopText(item.description)
    const stages = listOf(item.data?.['stages'])
    const effects = listOf(item.data?.['effects'])
    // o que cada acessório faz, do catálogo
    const target = shopKind(item.perkType) === 'armor' ? 'armor' : 'weapon'
    const accessories = accessoryNames(item.data?.['accessories']).map(name => ({
        name,
        summary: findAccessory(target, name)?.summary ?? ''
    }))

    return (
        <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                <Box>
                    {item.name}
                    <Typography component="p" sx={{ fontSize: 12, color: 'text.secondary', display: 'flex', gap: 1 }}>
                        <span>{kindLabel(item)}</span>
                        <RarityMark rarity={item.rarity} />
                    </Typography>
                </Box>
                <Typography component="span" sx={{ fontFamily: font.mono, fontSize: 20 }}>
                    {price}
                </Typography>
            </DialogTitle>
            <DialogContent>
                <Stack spacing={2}>
                    <ShopStats item={item} />
                    {description && <Typography>{description}</Typography>}
                    {accessories.map((accessory, index) => (
                        <Box key={`${accessory.name}-${index}`}>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                {accessory.name}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                {accessory.summary}
                            </Typography>
                        </Box>
                    ))}
                    {stages.map((stage, index) => (
                        <Box key={index}>
                            <Typography sx={{ fontSize: 12, fontWeight: 600, color: 'text.secondary' }}>
                                Estágio {index + 1}
                            </Typography>
                            <Typography variant="body2">{stage}</Typography>
                        </Box>
                    ))}
                    {effects.length > 0 && (
                        <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                            {effects.map((effect, index) => (
                                <Typography component="li" variant="body2" key={index}>
                                    {effect}
                                </Typography>
                            ))}
                        </Box>
                    )}
                </Stack>
            </DialogContent>
            <DialogActions sx={{ p: 2, gap: 1, flexWrap: 'wrap' }}>
                {blocked && (
                    <Typography sx={{ mr: 'auto', fontSize: 13, color: 'error.light', fontWeight: 600 }}>
                        {blocked}
                    </Typography>
                )}
                <Button color="secondary" onClick={onClose}>
                    Fechar
                </Button>
                {onBuy && (
                    <Button variant="contained" disabled={Boolean(blocked)} onClick={onBuy}>
                        Comprar
                    </Button>
                )}
            </DialogActions>
        </Dialog>
    )
}
