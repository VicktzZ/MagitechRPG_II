'use client';

import { Delete, InfoOutlined } from '@mui/icons-material';
import { Box, Button, IconButton, Typography } from '@mui/material';
import type { Armor, Item, Weapon } from '@models';
import { charsheetService } from '@services';
import { font } from '@themes/tokens';
import { sheetCargo, withCargo } from '@utils/cargo';
import { errorMessage } from '@utils/errors';
import { enqueueSnackbar } from 'notistack';
import { useMemo, useState, type ReactElement } from 'react';
import { armorPoints, countByType, filterAndSortEntries } from '../../../playerDashboard/inventory/inventoryList';
import InventoryToolbar from '../../../playerDashboard/inventory/InventoryToolbar';
import type { InventoryEntry, InventoryItemType, InventorySort, InventoryTab as InventoryFilterTab } from '../../../playerDashboard/inventory/inventoryTypes';
import { getItemTypeConfig } from '../../../playerDashboard/inventory/itemTypeConfig';
import InventoryDetailsDialog from './InventoryDetailsDialog';
import { capacityMaxDelta } from './inventoryEdit';
import { normalizeToArray } from './normalizeToArray';
import type { CharsheetTabProps } from './types';

interface InventoryTabProps extends CharsheetTabProps {
    weightUnit: string;
}

/** Um item da ficha com a posição dele na lista de origem (é por ela que se edita e se exclui) */
type GmEntry = InventoryEntry & { index: number };

const TYPES: InventoryItemType[] = [ 'weapon', 'armor', 'item' ];
const KEY: Record<InventoryItemType, 'weapons' | 'armors' | 'items'> = { weapon: 'weapons', armor: 'armors', item: 'items' };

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

const clean = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * Aba "Inventário": armas, armaduras e itens da ficha, com busca, filtro por tipo e ordem (a mesma barra do painel do jogador),
 * cada item com o botão que abre os detalhes e, no modal, o "Editar".
 */
export default function InventoryTab({ charsheet, editedData, isEditing, updateNestedField, weightUnit }: InventoryTabProps): ReactElement {
    const [ selected, setSelected ] = useState<{ type: InventoryItemType; index: number } | null>(null);
    const [ activeTab, setActiveTab ] = useState<InventoryFilterTab>('all');
    const [ query, setQuery ] = useState('');
    const [ sort, setSort ] = useState<InventorySort>('type');

    const lists = {
        weapon: normalizeToArray<Weapon>(editedData.inventory?.weapons || charsheet.inventory?.weapons),
        armor: normalizeToArray<Armor>(editedData.inventory?.armors || charsheet.inventory?.armors),
        item: normalizeToArray<Item>(editedData.inventory?.items || charsheet.inventory?.items)
    };
    const path = (type: InventoryItemType): string => `inventory.${KEY[type]}`;

    // sem tirar o item repetido (mesmo id): o mestre precisa ver, editar e excluir cada um que a ficha guarda
    const entries = useMemo<GmEntry[]>(
        () => TYPES.flatMap(type => lists[type].map((item, index) => ({ item, type, index, key: `${type}:${index}` }))),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [ lists.weapon, lists.armor, lists.item ]
    );
    const filtered = useMemo(
        () => filterAndSortEntries(entries, { tab: activeTab, query, sort }) as GmEntry[],
        [ entries, activeTab, query, sort ]
    );
    const byType = countByType(entries);
    const isFiltering = query.trim() !== '' || activeTab !== 'all';

    const current = selected ? lists[selected.type][selected.index] : undefined;

    /** Grava o item editado: no rascunho da edição aberta (quem salva é o "Salvar" da janela) ou direto na ficha */
    const saveItem = async (type: InventoryItemType, index: number, next: Record<string, any>): Promise<void> => {
        const before = lists[type][index] as unknown as Record<string, any>;
        const list = lists[type].map((item, position) => (position === index ? next : item));
        const maxDelta = capacityMaxDelta(before, next, type);
        const capacity = isEditing ? (editedData.capacity ?? charsheet.capacity) : charsheet.capacity;
        const nextMax = maxDelta ? Math.round(((capacity?.max || 0) + maxDelta) * 100) / 100 : undefined;

        if (isEditing) {
            updateNestedField(path(type), list);
            updateNestedField(
                'capacity.cargo',
                sheetCargo({ inventory: { weapons: lists.weapon, armors: lists.armor, items: lists.item, [KEY[type]]: list }, capacity })
            );
            if (nextMax !== undefined) updateNestedField('capacity.max', nextMax);
            enqueueSnackbar('Item alterado. Clique em Salvar na janela para gravar.', { variant: 'info' });
            return;
        }

        try {
            await charsheetService.updateFields(
                charsheet.id,
                withCargo(charsheet, { [path(type)]: clean(list), ...(nextMax !== undefined ? { 'capacity.max': nextMax } : {}) })
            );
            enqueueSnackbar(`${String(next['name'])} atualizado.`, { variant: 'success' });
        } catch (error) {
            console.error('Erro ao editar item do inventário:', error);
            enqueueSnackbar(`Não foi possível salvar o item: ${errorMessage(error, 'tente novamente')}`, { variant: 'error' });
            throw error;
        }
    };

    const renderEntry = ({ item, type, index }: GmEntry): ReactElement => {
        const config = getItemTypeConfig(type);
        return (
            <Box
                component="li"
                key={`${type}:${index}`}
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
                        onClick={() => { setSelected({ type, index }); }}
                    >
                        Detalhes
                    </Button>
                    {isEditing && (
                        <IconButton
                            size="small"
                            color="error"
                            aria-label={`Excluir ${item.name}`}
                            onClick={() => { updateNestedField(path(type), (lists[type] as unknown[]).filter((_, position) => position !== index)); }}
                        >
                            <Delete fontSize="small" />
                        </IconButton>
                    )}
                </Box>
            </Box>
        );
    };

    const list = (items: GmEntry[]): ReactElement => (
        <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 0.75 }}>
            {items.map(renderEntry)}
        </Box>
    );

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <InventoryToolbar
                activeTab={activeTab}
                onTabChange={setActiveTab}
                searchQuery={query}
                onSearchChange={setQuery}
                sort={sort}
                onSortChange={setSort}
                counts={{ all: entries.length, weapons: byType.weapon, armors: byType.armor, items: byType.item }}
                shown={filtered.length}
                isFiltering={isFiltering}
            />

            {isFiltering && filtered.length === 0 && (
                <Box role="status">
                    <Typography variant="body2" color="text.secondary">Nenhum item encontrado.</Typography>
                    <Button size="small" color="secondary" onClick={() => { setQuery(''); setActiveTab('all'); }}>Limpar busca e filtros</Button>
                </Box>
            )}

            {sort === 'type'
                ? TYPES.map(type => {
                    const group = filtered.filter(entry => entry.type === type);
                    // com filtro só os grupos que têm item; sem filtro todos, para o mestre ver o que a ficha não tem
                    if (isFiltering && group.length === 0) return null;
                    return (
                        <Box key={type} component="section">
                            <Typography variant="subtitle1" component="h3" gutterBottom>{getItemTypeConfig(type).plural} ({group.length})</Typography>
                            {group.length === 0 ? <Typography variant="body2" color="text.secondary">Nada aqui.</Typography> : list(group)}
                        </Box>
                    );
                })
                : filtered.length > 0 && list(filtered)}

            <InventoryDetailsDialog
                selection={selected && current ? { item: current, type: selected.type, index: selected.index } : null}
                weightUnit={weightUnit}
                onClose={() => { setSelected(null); }}
                onSave={next => (selected ? saveItem(selected.type, selected.index, next) : undefined)}
            />
        </Box>
    );
}
