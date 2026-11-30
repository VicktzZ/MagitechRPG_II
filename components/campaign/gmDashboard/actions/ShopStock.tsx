'use client'

import DeleteIcon from '@mui/icons-material/Delete'
import RefreshIcon from '@mui/icons-material/Refresh'
import { Box, Button, IconButton, TextField, Typography } from '@mui/material'
import { font } from '@themes/tokens'
import { errorMessage } from '@utils/errors'
import {
    MAX_PRICE_MULTIPLIER,
    MAX_SHOP_QUANTITY,
    MIN_PRICE_MULTIPLIER,
    parseReprice,
    SHOP_KIND_LABEL,
    shopKind,
    type StockEdit
} from '@utils/shop'
import { useSnackbar } from 'notistack'
import { useState, type ReactElement } from 'react'

export interface StockItem {
    id: string
    name: string
    perkType: string
    rarity: string
    price: number
}

/** Manda uma mexida do mestre no estoque e avisa se o servidor recusar */
function useStockEdit(campaignId: string): (edit: StockEdit) => Promise<void> {
    const { enqueueSnackbar } = useSnackbar()

    return async edit => {
        try {
            const response = await fetch(`/api/campaign/${campaignId}/shop/items`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(edit)
            })
            const result = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error(result.message || result.error || 'Erro ao alterar o estoque')
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao alterar o estoque'), { variant: 'error' })
        }
    }
}

/** A quantidade no cartão do item, gravada ao sair do campo; valor inválido volta ao que estava. O preço não muda junto */
export function StockQuantity({
    campaignId,
    itemId,
    itemName,
    quantity
}: {
    campaignId: string
    itemId: string
    itemName: string
    quantity: number
}): ReactElement {
    const send = useStockEdit(campaignId)
    const [draft, setDraft] = useState<string | null>(null)

    const commit = async (): Promise<void> => {
        if (draft === null) return
        const next = Number(draft)
        if (Number.isInteger(next) && next >= 1 && next <= MAX_SHOP_QUANTITY && next !== quantity) {
            await send({ itemId, quantity: next })
        }
        setDraft(null)
    }

    return (
        <TextField
            variant="standard"
            type="number"
            inputProps={{ min: 1, max: MAX_SHOP_QUANTITY, 'aria-label': `Quantidade de ${itemName}` }}
            value={draft ?? String(quantity)}
            onChange={event => {
                setDraft(event.target.value)
            }}
            onBlur={() => {
                void commit()
            }}
            onKeyDown={event => {
                if (event.key === 'Enter') void commit()
            }}
            sx={{ width: 56, '& input': { py: 0, fontFamily: font.mono, fontSize: 13 } }}
        />
    )
}

/** Preço (gravado ao sair do campo; valor inválido volta ao que estava) e tirar o item: o que o mestre faz com um item do estoque */
export function StockControls({
    campaignId,
    item,
    currencySymbol
}: {
    campaignId: string
    item: StockItem
    currencySymbol: string
}): ReactElement {
    const send = useStockEdit(campaignId)
    const [draft, setDraft] = useState<string | null>(null)

    const commitPrice = async (): Promise<void> => {
        if (draft === null) return
        const price = Number(draft)
        if (draft.trim() !== '' && Number.isInteger(price) && price >= 0 && price !== item.price) {
            await send({ itemId: item.id, price })
        }
        setDraft(null)
    }

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 1 }}>
            <TextField
                size="small"
                type="number"
                label={`Preço (${currencySymbol})`}
                inputProps={{ min: 0, 'aria-label': `Preço de ${item.name}` }}
                value={draft ?? String(item.price)}
                onChange={event => {
                    setDraft(event.target.value)
                }}
                onBlur={() => {
                    void commitPrice()
                }}
                onKeyDown={event => {
                    if (event.key === 'Enter') void commitPrice()
                }}
                sx={{ width: 120 }}
            />
            <IconButton
                size="small"
                aria-label={`Tirar ${item.name} da loja`}
                onClick={() => {
                    void send({ itemId: item.id, remove: true })
                }}
            >
                <DeleteIcon fontSize="small" />
            </IconButton>
        </Box>
    )
}

/** Muda o multiplicador de preço dos itens que já estão na loja, sem gerar outros */
export function RepriceControl({ campaignId, current }: { campaignId: string; current: number }): ReactElement {
    const { enqueueSnackbar } = useSnackbar()
    const [draft, setDraft] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const value = draft ?? String(current)
    const multiplier = parseReprice({ priceMultiplier: Number(value) })

    const apply = async (): Promise<void> => {
        if (multiplier === null || multiplier === current) return
        setSaving(true)
        try {
            const response = await fetch(`/api/campaign/${campaignId}/shop/items`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ priceMultiplier: multiplier })
            })
            const result = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error(result.message || result.error || 'Erro ao mudar os preços')
            setDraft(null)
            enqueueSnackbar(`Preços refeitos com o multiplicador ${multiplier}x`, { variant: 'success' })
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao mudar os preços'), { variant: 'error' })
        } finally {
            setSaving(false)
        }
    }

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <TextField
                size="small"
                type="number"
                label="Multiplicador de preço"
                inputProps={{ min: MIN_PRICE_MULTIPLIER, max: MAX_PRICE_MULTIPLIER, step: 0.1 }}
                value={value}
                onChange={event => {
                    setDraft(event.target.value)
                }}
                onKeyDown={event => {
                    if (event.key === 'Enter') void apply()
                }}
                error={multiplier === null}
                sx={{ width: 190 }}
            />
            <Button
                size="small"
                variant="outlined"
                disabled={saving || multiplier === null || multiplier === current}
                onClick={() => {
                    void apply()
                }}
            >
                {saving ? 'Aplicando...' : 'Aplicar aos itens'}
            </Button>
        </Box>
    )
}

/** Troca o estoque inteiro; com itens na loja, pede um segundo clique */
export function RegenerateStockButton({
    hasItems,
    regenerating,
    onRegenerate
}: {
    hasItems: boolean
    regenerating: boolean
    onRegenerate: () => Promise<void>
}): ReactElement {
    const [confirming, setConfirming] = useState(false)

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            {confirming && (
                <Typography variant="body2" color="text.secondary">
                    Trocar todo o estoque?
                </Typography>
            )}
            {confirming && (
                <Button
                    size="small"
                    color="secondary"
                    onClick={() => {
                        setConfirming(false)
                    }}
                >
                    Não
                </Button>
            )}
            <Button
                size="small"
                variant={confirming ? 'contained' : 'outlined'}
                startIcon={<RefreshIcon />}
                disabled={regenerating}
                onClick={() => {
                    if (!confirming && hasItems) {
                        setConfirming(true)
                        return
                    }
                    setConfirming(false)
                    void onRegenerate()
                }}
            >
                {regenerating ? 'Gerando...' : confirming ? 'Sim, trocar' : 'Gerar novos itens'}
            </Button>
        </Box>
    )
}

interface ShopStockProps {
    campaignId: string
    /** O estoque da campanha em tempo real: o que um jogador compra some daqui na hora */
    items: StockItem[]
    currencySymbol: string
    /** Gera um estoque novo com a configuração com que a loja foi aberta */
    onRegenerate: () => Promise<void>
    regenerating: boolean
    /** O multiplicador com que os preços de agora foram feitos */
    priceMultiplier: number
}

/** O mestre edita o estoque com a loja aberta: preço (na unidade do dinheiro da ficha), tirar item e gerar novos */
export default function ShopStock({
    campaignId,
    items,
    currencySymbol,
    onRegenerate,
    regenerating,
    priceMultiplier
}: ShopStockProps): ReactElement {
    return (
        <Box
            sx={{
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 2,
                p: 2,
                display: 'flex',
                flexDirection: 'column',
                gap: 1
            }}
        >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Typography variant="subtitle2" fontWeight={600} sx={{ mr: 'auto' }}>
                    Itens na loja ({items.length})
                </Typography>
                <RegenerateStockButton
                    hasItems={items.length > 0}
                    regenerating={regenerating}
                    onRegenerate={onRegenerate}
                />
            </Box>

            {items.length > 0 && <RepriceControl campaignId={campaignId} current={priceMultiplier} />}

            {items.length === 0 && (
                <Typography variant="body2" color="text.secondary">
                    Estoque vazio.
                </Typography>
            )}

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, maxHeight: 280, overflow: 'auto' }}>
                {items.map(item => (
                    <Box
                        key={item.id}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                            p: 1,
                            bgcolor: 'background.raised',
                            border: '1px solid',
                            borderColor: 'divider',
                            borderRadius: 1
                        }}
                    >
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="body2" fontWeight={600}>
                                {item.name}
                            </Typography>
                            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                                {SHOP_KIND_LABEL[shopKind(item.perkType)]} · {item.rarity}
                            </Typography>
                        </Box>
                        <StockControls campaignId={campaignId} item={item} currencySymbol={currencySymbol} />
                    </Box>
                ))}
            </Box>
        </Box>
    )
}
