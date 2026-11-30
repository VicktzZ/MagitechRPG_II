'use client'

import { rarityColor } from '@constants'
import type { RarityType } from '@models/types/string'
import { ShoppingCart, Visibility } from '@mui/icons-material'
import { Box, Button, Typography } from '@mui/material'
import { color, font } from '@themes/tokens'
import { SHOP_KIND_LABEL, shopHighlights, shopKind, shopText, type ShopKind } from '@utils/shop'
import type { ReactElement, ReactNode } from 'react'

export interface ShopItemView {
    id: string
    name: string
    perkType: string
    rarity: string
    price: number
    spellLevel?: number
    description?: unknown
    data?: Record<string, any>
}

/** O filete do cartão diz o tipo sem precisar de fundo colorido */
export const KIND_COLOR: Record<ShopKind, string> = {
    weapon: color.danger,
    armor: color.cyan,
    item: color.success,
    spell: color.warning,
    skill: color.inkMuted,
    upgrade: color.amber,
    other: color.inkMuted
}

export const kindLabel = (item: ShopItemView): string => {
    const kind = shopKind(item.perkType)
    return kind === 'spell' && item.spellLevel
        ? `${SHOP_KIND_LABEL[kind]} nível ${item.spellLevel}`
        : SHOP_KIND_LABEL[kind]
}

export function RarityMark({ rarity }: { rarity: string }): ReactElement {
    return (
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
            <Box
                component="span"
                aria-hidden
                sx={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    bgcolor: rarityColor[rarity as RarityType] || color.inkMuted
                }}
            />
            {rarity}
        </Box>
    )
}

export function ShopStats({
    item,
    quantityField
}: {
    item: ShopItemView
    /** O campo do mestre, no lugar do número de "Quantidade" */
    quantityField?: ReactNode
}): ReactElement | null {
    const stats = shopHighlights(item.perkType, item.data)
    if (stats.length === 0) return null

    return (
        <Box component="dl" sx={{ m: 0, display: 'flex', flexWrap: 'wrap', columnGap: 2, rowGap: 0.5 }}>
            {stats.map(stat => (
                <Box key={stat.label} sx={{ display: 'flex', gap: 0.5, alignItems: 'baseline' }}>
                    <Typography component="dt" sx={{ fontSize: 12, color: 'text.secondary' }}>
                        {stat.label}
                    </Typography>
                    <Typography component="dd" sx={{ m: 0, fontSize: 13, fontFamily: font.mono }}>
                        {stat.label === 'Quantidade' && quantityField ? quantityField : stat.value}
                    </Typography>
                </Box>
            ))}
        </Box>
    )
}

interface ShopItemCardProps {
    item: ShopItemView
    price: string
    /** Quanto falta para pagar, já formatado; `null` se o dinheiro dá */
    missing: string | null
    restriction: string | null
    busy: boolean
    onView: () => void
    /** Sem comprador (o mestre olhando a vitrine) não há botão de comprar */
    onBuy?: () => void
    /** Como a carga de quem compra fica com o item */
    load?: { text: string; over: boolean } | null
    /** O que só o mestre faz com o item (preço, tirar) */
    manage?: ReactNode
    quantityField?: ReactNode
}

export default function ShopItemCard({
    item,
    price,
    missing,
    restriction,
    busy,
    onView,
    onBuy,
    load,
    manage,
    quantityField
}: ShopItemCardProps): ReactElement {
    const description = shopText(item.description)
    const blocked = restriction ?? (missing ? `Faltam ${missing}` : null)

    return (
        <Box
            component="li"
            data-testid={`shop-item-${item.id}`}
            sx={{
                listStyle: 'none',
                p: 1.5,
                display: 'flex',
                flexDirection: 'column',
                gap: 1,
                bgcolor: 'background.raised',
                border: '1px solid',
                borderColor: 'divider',
                borderLeft: `3px solid ${KIND_COLOR[shopKind(item.perkType)]}`,
                borderRadius: 2,
                '&:hover': { borderColor: color.borderStrong, borderLeftColor: KIND_COLOR[shopKind(item.perkType)] }
            }}
        >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5, alignItems: 'flex-start' }}>
                <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontFamily: font.display, fontWeight: 600, fontSize: 16 }}>
                        {item.name}
                    </Typography>
                    <Typography
                        component="p"
                        sx={{ fontSize: 12, color: 'text.secondary', display: 'flex', gap: 1, flexWrap: 'wrap' }}
                    >
                        <span>{kindLabel(item)}</span>
                        <RarityMark rarity={item.rarity} />
                    </Typography>
                </Box>
                <Typography
                    sx={{
                        fontFamily: font.mono,
                        fontSize: 18,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        color: missing ? 'error.light' : 'text.primary'
                    }}
                >
                    {price}
                </Typography>
            </Box>

            <ShopStats item={item} quantityField={quantityField} />

            {load && (
                <Typography sx={{ fontSize: 12, color: load.over ? 'warning.light' : 'text.secondary' }}>
                    {load.text}
                    {load.over ? ' (sobrepeso)' : ''}
                </Typography>
            )}

            {description && (
                <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                >
                    {description}
                </Typography>
            )}

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                {blocked && (
                    <Typography sx={{ fontSize: 12, color: 'error.light', fontWeight: 600 }}>{blocked}</Typography>
                )}
                <Box sx={{ ml: 'auto', display: 'flex', gap: 1 }}>
                    <Button
                        size="small"
                        variant="text"
                        color="secondary"
                        startIcon={<Visibility />}
                        onClick={onView}
                        aria-label={`Ver detalhes de ${item.name}`}
                    >
                        Detalhes
                    </Button>
                    {onBuy && (
                        <Button
                            size="small"
                            variant="contained"
                            disabled={Boolean(blocked) || busy}
                            startIcon={<ShoppingCart />}
                            onClick={onBuy}
                            aria-label={`Comprar ${item.name}`}
                        >
                            {busy ? 'Comprando...' : 'Comprar'}
                        </Button>
                    )}
                </Box>
            </Box>

            {manage}
        </Box>
    )
}
