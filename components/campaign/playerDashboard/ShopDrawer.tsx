'use client'

import { useCampaignContext, useCampaignCurrentCharsheetContext } from '@contexts'
import { Close, Storefront } from '@mui/icons-material'
import {
    Badge, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Drawer, FormControlLabel, IconButton,
    MenuItem, Switch, TextField, Tooltip, Typography
} from '@mui/material'
import { font } from '@themes/tokens'
import { errorMessage } from '@utils/errors'
import { canSeeShop, EMPTY_SHOP_FILTER, filterShopItems, purchaseRestriction, SHOP_KIND_LABEL, shopKind, type ShopFilter, type ShopKind, type ShopSort } from '@utils/shop'
import { useSession } from 'next-auth/react'
import { useSnackbar } from 'notistack'
import { useState, type ReactElement } from 'react'
import ShopItemCard, { type ShopItemView } from './shop/ShopItemCard'
import ShopItemDetails from './shop/ShopItemDetails'

const SORT_LABEL: Record<ShopSort, string> = {
    default: 'Ordem da loja',
    cheapest: 'Mais baratos',
    expensive: 'Mais caros',
    name: 'Nome (A a Z)'
}

/**
 * A loja do jogador. O estoque vem da campanha em tempo real (comprado por um, some para todos); quem gera e renova o estoque é
 * o mestre. Comprar pede confirmação com o saldo que sobra, e quem decide a compra é o servidor.
 */
export default function ShopDrawer(): ReactElement | null {
    const { campaign, isUserGM } = useCampaignContext()
    const { charsheet } = useCampaignCurrentCharsheetContext()
    const { data: session } = useSession()
    const { enqueueSnackbar } = useSnackbar()

    const [open, setOpen] = useState(false)
    const [filter, setFilter] = useState<ShopFilter>(EMPTY_SHOP_FILTER)
    const [viewing, setViewing] = useState<ShopItemView | null>(null)
    const [confirming, setConfirming] = useState<ShopItemView | null>(null)
    const [buying, setBuying] = useState<string | null>(null)

    const shop = campaign?.shop
    if (!shop?.isOpen || !canSeeShop(shop, session?.user?.id, Boolean(isUserGM))) return null

    const items = (shop.items ?? []) as unknown as ShopItemView[]
    const money = Number(charsheet?.inventory?.money ?? 0)
    const inYen = shop.currency === 'YEN'
    const formatPrice = (value: number): string => `${inYen ? '¥' : '¢'}${Math.round(inYen ? value * 1000 : value)}`

    const restrictionOf = (item: ShopItemView): string | null => purchaseRestriction(charsheet, item.perkType, campaign.mode)
    const missingOf = (item: ShopItemView): string | null => (money < item.price ? formatPrice(item.price - money) : null)
    const blockedOf = (item: ShopItemView): string | null => {
        const missing = missingOf(item)
        return restrictionOf(item) ?? (missing ? `Faltam ${missing}` : null)
    }

    const kinds = [...new Set(items.map(item => shopKind(item.perkType)))]
    // O tipo escolhido pode ter esgotado: volta a mostrar tudo em vez de uma lista vazia
    const activeFilter: ShopFilter = filter.kind !== 'all' && !kinds.includes(filter.kind) ? { ...filter, kind: 'all' } : filter
    const visible = filterShopItems(items, activeFilter, money)
    const patch = (change: Partial<ShopFilter>): void => { setFilter(current => ({ ...current, ...change })) }

    const buy = async (item: ShopItemView): Promise<void> => {
        setConfirming(null)
        setBuying(item.id)
        try {
            const response = await fetch(`/api/campaign/${campaign.id}/shop/purchase`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ charsheetId: charsheet.id, itemId: item.id })
            })
            const result = await response.json().catch(() => ({}))
            if (!response.ok || !result.success) throw new Error(result.message || result.error || 'Erro ao comprar item')
            enqueueSnackbar(`${item.name} comprado por ${formatPrice(item.price)}`, { variant: 'success' })
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao processar a compra'), { variant: 'error' })
        } finally {
            setBuying(null)
        }
    }

    return (
        <>
            <Tooltip title="Loja aberta" placement="left">
                <Badge badgeContent={items.length} color="success" sx={{ position: 'fixed', bottom: 80, right: 20, zIndex: 1000 }}>
                    <IconButton
                        onClick={() => { setOpen(true) }}
                        aria-label={`Abrir a loja (${items.length} itens)`}
                        sx={{ width: 56, height: 56, bgcolor: 'primary.main', color: 'primary.contrastText', '&:hover': { bgcolor: 'primary.light' } }}
                    >
                        <Storefront />
                    </IconButton>
                </Badge>
            </Tooltip>

            <Drawer anchor="right" open={open} onClose={() => { setOpen(false) }} PaperProps={{ sx: { width: { xs: '100%', sm: 440 }, bgcolor: 'background.paper' } }}>
                <Box sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
                    <Storefront sx={{ color: 'text.secondary' }} />
                    <Typography variant="h6" component="h2" sx={{ mr: 'auto' }}>Loja</Typography>
                    <Box sx={{ textAlign: 'right' }}>
                        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Seu saldo</Typography>
                        <Typography sx={{ fontFamily: font.mono, fontSize: 18, fontWeight: 600 }}>{formatPrice(money)}</Typography>
                    </Box>
                    <IconButton onClick={() => { setOpen(false) }} aria-label="Fechar a loja"><Close /></IconButton>
                </Box>

                {items.length > 0 && (
                    <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1.25, borderBottom: '1px solid', borderColor: 'divider' }}>
                        <Box sx={{ display: 'flex', gap: 1 }}>
                            <TextField size="small" fullWidth label="Buscar" value={filter.search} onChange={event => { patch({ search: event.target.value }) }} />
                            <TextField select size="small" label="Ordem" value={filter.sort} onChange={event => { patch({ sort: event.target.value as ShopSort }) }} sx={{ minWidth: 150 }}>
                                {(Object.keys(SORT_LABEL) as ShopSort[]).map(sort => <MenuItem key={sort} value={sort}>{SORT_LABEL[sort]}</MenuItem>)}
                            </TextField>
                        </Box>
                        <Box role="group" aria-label="Filtrar por tipo" sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                            {(['all', ...kinds] as Array<ShopKind | 'all'>).map(kind => (
                                <Chip
                                    key={kind}
                                    size="small"
                                    clickable
                                    color={activeFilter.kind === kind ? 'primary' : 'default'}
                                    variant={activeFilter.kind === kind ? 'filled' : 'outlined'}
                                    label={kind === 'all' ? `Tudo (${items.length})` : `${SHOP_KIND_LABEL[kind]} (${items.filter(item => shopKind(item.perkType) === kind).length})`}
                                    onClick={() => { patch({ kind }) }}
                                />
                            ))}
                        </Box>
                        <FormControlLabel
                            control={<Switch size="small" checked={filter.affordableOnly} onChange={event => { patch({ affordableOnly: event.target.checked }) }} />}
                            label={<Typography variant="body2">Só o que posso pagar</Typography>}
                        />
                    </Box>
                )}

                <Box sx={{ p: 2, flex: 1, overflow: 'auto' }}>
                    {visible.length === 0 ? (
                        <Box sx={{ textAlign: 'center', py: 4 }}>
                            <Typography color="text.secondary">
                                {items.length === 0 ? 'Estoque vazio. O mestre é quem repõe os itens.' : 'Nenhum item com esses filtros.'}
                            </Typography>
                            {items.length > 0 && <Button sx={{ mt: 1 }} onClick={() => { setFilter(EMPTY_SHOP_FILTER) }}>Limpar filtros</Button>}
                        </Box>
                    ) : (
                        <Box component="ul" sx={{ m: 0, p: 0, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                            {visible.map(item => (
                                <ShopItemCard
                                    key={item.id}
                                    item={item}
                                    price={formatPrice(item.price)}
                                    missing={missingOf(item)}
                                    restriction={restrictionOf(item)}
                                    busy={buying === item.id}
                                    onView={() => { setViewing(item) }}
                                    onBuy={() => { setConfirming(item) }}
                                />
                            ))}
                        </Box>
                    )}
                </Box>
            </Drawer>

            {viewing && (
                <ShopItemDetails
                    item={viewing}
                    price={formatPrice(viewing.price)}
                    blocked={items.some(item => item.id === viewing.id) ? blockedOf(viewing) : 'Esse item não está mais na loja'}
                    onClose={() => { setViewing(null) }}
                    onBuy={() => { setConfirming(viewing); setViewing(null) }}
                />
            )}

            {confirming && (
                <Dialog open onClose={() => { setConfirming(null) }} maxWidth="xs" fullWidth>
                    <DialogTitle>Comprar {confirming.name}?</DialogTitle>
                    <DialogContent>
                        <Typography>Preço: <Box component="strong" sx={{ fontFamily: font.mono }}>{formatPrice(confirming.price)}</Box></Typography>
                        <Typography color="text.secondary">
                            Saldo depois da compra: <Box component="span" sx={{ fontFamily: font.mono }}>{formatPrice(Math.max(0, money - confirming.price))}</Box>
                        </Typography>
                    </DialogContent>
                    <DialogActions>
                        <Button color="secondary" onClick={() => { setConfirming(null) }}>Cancelar</Button>
                        <Button variant="contained" disabled={money < confirming.price} onClick={() => { void buy(confirming) }}>Confirmar compra</Button>
                    </DialogActions>
                </Dialog>
            )}
        </>
    )
}
