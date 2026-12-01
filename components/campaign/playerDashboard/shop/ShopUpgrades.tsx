'use client'

import { Upgrade } from '@mui/icons-material'
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'
import { font } from '@themes/tokens'
import { errorMessage } from '@utils/errors'
import { toSheetMoney } from '@utils/shop'
import { upgradeOptions, type UpgradeOption, type UpgradeSheet } from '@utils/shopUpgrade'
import { useSnackbar } from 'notistack'
import { useState, type ReactElement } from 'react'
import { RarityMark } from './ShopItemCard'

interface ShopUpgradesProps {
    campaignId: string
    sheet: UpgradeSheet & { id: string }
    /** O mestre melhorando o item de um jogador */
    buyingFor?: string
    formatPrice: (value: number) => string
    /** A moeda da loja, para pôr o custo na unidade do dinheiro da ficha */
    currency?: unknown
}

/** Subir a raridade das armas e armaduras da ficha: mostra o antes e o depois, o custo e pede confirmação. Quem decide é o servidor */
export default function ShopUpgrades({
    campaignId,
    sheet,
    buyingFor,
    formatPrice,
    currency
}: ShopUpgradesProps): ReactElement {
    const { enqueueSnackbar } = useSnackbar()
    const [confirming, setConfirming] = useState<UpgradeOption | null>(null)
    const [saving, setSaving] = useState(false)

    const options = upgradeOptions(sheet)
    const money = Number(sheet.inventory?.money ?? 0)
    const costOf = (option: UpgradeOption): number => toSheetMoney(option.cost, currency)

    const upgrade = async (option: UpgradeOption): Promise<void> => {
        setConfirming(null)
        setSaving(true)
        try {
            const response = await fetch(`/api/campaign/${campaignId}/shop/upgrade`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    charsheetId: sheet.id,
                    kind: option.kind,
                    key: option.key,
                    fromRarity: option.rarity
                })
            })
            const result = await response.json().catch(() => ({}))
            if (!response.ok || !result.success)
                throw new Error(result.message || result.error || 'Erro ao melhorar o item')
            enqueueSnackbar(`${option.name} agora é ${option.next}`, { variant: 'success' })
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao melhorar o item'), { variant: 'error' })
        } finally {
            setSaving(false)
        }
    }

    if (options.length === 0) {
        return (
            <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                Nenhuma arma ou armadura para melhorar. Sobem Comum, Incomum, Raro, Épico e Lendário.
            </Typography>
        )
    }

    return (
        <>
            <Box component="ul" sx={{ m: 0, p: 0, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {options.map((option, index) => (
                    <Box
                        component="li"
                        key={`${option.kind}:${option.key}:${index}`}
                        sx={{
                            listStyle: 'none',
                            p: 1.5,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 1,
                            bgcolor: 'background.raised',
                            border: '1px solid',
                            borderColor: 'divider',
                            borderRadius: 2
                        }}
                    >
                        <Box
                            sx={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                gap: 1.5,
                                alignItems: 'flex-start'
                            }}
                        >
                            <Box>
                                <Typography sx={{ fontFamily: font.display, fontWeight: 600 }}>
                                    {option.name}
                                </Typography>
                                <Typography
                                    component="p"
                                    sx={{ fontSize: 12, color: 'text.secondary', display: 'flex', gap: 0.75 }}
                                >
                                    <RarityMark rarity={option.rarity} />
                                    <span aria-label="para">→</span>
                                    <RarityMark rarity={option.next} />
                                </Typography>
                            </Box>
                            <Typography
                                sx={{
                                    fontFamily: font.mono,
                                    fontSize: 18,
                                    fontWeight: 600,
                                    whiteSpace: 'nowrap',
                                    color: money < costOf(option) ? 'error.light' : 'text.primary'
                                }}
                            >
                                {formatPrice(costOf(option))}
                            </Typography>
                        </Box>
                        {option.changes.map(change => (
                            <Typography key={change} sx={{ fontSize: 13, fontFamily: font.mono }}>
                                {change}
                            </Typography>
                        ))}
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            {money < costOf(option) && (
                                <Typography sx={{ fontSize: 12, color: 'error.light', fontWeight: 600 }}>
                                    Faltam {formatPrice(costOf(option) - money)}
                                </Typography>
                            )}
                            <Button
                                size="small"
                                variant="contained"
                                startIcon={<Upgrade />}
                                disabled={saving || money < costOf(option)}
                                onClick={() => {
                                    setConfirming(option)
                                }}
                                aria-label={`Melhorar ${option.name} para ${option.next}`}
                                sx={{ ml: 'auto' }}
                            >
                                Melhorar
                            </Button>
                        </Box>
                    </Box>
                ))}
            </Box>

            {confirming && (
                <Dialog
                    open
                    onClose={() => {
                        setConfirming(null)
                    }}
                    maxWidth="xs"
                    fullWidth
                >
                    <DialogTitle>
                        Melhorar {confirming.name}
                        {buyingFor ? ` de ${buyingFor}` : ''}?
                    </DialogTitle>
                    <DialogContent>
                        <Typography>
                            {confirming.rarity} → {confirming.next}
                        </Typography>
                        {confirming.changes.map(change => (
                            <Typography key={change} sx={{ fontFamily: font.mono }}>
                                {change}
                            </Typography>
                        ))}
                        <Typography sx={{ mt: 1 }}>
                            Custo: <strong>{formatPrice(costOf(confirming))}</strong>
                        </Typography>
                        <Typography color="text.secondary">
                            Saldo depois: {formatPrice(Math.max(0, money - costOf(confirming)))}
                        </Typography>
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
                            disabled={money < costOf(confirming)}
                            onClick={() => {
                                void upgrade(confirming)
                            }}
                        >
                            Confirmar
                        </Button>
                    </DialogActions>
                </Dialog>
            )}
        </>
    )
}
