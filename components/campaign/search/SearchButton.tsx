'use client'

import { Search } from '@mui/icons-material'
import { Box, Button } from '@mui/material'
import type { ReactElement } from 'react'
import { useSearch } from './SearchProvider'

/** O botão "Pesquisar" do dock: no celular é só o ícone (não há Ctrl+K) */
export default function SearchButton(): ReactElement | null {
    const search = useSearch()
    if (!search) return null

    return (
        <Button
            variant="outlined"
            color="secondary"
            onClick={search.open}
            aria-label="Pesquisar na campanha (Ctrl+K)"
            title="Pesquisar (Ctrl+K)"
            sx={{
                alignSelf: 'flex-end',
                minWidth: 44,
                minHeight: 44,
                px: { xs: 1, sm: 2 },
                gap: 1,
                flexShrink: 0,
                bgcolor: 'background.paper',
                '&:hover': { bgcolor: 'background.raised' }
            }}
        >
            <Search fontSize="small" />
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' }, textTransform: 'none' }}>
                Pesquisar
            </Box>
        </Button>
    )
}
