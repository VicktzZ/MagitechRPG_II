'use client'

import { useCampaignContext, useCampaignCurrentCharsheetContext } from '@contexts'
import { Storefront } from '@mui/icons-material'
import { Badge, IconButton, Tooltip } from '@mui/material'
import { canSeeShop } from '@utils/shop'
import { useSession } from 'next-auth/react'
import { useState, type ReactElement } from 'react'
import { command } from '../search/commands'
import { SearchSource } from '../search/SearchProvider'
import ShopPanel from './shop/ShopPanel'

/** A loja do jogador: o botão flutuante que abre a vitrine (`ShopPanel`), só com a loja aberta e visível para ele */
export default function ShopDrawer(): ReactElement | null {
    const { campaign, isUserGM } = useCampaignContext()
    const { charsheet } = useCampaignCurrentCharsheetContext()
    const { data: session } = useSession()
    const [open, setOpen] = useState(false)

    const shop = campaign?.shop
    if (!shop?.isOpen || !canSeeShop(shop, session?.user?.id, Boolean(isUserGM))) return null

    const count = shop.items?.length ?? 0

    return (
        <>
            <SearchSource source="player:shop" build={() => [ command('player:shop', 'Ir para', 'Loja', () => { setOpen(true) }, { keywords: 'comprar vender melhorar', suggested: true }) ]} />
            <Tooltip title="Loja aberta" placement="left">
                <Badge
                    badgeContent={count}
                    color="success"
                    sx={{ position: 'fixed', bottom: 80, right: 20, zIndex: 1000 }}
                >
                    <IconButton
                        onClick={() => {
                            setOpen(true)
                        }}
                        aria-label={`Abrir a loja (${count} itens)`}
                        sx={{
                            width: 56,
                            height: 56,
                            bgcolor: 'primary.main',
                            color: 'primary.contrastText',
                            '&:hover': { bgcolor: 'primary.light' }
                        }}
                    >
                        <Storefront />
                    </IconButton>
                </Badge>
            </Tooltip>

            <ShopPanel
                open={open}
                onClose={() => {
                    setOpen(false)
                }}
                buyer={charsheet ?? null}
            />
        </>
    )
}
