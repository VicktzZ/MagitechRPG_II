'use client'

import { useState, useEffect } from 'react'
import ShopStock, { type StockItem } from './ShopStock'
import ShopStockOptions from './ShopStockOptions'
import {
    alpha,
    Avatar,
    Box,
    Button,
    Checkbox,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    List,
    ListItem,
    ListItemAvatar,
    ListItemText,
    Slider,
    Typography
} from '@mui/material'
import StorefrontIcon from '@mui/icons-material/Storefront'
import RefreshIcon from '@mui/icons-material/Refresh'
import { color } from '@themes/tokens'
import { useSnackbar } from 'notistack'
import { PerkTypeEnum } from '@enums/rogueliteEnum'
import type { PlayerInfo, ShopConfig } from './types'
import { RARITY_OPTIONS, DEFAULT_SHOP_CONFIG } from './constants'
import { manualStock, MAX_SHOP_ITEMS } from '@utils/shop'

interface ShopDialogProps {
    open: boolean
    onClose: () => void
    players: PlayerInfo[]
    campaignId: string
    existingShop?: Partial<ShopConfig> & { isOpen?: boolean; items?: StockItem[] }
}

export default function ShopDialog({ open, onClose, players, campaignId, existingShop }: ShopDialogProps) {
    const { enqueueSnackbar } = useSnackbar()
    const [shopConfig, setShopConfig] = useState<ShopConfig>(DEFAULT_SHOP_CONFIG)
    const [isUpdating, setIsUpdating] = useState(false)
    const [isGenerating, setIsGenerating] = useState(false)
    /** Reabrir troca o estoque inteiro: o primeiro clique só pede a confirmação */
    const [confirmingReopen, setConfirmingReopen] = useState(false)
    const isShopOpen = existingShop?.isOpen ?? false

    const currency = shopConfig.currency ?? 'SCRAP'
    // Na quantidade manual o total da loja é a soma das categorias, e não o controle deslizante
    const manual = Boolean(shopConfig.manualCounts) && shopConfig.types.length > 0
    const configToSend: ShopConfig = {
        ...shopConfig,
        manualCounts: manual,
        ...(manual ? manualStock(shopConfig.types, shopConfig.typeWeights) : {})
    }
    const invalidTotal = configToSend.itemCount < 1 || configToSend.itemCount > MAX_SHOP_ITEMS

    /** Gera o estoque no servidor; a lista chega pela campanha em tempo real. `refresh` troca o que já havia */
    const generateStock = async (refresh: boolean): Promise<void> => {
        setIsGenerating(true)
        try {
            const response = await fetch(`/api/campaign/${campaignId}/shop/items${refresh ? '?refresh=true' : ''}`)
            const result = await response.json()
            if (!result.success) {
                enqueueSnackbar(result.message || result.error || 'Não deu para gerar os itens', { variant: 'warning' })
            } else if (result.warning) {
                enqueueSnackbar(result.warning, { variant: 'warning', autoHideDuration: 10000 })
            }
        } catch (error) {
            console.error('Erro ao gerar itens da loja:', error)
            enqueueSnackbar('Erro ao gerar os itens da loja', { variant: 'error' })
        } finally {
            setIsGenerating(false)
        }
    }

    // Carrega configuração existente ao abrir
    useEffect(() => {
        setConfirmingReopen(false)
        if (open && existingShop) {
            setShopConfig({
                itemCount: existingShop.itemCount ?? 5,
                rarities: existingShop.rarities ?? [],
                types: existingShop.types ?? [],
                itemKinds: existingShop.itemKinds ?? [],
                priceMultiplier: existingShop.priceMultiplier ?? 1.0,
                currency: existingShop.currency ?? DEFAULT_SHOP_CONFIG.currency,
                visibleToAll: existingShop.visibleToAll ?? true,
                visibleToPlayers: existingShop.visibleToPlayers ?? [],
                depletes: existingShop.depletes ?? true,
                typeWeights: existingShop.typeWeights ?? {},
                manualCounts: existingShop.manualCounts ?? false,
                accessoryChance: existingShop.accessoryChance ?? 0,
                accessoryMultiplier: existingShop.accessoryMultiplier ?? 1
            })
        }
        // Só ao abrir o diálogo: a campanha muda o tempo todo e relê-la aqui apagava o que o mestre estava configurando
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open])

    const handleToggleShop = async (openShop: boolean) => {
        setIsUpdating(true)
        try {
            const response = await fetch(`/api/campaign/${campaignId}/shop`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    isOpen: openShop,
                    config: openShop ? configToSend : undefined
                })
            })

            const result = await response.json()

            if (!response.ok) {
                throw new Error(result.error || 'Erro ao atualizar loja')
            }

            const done =
                openShop && isShopOpen
                    ? 'Loja reaberta com as configurações atuais!'
                    : result.message || (openShop ? 'Loja aberta para os jogadores!' : 'Loja fechada.')
            enqueueSnackbar(done, { variant: 'success' })

            if (openShop) {
                await generateStock(false)
            }

            // Fecha o dialog após a ação
            onClose()
        } catch (error) {
            console.error('Erro ao atualizar loja:', error)
            enqueueSnackbar(error instanceof Error ? error.message : 'Erro ao atualizar loja', { variant: 'error' })
        } finally {
            setIsUpdating(false)
            setConfirmingReopen(false)
        }
    }

    const handleClose = () => {
        if (!isUpdating) {
            onClose()
        }
    }

    return (
        <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
            <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <StorefrontIcon sx={{ color: 'text.secondary' }} />
                Gerenciar Loja
                {isShopOpen && (
                    <Chip
                        label="Aberta"
                        size="small"
                        sx={{ ml: 1, bgcolor: theme => alpha(theme.palette.success.main, 0.14), color: 'success.main' }}
                    />
                )}
            </DialogTitle>
            <DialogContent>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, mt: 1 }}>
                    {/* Status da loja */}
                    <Box
                        sx={{
                            p: 2,
                            bgcolor: isShopOpen ? alpha(color.success, 0.1) : 'background.raised',
                            borderRadius: 2,
                            border: '1px solid',
                            borderColor: isShopOpen ? 'success.main' : 'divider'
                        }}
                    >
                        <Typography
                            variant="subtitle2"
                            sx={{
                                mb: 1,
                                fontWeight: 700,
                                color: isShopOpen ? 'success.main' : 'text.primary'
                            }}
                        >
                            Status da Loja: {isShopOpen ? 'aberta' : 'fechada'}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            {isShopOpen
                                ? 'A loja está aberta. Os jogadores podem comprar itens.'
                                : 'A loja está fechada. Configure e abra para os jogadores.'}
                        </Typography>
                    </Box>

                    {/* Quantidade de itens */}
                    <Box>
                        <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.primary' }}>
                            Quantidade de itens na loja: <strong>{configToSend.itemCount}</strong>
                            {manual ? ' (soma das categorias)' : ''}
                        </Typography>
                        <Slider
                            value={configToSend.itemCount}
                            disabled={manual}
                            onChange={(_, value) => setShopConfig(prev => ({ ...prev, itemCount: value as number }))}
                            min={1}
                            max={99}
                            step={1}
                            marks={[1, 25, 50, 75, 99].map(value => ({ value, label: String(value) }))}
                            valueLabelDisplay="auto"
                            sx={{ color: 'primary.main' }}
                        />
                    </Box>

                    {/* Multiplicador de preço */}
                    <Box>
                        <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.primary' }}>
                            Multiplicador de preço: <strong>{shopConfig.priceMultiplier}x</strong>
                        </Typography>
                        <Slider
                            value={shopConfig.priceMultiplier}
                            onChange={(_, value) =>
                                setShopConfig(prev => ({ ...prev, priceMultiplier: value as number }))
                            }
                            min={0.5}
                            max={3.0}
                            step={0.1}
                            marks={[
                                { value: 0.5, label: '0.5x' },
                                { value: 1, label: '1x' },
                                { value: 2, label: '2x' },
                                { value: 3, label: '3x' }
                            ]}
                            valueLabelDisplay="auto"
                            sx={{ color: 'primary.main' }}
                        />
                    </Box>

                    <Box>
                        <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.primary' }}>
                            Moeda da loja
                        </Typography>
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                            <Chip
                                label="¢ Sucata"
                                size="small"
                                onClick={() => setShopConfig(prev => ({ ...prev, currency: 'SCRAP' }))}
                                sx={{
                                    cursor: 'pointer',
                                    bgcolor: currency === 'SCRAP' ? color.amberSubtle : 'background.raised',
                                    color: currency === 'SCRAP' ? 'text.primary' : 'text.secondary',
                                    border: '1px solid',
                                    borderColor: currency === 'SCRAP' ? color.amberLine : 'transparent'
                                }}
                            />
                            <Chip
                                label="¥ Ienes (x1000)"
                                size="small"
                                onClick={() => setShopConfig(prev => ({ ...prev, currency: 'YEN' }))}
                                sx={{
                                    cursor: 'pointer',
                                    bgcolor: currency === 'YEN' ? color.amberSubtle : 'background.raised',
                                    color: currency === 'YEN' ? 'text.primary' : 'text.secondary',
                                    border: '1px solid',
                                    borderColor: currency === 'YEN' ? color.amberLine : 'transparent'
                                }}
                            />
                        </Box>
                    </Box>

                    {/* Filtros de raridade */}
                    <Box>
                        <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.primary' }}>
                            Raridades permitidas (vazio = todas)
                        </Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                            {RARITY_OPTIONS.map(rarity => (
                                <Chip
                                    key={rarity}
                                    label={rarity}
                                    size="small"
                                    onClick={() => {
                                        const newRarities = shopConfig.rarities.includes(rarity)
                                            ? shopConfig.rarities.filter(r => r !== rarity)
                                            : [...shopConfig.rarities, rarity]
                                        setShopConfig(prev => ({ ...prev, rarities: newRarities }))
                                    }}
                                    sx={{
                                        bgcolor: shopConfig.rarities.includes(rarity)
                                            ? color.amberSubtle
                                            : 'background.raised',
                                        color: shopConfig.rarities.includes(rarity) ? 'text.primary' : 'text.secondary',
                                        fontWeight: shopConfig.rarities.includes(rarity) ? 600 : 400,
                                        cursor: 'pointer',
                                        border: '1px solid',
                                        borderColor: shopConfig.rarities.includes(rarity)
                                            ? color.amberLine
                                            : 'transparent'
                                    }}
                                />
                            ))}
                        </Box>
                    </Box>

                    {/* Filtros de tipos de perks */}
                    <Box>
                        <Typography variant="subtitle2" sx={{ mb: 1, color: 'text.primary' }}>
                            Tipos de itens permitidos (vazio = todos)
                        </Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                            {Object.entries(PerkTypeEnum)
                                .filter(
                                    ([key]) =>
                                        ![
                                            'FOGO',
                                            'ÁGUA',
                                            'AR',
                                            'TERRA',
                                            'ELETRICIDADE',
                                            'LUZ',
                                            'TREVAS',
                                            'NÃO-ELEMENTAL',
                                            'SANGUE',
                                            'VÁCUO',
                                            'EXPLOSÃO',
                                            'TÓXICO',
                                            'RADIAÇÃO',
                                            'PSÍQUICO'
                                        ].includes(key)
                                )
                                .map(([key, value]) => (
                                    <Chip
                                        key={key}
                                        label={value}
                                        size="small"
                                        onClick={() => {
                                            const newTypes = shopConfig.types.includes(value)
                                                ? shopConfig.types.filter(t => t !== value)
                                                : [...shopConfig.types, value]
                                            setShopConfig(prev => ({ ...prev, types: newTypes }))
                                        }}
                                        sx={{
                                            bgcolor: shopConfig.types.includes(value)
                                                ? color.amberSubtle
                                                : 'background.raised',
                                            color: shopConfig.types.includes(value) ? 'text.primary' : 'text.secondary',
                                            fontWeight: shopConfig.types.includes(value) ? 600 : 400,
                                            cursor: 'pointer',
                                            border: '1px solid',
                                            borderColor: shopConfig.types.includes(value)
                                                ? color.amberLine
                                                : 'transparent'
                                        }}
                                    />
                                ))}
                        </Box>
                    </Box>

                    <ShopStockOptions
                        config={shopConfig}
                        onChange={change => setShopConfig(prev => ({ ...prev, ...change }))}
                    />

                    {/* Visibilidade */}
                    <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 2 }}>
                        <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
                            Visibilidade da Loja
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                            <Checkbox
                                checked={shopConfig.visibleToAll}
                                onChange={e =>
                                    setShopConfig(prev => ({
                                        ...prev,
                                        visibleToAll: e.target.checked,
                                        visibleToPlayers: e.target.checked ? [] : prev.visibleToPlayers
                                    }))
                                }
                            />
                            <Typography variant="body2">Visível para todos os jogadores</Typography>
                        </Box>
                        {!shopConfig.visibleToAll && (
                            <Box
                                sx={{
                                    ml: 4,
                                    mt: 1,
                                    maxHeight: 150,
                                    overflow: 'auto',
                                    border: '1px solid',
                                    borderColor: 'divider',
                                    borderRadius: 1
                                }}
                            >
                                <List dense>
                                    {players.map(player => (
                                        <ListItem
                                            key={player.id}
                                            button
                                            onClick={() => {
                                                const isSelected = shopConfig.visibleToPlayers.includes(player.id)
                                                setShopConfig(prev => ({
                                                    ...prev,
                                                    visibleToPlayers: isSelected
                                                        ? prev.visibleToPlayers.filter(id => id !== player.id)
                                                        : [...prev.visibleToPlayers, player.id]
                                                }))
                                            }}
                                        >
                                            <Checkbox
                                                checked={shopConfig.visibleToPlayers.includes(player.id)}
                                                size="small"
                                            />
                                            <ListItemAvatar>
                                                <Avatar src={player.avatar} sx={{ width: 24, height: 24 }} />
                                            </ListItemAvatar>
                                            <ListItemText primary={player.charsheet?.name || player.name} />
                                        </ListItem>
                                    ))}
                                </List>
                            </Box>
                        )}
                    </Box>

                    {/* Visualização dos itens da loja */}
                    {isShopOpen && (
                        <ShopStock
                            campaignId={campaignId}
                            items={existingShop?.items ?? []}
                            currencySymbol={existingShop?.currency === 'YEN' ? 'mil ¥' : '¢'}
                            onRegenerate={async () => await generateStock(true)}
                            regenerating={isGenerating}
                            priceMultiplier={existingShop?.priceMultiplier ?? 1}
                        />
                    )}
                </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2, gap: 1, flexWrap: 'wrap' }}>
                {isShopOpen && confirmingReopen && (
                    <Typography variant="body2" color="warning.light" sx={{ mr: 'auto' }}>
                        Reabrir troca todo o estoque, inclusive o que você editou.
                    </Typography>
                )}
                <Button onClick={handleClose} disabled={isUpdating} variant="outlined">
                    Cancelar
                </Button>
                {isShopOpen && (
                    <Button
                        onClick={() => {
                            if (confirmingReopen) void handleToggleShop(true)
                            else setConfirmingReopen(true)
                        }}
                        variant={confirmingReopen ? 'contained' : 'outlined'}
                        disabled={isUpdating || invalidTotal}
                        startIcon={<RefreshIcon />}
                    >
                        {!confirmingReopen ? 'Reabrir loja' : isUpdating ? 'Reabrindo...' : 'Sim, reabrir'}
                    </Button>
                )}
                {isShopOpen ? (
                    <Button
                        onClick={async () => {
                            setConfirmingReopen(false)
                            await handleToggleShop(false)
                        }}
                        variant="contained"
                        disabled={isUpdating}
                        startIcon={isUpdating ? <CircularProgress size={20} /> : <StorefrontIcon />}
                        sx={{
                            bgcolor: 'error.main',
                            color: 'error.contrastText',
                            '&:hover': { bgcolor: 'error.dark' }
                        }}
                    >
                        {isUpdating && !confirmingReopen ? 'Fechando...' : 'Fechar Loja'}
                    </Button>
                ) : (
                    <Button
                        onClick={async () => await handleToggleShop(true)}
                        variant="contained"
                        disabled={isUpdating || invalidTotal}
                        startIcon={isUpdating ? <CircularProgress size={20} /> : <StorefrontIcon />}
                        sx={{
                            bgcolor: 'success.main',
                            color: 'success.contrastText',
                            '&:hover': { bgcolor: 'success.dark' }
                        }}
                    >
                        {isUpdating ? 'Abrindo...' : 'Abrir Loja'}
                    </Button>
                )}
            </DialogActions>
        </Dialog>
    )
}
