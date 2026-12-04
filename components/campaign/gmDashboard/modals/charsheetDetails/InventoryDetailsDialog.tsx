'use client';

import { Close } from '@mui/icons-material';
import { Box, Dialog, DialogContent, DialogTitle, IconButton, Typography, useMediaQuery, useTheme } from '@mui/material';
import { font } from '@themes/tokens';
import type { ReactElement, ReactNode } from 'react';
import type { InventoryItemType } from '../../../playerDashboard/inventory/inventoryTypes';
import { getItemTypeConfig } from '../../../playerDashboard/inventory/itemTypeConfig';
import { inventoryDetails } from './inventoryDetails';

export interface InventorySelection {
    item: any;
    type: InventoryItemType;
}

function Block({ title, children }: { title: string; children: ReactNode }): ReactElement {
    return (
        <Box>
            <Typography variant="subtitle2" component="h3" sx={{ mb: 0.5 }}>{title}</Typography>
            {children}
        </Box>
    );
}

function Lines({ lines }: { lines: string[] }): ReactElement {
    return (
        <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {lines.map((line, index) => (
                <Typography key={index} component="li" variant="body2" sx={{ overflowWrap: 'anywhere' }}>{line}</Typography>
            ))}
        </Box>
    );
}

/** O corpo do modal (separado do `Dialog`, que não renderiza no teste de servidor) */
export function InventoryDetailsBody({ item, type, weightUnit }: InventorySelection & { weightUnit: string }): ReactElement {
    const { stats, description, effects, accessories } = inventoryDetails(item, type, weightUnit);

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 150px), 1fr))', gap: 1.5 }}>
                {stats.map(stat => (
                    <Box key={stat.label}>
                        <Typography component="dt" variant="caption" color="text.secondary">{stat.label}</Typography>
                        <Typography component="dd" sx={{ m: 0, fontFamily: font.mono, fontSize: 14, overflowWrap: 'anywhere' }}>{stat.value}</Typography>
                    </Box>
                ))}
            </Box>
            {description && (
                <Block title="Descrição">
                    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, overflowWrap: 'anywhere' }}>{description}</Typography>
                </Block>
            )}
            {effects.length > 0 && <Block title="Efeitos"><Lines lines={effects} /></Block>}
            {accessories.length > 0 && <Block title="Acessórios"><Lines lines={accessories} /></Block>}
        </Box>
    );
}

interface InventoryDetailsDialogProps {
    selection: InventorySelection | null;
    weightUnit: string;
    onClose: () => void;
}

export default function InventoryDetailsDialog({ selection, weightUnit, onClose }: InventoryDetailsDialogProps): ReactElement | null {
    const theme = useTheme();
    const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
    if (!selection) return null;

    return (
        <Dialog open onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen} aria-labelledby="inventory-details-title">
            <DialogTitle id="inventory-details-title" sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                    {selection.item.name}
                    <Typography variant="caption" color="text.secondary" component="span" sx={{ display: 'block' }}>
                        {getItemTypeConfig(selection.type).label}
                    </Typography>
                </Box>
                <IconButton aria-label="Fechar detalhes" onClick={onClose} size="small"><Close /></IconButton>
            </DialogTitle>
            <DialogContent dividers>
                <InventoryDetailsBody item={selection.item} type={selection.type} weightUnit={weightUnit} />
            </DialogContent>
        </Dialog>
    );
}
