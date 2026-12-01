'use client'

import { useCampaignContext } from '@contexts'
import { Close, Storefront } from '@mui/icons-material'
import {
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Drawer,
    FormControlLabel,
    IconButton,
    MenuItem,
    Switch,
    TextField,
    Typography
} from '@mui/material'
import { font } from '@themes/tokens'
import { errorMessage } from '@utils/errors'
import {
    carriedAfterPurchase,
    EMPTY_SHOP_FILTER,
    filterShopItems,
    purchaseRestriction,
    SHOP_KIND_LABEL,
    shopKind,
    toSheetMoney,
    type ShopFilter,
    type ShopKind,
    type ShopSort
} from '@utils/shop'
import { useSnackbar } from 'notistack'
import { useState, type ReactElement, type ReactNode } from 'react'
import ShopItemCard, { type ShopItemView } from './ShopItemCard'
import ShopItemDetails from './ShopItemDetails'
import ShopUpgrades from './ShopUpgrades'
import { alreadyOwned } from '@utils/shop'
import { Tab, Tabs } from '@mui/material'

const SORT_LABEL: Record<ShopSort, string> = {
    default: 'Ordem da loja',
    cheapest: 'Mais baratos',
    expensive: 'Mais caros',
    name: 'Nome (A a Z)'
}

/** A ficha de quem compra, só no que a loja lê */
export interface ShopBuyer {
    id: string
    name?: string
    inventory?: { money?: number | null; weapons?: unknown[] | null; armors?: unknown[] | null } | null
    capacity?: { cargo?: number | null; max?: number | null } | null
}

interface ShopPanelProps {
    open: boolean
    onClose: () => void
    /** Sem comprador (o mestre olhando a vitrine) não há saldo nem compra */
    buyer: ShopBuyer | null
    /** O mestre comprando por um jogador: a tela diz para quem é */
    buyingFor?: string
    title?: string
    /** Ferramentas do mestre, no topo */
    toolbar?: ReactNode
    /** O que o mestre faz em cada item */
    manageItem?: (item: ShopItemView) => ReactNode
    /** Só do mestre: o campo que troca o número de "Quantidade" no cartão */
    editQuantity?: (item: ShopItemView) => ReactNode
    emptyText?: string
}

/**
 * A vitrine da loja, a mesma para o jogador e para o mestre. O estoque vem da campanha em tempo real (comprado por um, some para
 * todos). Comprar pede confirmação com o saldo que sobra, e quem decide a compra é o servidor.
 */
export default function ShopPanel({
    open,
    onClose,
    buyer,
    buyingFor,
    title = 'Loja',
    toolbar,
    manageItem,
    editQuantity,
    emptyText = 'Estoque vazio. O mestre é quem repõe os itens.'
}: ShopPanelProps): ReactElement {
    const { campaign } = useCampaignContext()
    const { enqueueSnackbar } = useSnackbar()

    const [filter, setFilter] = useState<ShopFilter>(EMPTY_SHOP_FILTER)
    const [tab, setTab] = useState<'buy' | 'upgrade'>('buy')
    // Sem comprador (o mestre só olhando) não há o que melhorar
    const upgrading = tab === 'upgrade' && Boolean(buyer)
    const [viewing, setViewing] = useState<ShopItemView | null>(null)
    const [confirming, setConfirming] = useState<ShopItemView | null>(null)
    const [buying, setBuying] = useState<string | null>(null)

    const shop = campaign?.shop
    const items = (shop?.items ?? []) as unknown as ShopItemView[]
    const money = Number(buyer?.inventory?.money ?? 0)
    const inYen = shop?.currency === 'YEN'
    // Saldo, custo e preço já convertido estão na unidade da ficha
    const formatPrice = (value: number): string => `${inYen ? '¥' : '¢'}${Math.round(value)}`
    const priceOf = (item: ShopItemView): number => toSheetMoney(item.price, shop?.currency)

    const restrictionOf = (item: ShopItemView): string | null =>
        buyer
            ? purchaseRestriction(buyer, item.perkType, campaign.mode) ??
              alreadyOwned(buyer as { spells?: unknown; skills?: unknown }, item.perkType, {
                  id: item.data?.['id'],
                  name: item.name
              })
            : null
    const missingOf = (item: ShopItemView): string | null =>
        buyer && money < priceOf(item) ? formatPrice(priceOf(item) - money) : null
    const blockedOf = (item: ShopItemView): string | null => {
        const missing = missingOf(item)
        return restrictionOf(item) ?? (missing ? `Faltam ${missing}` : null)
    }
    const loadOf = (item: ShopItemView): { text: string; over: boolean } | null => {
        const load = buyer ? carriedAfterPurchase(buyer, item.perkType, item.data) : null
        return load ? { text: `Carga: de ${load.before} para ${load.after}/${load.max} kg`, over: load.over } : null
    }

    const kinds = [...new Set(items.map(item => shopKind(item.perkType)))]
    // O tipo escolhido pode ter esgotado: volta a mostrar tudo em vez de uma lista vazia
    const activeFilter: ShopFilter = {
        ...filter,
        kind: filter.kind !== 'all' && !kinds.includes(filter.kind) ? 'all' : filter.kind,
        affordableOnly: Boolean(buyer) && filter.affordableOnly
    }
    // o filtro compara com o preço do estoque, então o saldo vai na unidade dele
    const visible = filterShopItems(items, activeFilter, money / toSheetMoney(1, shop?.currency))
    const patch = (change: Partial<ShopFilter>): void => {
        setFilter(current => ({ ...current, ...change }))
    }

    const buy = async (item: ShopItemView): Promise<void> => {
        setConfirming(null)
        if (!buyer) return
        setBuying(item.id)
        try {
            const response = await fetch(`/api/campaign/${campaign.id}/shop/purchase`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ charsheetId: buyer.id, itemId: item.id })
            })
            const result = await response.json().catch(() => ({}))
            if (!response.ok || !result.success)
                throw new Error(result.message || result.error || 'Erro ao comprar item')
            enqueueSnackbar(
                `${item.name} comprado${buyingFor ? ` para ${buyingFor}` : ''} por ${formatPrice(priceOf(item))}`,
                { variant: 'success' }
            )
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao processar a compra'), { variant: 'error' })
        } finally {
            setBuying(null)
        }
    }

    return (
        <>
            <Drawer
                anchor="right"
                open={open}
                onClose={onClose}
                PaperProps={{ sx: { width: { xs: '100%', sm: 480 }, bgcolor: 'background.paper' } }}
            >
                <Box
                    sx={{
                        p: 2,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                        borderBottom: '1px solid',
                        borderColor: 'divider'
                    }}
                >
                    <Storefront sx={{ color: 'text.secondary' }} />
                    <Typography variant="h6" component="h2" sx={{ mr: 'auto' }}>
                        {title}
                    </Typography>
                    {buyer && (
                        <Box sx={{ textAlign: 'right' }}>
                            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                                {buyingFor ? `Saldo de ${buyingFor}` : 'Seu saldo'}
                            </Typography>
                            <Typography sx={{ fontFamily: font.mono, fontSize: 18, fontWeight: 600 }}>
                                {formatPrice(money)}
                            </Typography>
                        </Box>
                    )}
                    <IconButton onClick={onClose} aria-label="Fechar a loja">
                        <Close />
                    </IconButton>
                </Box>

                {toolbar && <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>{toolbar}</Box>}

                {buyer && (
                    <Tabs
                        value={upgrading ? 'upgrade' : 'buy'}
                        onChange={(_, value) => {
                            setTab(value as 'buy' | 'upgrade')
                        }}
                        variant="fullWidth"
                        sx={{ borderBottom: '1px solid', borderColor: 'divider' }}
                    >
                        <Tab value="buy" label="Comprar" />
                        <Tab value="upgrade" label="Melhorar equipamento" />
                    </Tabs>
                )}

                {!upgrading && items.length > 0 && (
                    <Box
                        sx={{
                            p: 2,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 1.25,
                            borderBottom: '1px solid',
                            borderColor: 'divider'
                        }}
                    >
                        <Box sx={{ display: 'flex', gap: 1 }}>
                            <TextField
                                size="small"
                                fullWidth
                                label="Buscar"
                                value={filter.search}
                                onChange={event => {
                                    patch({ search: event.target.value })
                                }}
                            />
                            <TextField
                                select
                                size="small"
                                label="Ordem"
                                value={filter.sort}
                                onChange={event => {
                                    patch({ sort: event.target.value as ShopSort })
                                }}
                                sx={{ minWidth: 150 }}
                            >
                                {(Object.keys(SORT_LABEL) as ShopSort[]).map(sort => (
                                    <MenuItem key={sort} value={sort}>
                                        {SORT_LABEL[sort]}
                                    </MenuItem>
                                ))}
                            </TextField>
                        </Box>
                        <Box
                            role="group"
                            aria-label="Filtrar por tipo"
                            sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}
                        >
                            {(['all', ...kinds] as Array<ShopKind | 'all'>).map(kind => (
                                <Chip
                                    key={kind}
                                    size="small"
                                    clickable
                                    color={activeFilter.kind === kind ? 'primary' : 'default'}
                                    variant={activeFilter.kind === kind ? 'filled' : 'outlined'}
                                    label={
                                        kind === 'all'
                                            ? `Tudo (${items.length})`
                                            : `${SHOP_KIND_LABEL[kind]} (${
                                                  items.filter(item => shopKind(item.perkType) === kind).length
                                              })`
                                    }
                                    onClick={() => {
                                        patch({ kind })
                                    }}
                                />
                            ))}
                        </Box>
                        {buyer && (
                            <FormControlLabel
                                control={
                                    <Switch
                                        size="small"
                                        checked={filter.affordableOnly}
                                        onChange={event => {
                                            patch({ affordableOnly: event.target.checked })
                                        }}
                                    />
                                }
                                label={
                                    <Typography variant="body2">
                                        {buyingFor ? `Só o que ${buyingFor} pode pagar` : 'Só o que posso pagar'}
                                    </Typography>
                                }
                            />
                        )}
                    </Box>
                )}

                <Box sx={{ p: 2, flex: 1, overflow: 'auto' }}>
                    {upgrading && buyer ? (
                        <ShopUpgrades
                            campaignId={campaign.id}
                            sheet={buyer}
                            buyingFor={buyingFor}
                            formatPrice={formatPrice}
                            currency={shop?.currency}
                        />
                    ) : visible.length === 0 ? (
                        <Box sx={{ textAlign: 'center', py: 4 }}>
                            <Typography color="text.secondary">
                                {items.length === 0 ? emptyText : 'Nenhum item com esses filtros.'}
                            </Typography>
                            {items.length > 0 && (
                                <Button
                                    sx={{ mt: 1 }}
                                    onClick={() => {
                                        setFilter(EMPTY_SHOP_FILTER)
                                    }}
                                >
                                    Limpar filtros
                                </Button>
                            )}
                        </Box>
                    ) : (
                        <Box component="ul" sx={{ m: 0, p: 0, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                            {visible.map(item => (
                                <ShopItemCard
                                    key={item.id}
                                    item={item}
                                    price={formatPrice(priceOf(item))}
                                    missing={missingOf(item)}
                                    restriction={restrictionOf(item)}
                                    busy={buying === item.id}
                                    onView={() => {
                                        setViewing(item)
                                    }}
                                    onBuy={
                                        buyer
                                            ? () => {
                                                  setConfirming(item)
                                              }
                                            : undefined
                                    }
                                    load={loadOf(item)}
                                    manage={manageItem?.(item)}
                                    quantityField={editQuantity?.(item)}
                                />
                            ))}
                        </Box>
                    )}
                </Box>
            </Drawer>

            {viewing && (
                <ShopItemDetails
                    item={viewing}
                    price={formatPrice(priceOf(viewing))}
                    blocked={
                        items.some(item => item.id === viewing.id)
                            ? blockedOf(viewing)
                            : 'Esse item não está mais na loja'
                    }
                    onClose={() => {
                        setViewing(null)
                    }}
                    onBuy={
                        buyer
                            ? () => {
                                  setConfirming(viewing)
                                  setViewing(null)
                              }
                            : undefined
                    }
                />
            )}

            {confirming && buyer && (
                <Dialog
                    open
                    onClose={() => {
                        setConfirming(null)
                    }}
                    maxWidth="xs"
                    fullWidth
                >
                    <DialogTitle>
                        Comprar {confirming.name}
                        {buyingFor ? ` para ${buyingFor}` : ''}?
                    </DialogTitle>
                    <DialogContent>
                        <Typography>
                            Preço:{' '}
                            <Box component="strong" sx={{ fontFamily: font.mono }}>
                                {formatPrice(priceOf(confirming))}
                            </Box>
                        </Typography>
                        <Typography color="text.secondary">
                            Saldo depois da compra:{' '}
                            <Box component="span" sx={{ fontFamily: font.mono }}>
                                {formatPrice(Math.max(0, money - priceOf(confirming)))}
                            </Box>
                        </Typography>
                        {buyingFor && (
                            <Typography sx={{ mt: 1 }} color="warning.light">
                                A compra é de verdade: sai o dinheiro e o item entra na ficha.
                            </Typography>
                        )}
                    </DialogContent>
                    <DialogActions>
                        <Button
                            color="secondary"
                            onClick={() => {
                                setConfirming(null)
                            }}
                        >
                            Cancelar
                        </Button>
                        <Button
                            variant="contained"
                            disabled={money < priceOf(confirming)}
                            onClick={() => {
                                void buy(confirming)
                            }}
                        >
                            Confirmar compra
                        </Button>
                    </DialogActions>
                </Dialog>
            )}
        </>
    )
}
