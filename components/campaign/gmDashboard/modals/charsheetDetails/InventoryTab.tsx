'use client';

import { Delete, InfoOutlined } from '@mui/icons-material';
import { Box, Button, IconButton, Typography } from '@mui/material';
import type { Armor, Item, Weapon } from '@models';
import { font } from '@themes/tokens';
import { useState, type ReactElement } from 'react';
import { armorPoints } from '../../../playerDashboard/inventory/inventoryList';
import type { InventoryItemType } from '../../../playerDashboard/inventory/inventoryTypes';
import { getItemTypeConfig } from '../../../playerDashboard/inventory/itemTypeConfig';
import InventoryDetailsDialog, { type InventorySelection } from './InventoryDetailsDialog';
import { normalizeToArray } from './normalizeToArray';
import type { CharsheetTabProps } from './types';

interface InventoryTabProps extends CharsheetTabProps {
    weightUnit: string;
}

/** A linha curta de cada item: o que antes eram as colunas da tabela */
function summary(item: any, type: InventoryItemType, weightUnit: string): string {
    const weight = item.weight || item.weight === 0 ? `${item.weight}${weightUnit ? ` ${weightUnit}` : ''}` : '';
    const parts = {
        weapon: [ item.effect?.value && `Dano ${item.effect.value}`, item.kind, item.categ ],
        armor: [ `AP ${armorPoints(item)}`, item.kind, item.categ ],
        item: [ item.kind, `x${item.quantity ?? 1}`, weight ]
    }[type];
    return parts.filter(Boolean).join(' · ');
}

/** Aba "Inventário": armas, armaduras e itens da ficha, cada um com o botão que abre todos os detalhes */
export default function InventoryTab({ charsheet, editedData, isEditing, updateNestedField, weightUnit }: InventoryTabProps): ReactElement {
    const [ selection, setSelection ] = useState<InventorySelection | null>(null);

    const sections = [
        { type: 'weapon' as const, path: 'inventory.weapons', list: normalizeToArray<Weapon>(editedData.inventory?.weapons || charsheet.inventory?.weapons) },
        { type: 'armor' as const, path: 'inventory.armors', list: normalizeToArray<Armor>(editedData.inventory?.armors || charsheet.inventory?.armors) },
        { type: 'item' as const, path: 'inventory.items', list: normalizeToArray<Item>(editedData.inventory?.items || charsheet.inventory?.items) }
    ];

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {sections.map(({ type, path, list }) => {
                const config = getItemTypeConfig(type);
                return (
                    <Box key={type} component="section">
                        <Typography variant="subtitle1" component="h3" gutterBottom>{config.plural} ({list.length})</Typography>
                        {list.length === 0 && <Typography variant="body2" color="text.secondary">Nada aqui.</Typography>}
                        <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                            {list.map((item: any, index) => (
                                <Box
                                    component="li"
                                    key={index}
                                    data-testid="gm-inventory-item"
                                    sx={{
                                        display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, px: 1.5, py: 1,
                                        bgcolor: 'background.raised', border: '1px solid', borderColor: 'divider',
                                        borderLeft: '3px solid', borderLeftColor: config.color, borderRadius: 2
                                    }}
                                >
                                    <Box sx={{ flex: '1 1 180px', minWidth: 0 }}>
                                        <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{item.name}</Typography>
                                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontFamily: font.mono, overflowWrap: 'anywhere' }}>
                                            {summary(item, type, weightUnit)}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, ml: 'auto' }}>
                                        <Button
                                            size="small"
                                            color="secondary"
                                            startIcon={<InfoOutlined fontSize="small" />}
                                            aria-label={`Detalhes de ${item.name}`}
                                            onClick={() => setSelection({ item, type })}
                                        >
                                            Detalhes
                                        </Button>
                                        {isEditing && (
                                            <IconButton
                                                size="small"
                                                color="error"
                                                aria-label={`Excluir ${item.name}`}
                                                onClick={() => updateNestedField(path, (list as unknown[]).filter((_, position) => position !== index))}
                                            >
                                                <Delete fontSize="small" />
                                            </IconButton>
                                        )}
                                    </Box>
                                </Box>
                            ))}
                        </Box>
                    </Box>
                );
            })}
            <InventoryDetailsDialog selection={selection} weightUnit={weightUnit} onClose={() => setSelection(null)} />
        </Box>
    );
}
