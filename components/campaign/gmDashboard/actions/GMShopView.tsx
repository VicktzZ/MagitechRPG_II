'use client'

import { useCampaignContext } from '@contexts'
import { Box, MenuItem, TextField, Typography } from '@mui/material'
import { canSeeShop, hasStockQuantity } from '@utils/shop'
import { useSnackbar } from 'notistack'
import { useState, type ReactElement } from 'react'
import ShopPanel, { type ShopBuyer } from '../../playerDashboard/shop/ShopPanel'
import { RegenerateStockButton, RepriceControl, StockControls, StockQuantity } from './ShopStock'

/**
 * A vitrine para o mestre: a mesma tela do jogador, com o que só ele pode. "Ver como" um jogador mostra o saldo, o que falta, os
 * limites e a carga dele (e deixa comprar por ele, de verdade); em cada item muda o preço ou tira; no topo gera estoque novo.
 */
export default function GMShopView({ open, onClose }: { open: boolean; onClose: () => void }): ReactElement {
    const { campaign, charsheets } = useCampaignContext()
    const { enqueueSnackbar } = useSnackbar()
    const [buyerId, setBuyerId] = useState('')
    const [regenerating, setRegenerating] = useState(false)

    const sheets = charsheets.filter(sheet => campaign.players?.some(player => player.charsheetId === sheet.id))
    const sheet = sheets.find(candidate => candidate.id === buyerId)
    const buyerUserId = campaign.players?.find(player => player.charsheetId === buyerId)?.userId
    const hidden = Boolean(sheet) && !canSeeShop(campaign.shop, buyerUserId, false)
    const currencySymbol = campaign.shop?.currency === 'YEN' ? 'mil ¥' : '¢'

    const regenerate = async (): Promise<void> => {
        setRegenerating(true)
        try {
            const response = await fetch(`/api/campaign/${campaign.id}/shop/items?refresh=true`)
            const result = await response.json()
            if (!result.success)
                enqueueSnackbar(result.message || result.error || 'Não deu para gerar os itens', { variant: 'warning' })
            else if (result.warning) enqueueSnackbar(result.warning, { variant: 'warning', autoHideDuration: 10000 })
        } catch (error) {
            console.error('Erro ao gerar itens da loja:', error)
            enqueueSnackbar('Erro ao gerar os itens da loja', { variant: 'error' })
        } finally {
            setRegenerating(false)
        }
    }

    return (
        <ShopPanel
            open={open && Boolean(campaign.shop?.isOpen)}
            onClose={onClose}
            title="Loja (mestre)"
            buyer={(sheet as ShopBuyer | undefined) ?? null}
            buyingFor={sheet?.name}
            emptyText='Estoque vazio. Use "Gerar novos itens".'
            toolbar={
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <TextField
                            select
                            size="small"
                            label="Ver como"
                            value={sheet ? buyerId : ''}
                            onChange={event => {
                                setBuyerId(event.target.value)
                            }}
                            SelectProps={{ displayEmpty: true }}
                            InputLabelProps={{ shrink: true }}
                            sx={{ flex: 1, minWidth: 180 }}
                        >
                            <MenuItem value="">Só a vitrine</MenuItem>
                            {sheets.map(candidate => (
                                <MenuItem key={candidate.id} value={candidate.id}>
                                    {candidate.name}
                                </MenuItem>
                            ))}
                        </TextField>
                        <RegenerateStockButton
                            hasItems={(campaign.shop?.items?.length ?? 0) > 0}
                            regenerating={regenerating}
                            onRegenerate={regenerate}
                        />
                    </Box>
                    {(campaign.shop?.items?.length ?? 0) > 0 && (
                        <RepriceControl campaignId={campaign.id} current={campaign.shop?.priceMultiplier ?? 1} />
                    )}
                    {hidden && (
                        <Typography sx={{ fontSize: 12, color: 'warning.light' }}>
                            {sheet?.name} não vê esta loja (a visibilidade está restrita).
                        </Typography>
                    )}
                </Box>
            }
            manageItem={item => <StockControls campaignId={campaign.id} item={item} currencySymbol={currencySymbol} />}
            editQuantity={item =>
                hasStockQuantity(item) ? (
                    <StockQuantity
                        campaignId={campaign.id}
                        itemId={item.id}
                        itemName={item.name}
                        quantity={Number(item.data?.['quantity'])}
                    />
                ) : undefined
            }
        />
    )
}
