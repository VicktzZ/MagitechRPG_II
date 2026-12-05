'use client';

import { Close, Edit } from '@mui/icons-material';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Typography, useMediaQuery, useTheme } from '@mui/material';
import { font } from '@themes/tokens';
import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import type { InventoryItemType } from '../../../playerDashboard/inventory/inventoryTypes';
import { getItemTypeConfig } from '../../../playerDashboard/inventory/itemTypeConfig';
import { inventoryDetails } from './inventoryDetails';
import { applyItemDraft, hasAccessoryMods, itemDraft, validateItemDraft, type ItemDraft } from './inventoryEdit';
import InventoryItemForm from './InventoryItemForm';

export interface InventorySelection {
    item: any;
    type: InventoryItemType;
    /** Posição do item na lista da ficha (o modal acompanha a lista, então o que o mestre salva aparece na hora) */
    index?: number;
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
    /** Com ele o modal ganha o botão "Editar"; recebe o item já com os valores novos */
    onSave?: (next: Record<string, any>) => Promise<void> | void;
}

export default function InventoryDetailsDialog({ selection, weightUnit, onClose, onSave }: InventoryDetailsDialogProps): ReactElement | null {
    const theme = useTheme();
    const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
    const [ editing, setEditing ] = useState(false);
    const [ draft, setDraft ] = useState<ItemDraft>({});
    const [ saving, setSaving ] = useState(false);

    // outro item (ou fechar) volta ao modo de leitura
    const target = selection ? `${selection.type}:${selection.index ?? selection.item?.id ?? selection.item?.name}` : '';
    useEffect(() => {
        setEditing(false);
    }, [ target ]);

    if (!selection) return null;

    const errors = editing ? validateItemDraft(draft, selection.type) : {};
    const startEditing = (): void => {
        setDraft(itemDraft(selection.item, selection.type));
        setEditing(true);
    };
    const save = async (): Promise<void> => {
        if (!onSave || Object.keys(errors).length > 0) return;
        setSaving(true);
        try {
            await onSave(applyItemDraft(selection.item, selection.type, draft));
            setEditing(false);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open onClose={onClose} fullWidth maxWidth="sm" fullScreen={fullScreen} aria-labelledby="inventory-details-title">
            <DialogTitle id="inventory-details-title" sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                    {selection.item.name}
                    <Typography variant="caption" color="text.secondary" component="span" sx={{ display: 'block' }}>
                        {editing ? `Editando · ${getItemTypeConfig(selection.type).label}` : getItemTypeConfig(selection.type).label}
                    </Typography>
                </Box>
                {onSave && !editing && (
                    <Button size="small" color="secondary" startIcon={<Edit fontSize="small" />} onClick={startEditing}>Editar</Button>
                )}
                <IconButton aria-label="Fechar detalhes" onClick={onClose} size="small"><Close /></IconButton>
            </DialogTitle>
            <DialogContent dividers>
                {editing ? (
                    <InventoryItemForm
                        type={selection.type}
                        draft={draft}
                        errors={errors}
                        hasAccessories={selection.type === 'weapon' && hasAccessoryMods(selection.item)}
                        onChange={(key, value) => { setDraft(current => ({ ...current, [key]: value })); }}
                    />
                ) : (
                    <InventoryDetailsBody item={selection.item} type={selection.type} weightUnit={weightUnit} />
                )}
            </DialogContent>
            {editing && (
                <DialogActions>
                    <Button color="secondary" onClick={() => { setEditing(false); }} disabled={saving}>Cancelar</Button>
                    <Button variant="contained" onClick={() => { void save(); }} disabled={saving || Object.keys(errors).length > 0}>
                        {saving ? 'Salvando...' : 'Salvar'}
                    </Button>
                </DialogActions>
            )}
        </Dialog>
    );
}
