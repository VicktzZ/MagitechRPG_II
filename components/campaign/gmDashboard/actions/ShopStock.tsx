'use client'

import DeleteIcon from '@mui/icons-material/Delete'
import RefreshIcon from '@mui/icons-material/Refresh'
import { Box, Button, IconButton, TextField, Typography } from '@mui/material'
import { errorMessage } from '@utils/errors'
import { SHOP_KIND_LABEL, shopKind, type StockEdit } from '@utils/shop'
import { useSnackbar } from 'notistack'
import { useState, type ReactElement } from 'react'

export interface StockItem {
    id: string
    name: string
    perkType: string
    rarity: string
    price: number
}

interface ShopStockProps {
    campaignId: string
    /** O estoque da campanha em tempo real: o que um jogador compra some daqui na hora */
    items: StockItem[]
    currencySymbol: string
    /** Gera um estoque novo com a configuração com que a loja foi aberta */
    onRegenerate: () => Promise<void>
    regenerating: boolean
}

/** O mestre edita o estoque com a loja aberta: preço (na unidade do dinheiro da ficha), tirar item e gerar novos */
export default function ShopStock({ campaignId, items, currencySymbol, onRegenerate, regenerating }: ShopStockProps): ReactElement {
    const { enqueueSnackbar } = useSnackbar()
    const [drafts, setDrafts] = useState<Record<string, string>>({})
    const [confirmRegenerate, setConfirmRegenerate] = useState(false)

    const send = async (edit: StockEdit): Promise<void> => {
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

    /** O preço é gravado ao sair do campo; valor inválido volta ao que estava */
    const commitPrice = async (item: StockItem): Promise<void> => {
        const draft = drafts[item.id]
        if (draft === undefined) return
        const price = Number(draft)
        if (draft.trim() !== '' && Number.isInteger(price) && price >= 0 && price !== item.price) {
            await send({ itemId: item.id, price })
        }
        setDrafts(current => Object.fromEntries(Object.entries(current).filter(([id]) => id !== item.id)))
    }

    return (
        <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Typography variant="subtitle2" fontWeight={600} sx={{ mr: 'auto' }}>Itens na loja ({items.length})</Typography>
                {confirmRegenerate && <Typography variant="body2" color="text.secondary">Trocar todo o estoque?</Typography>}
                {confirmRegenerate && <Button size="small" color="secondary" onClick={() => { setConfirmRegenerate(false) }}>Não</Button>}
                <Button
                    size="small"
                    variant={confirmRegenerate ? 'contained' : 'outlined'}
                    startIcon={<RefreshIcon />}
                    disabled={regenerating}
                    onClick={() => {
                        if (!confirmRegenerate && items.length > 0) { setConfirmRegenerate(true); return }
                        setConfirmRegenerate(false)
                        void onRegenerate()
                    }}
                >
                    {regenerating ? 'Gerando...' : confirmRegenerate ? 'Sim, trocar' : 'Gerar novos itens'}
                </Button>
            </Box>

            {items.length === 0 && <Typography variant="body2" color="text.secondary">Estoque vazio.</Typography>}

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, maxHeight: 280, overflow: 'auto' }}>
                {items.map(item => (
                    <Box key={item.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1, bgcolor: 'background.raised', border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="body2" fontWeight={600}>{item.name}</Typography>
                            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{SHOP_KIND_LABEL[shopKind(item.perkType)]} · {item.rarity}</Typography>
                        </Box>
                        <TextField
                            size="small"
                            type="number"
                            label={`Preço (${currencySymbol})`}
                            inputProps={{ min: 0, 'aria-label': `Preço de ${item.name}` }}
                            value={drafts[item.id] ?? String(item.price)}
                            onChange={event => { const { value } = event.target; setDrafts(current => ({ ...current, [item.id]: value })) }}
                            onBlur={() => { void commitPrice(item) }}
                            onKeyDown={event => { if (event.key === 'Enter') void commitPrice(item) }}
                            sx={{ width: 120 }}
                        />
                        <IconButton size="small" aria-label={`Tirar ${item.name} da loja`} onClick={() => { void send({ itemId: item.id, remove: true }) }}>
                            <DeleteIcon fontSize="small" />
                        </IconButton>
                    </Box>
                ))}
            </Box>
        </Box>
    )
}
