'use client';

import {
    ballisticWeaponAmmo,
    armorCateg,
    armorKind,
    damages,
    energyWeaponAmmo,
    itemKind,
    otherWeaponAmmo,
    ranges,
    rarities,
    weaponBonuses,
    weaponCateg,
    weaponHit,
    weaponKind
} from '@constants/dataTypes';
import { Box, MenuItem, TextField, Typography } from '@mui/material';
import type { ReactElement } from 'react';
import type { InventoryItemType } from '../../../playerDashboard/inventory/inventoryTypes';
import type { DraftField, ItemDraft } from './inventoryEdit';

const AMMO = [ 'Não consome', ...ballisticWeaponAmmo, ...energyWeaponAmmo, ...otherWeaponAmmo ] as readonly string[];

/** Os campos de cada tipo, na ordem em que aparecem; as opções são as mesmas dos modais de criação */
export function draftFields(type: InventoryItemType): DraftField[] {
    const common: DraftField[] = [
        { key: 'name', label: 'Nome', kind: 'text', full: true },
        { key: 'rarity', label: 'Raridade', kind: 'select', options: rarities },
        { key: 'quantity', label: 'Quantidade', kind: 'number', min: 0, step: 1 },
        { key: 'weight', label: 'Peso (kg)', kind: 'number', min: 0, step: 0.1 }
    ];
    if (type === 'weapon') {
        return [
            ...common,
            { key: 'kind', label: 'Tipo', kind: 'select', options: weaponKind },
            { key: 'categ', label: 'Categoria', kind: 'select', options: weaponCateg },
            { key: 'range', label: 'Alcance', kind: 'select', options: ranges },
            { key: 'damage', label: 'Dano', kind: 'text' },
            { key: 'critDamage', label: 'Dano crítico', kind: 'text' },
            { key: 'critChance', label: 'Margem de crítico', kind: 'number', min: 2, max: 20, step: 1 },
            { key: 'damageType', label: 'Tipo do dano', kind: 'select', options: damages },
            { key: 'hit', label: 'Atributo do acerto', kind: 'select', options: weaponHit },
            { key: 'bonus', label: 'Perícia do acerto', kind: 'select', options: weaponBonuses },
            { key: 'hitBonus', label: 'Bônus no acerto', kind: 'number', step: 1 },
            { key: 'ammo', label: 'Munição', kind: 'select', options: AMMO },
            { key: 'magazineSize', label: 'Pente', kind: 'number', min: 0, step: 1 },
            { key: 'description', label: 'Descrição', kind: 'multiline', full: true }
        ];
    }
    if (type === 'armor') {
        return [
            ...common,
            { key: 'kind', label: 'Tipo', kind: 'select', options: [ ...armorKind, 'Total' ] },
            { key: 'categ', label: 'Categoria', kind: 'select', options: armorCateg },
            { key: 'ap', label: 'AP', kind: 'number', min: 0, step: 1 },
            { key: 'displacementPenalty', label: 'Penalidade de deslocamento', kind: 'number', step: 1 },
            { key: 'description', label: 'Descrição', kind: 'multiline', full: true }
        ];
    }
    return [
        ...common,
        { key: 'kind', label: 'Categoria', kind: 'select', options: itemKind },
        { key: 'level', label: 'Nível', kind: 'number', min: 0, step: 1 },
        { key: 'description', label: 'Descrição', kind: 'multiline', full: true },
        { key: 'effects', label: 'Efeitos (um por linha)', kind: 'multiline', full: true }
    ];
}

interface InventoryItemFormProps {
    type: InventoryItemType;
    draft: ItemDraft;
    errors: Record<string, string>;
    onChange: (key: string, value: string) => void;
    /** Arma com acessórios: os campos são os valores originais, e o que os acessórios mudam é refeito por cima */
    hasAccessories?: boolean;
}

/** O formulário do modal de detalhes quando o mestre edita: um campo por valor que o item guarda */
export default function InventoryItemForm({ type, draft, errors, onChange, hasAccessories = false }: InventoryItemFormProps): ReactElement {
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }} data-testid="inventory-item-form">
            {hasAccessories && (
                <Typography variant="body2" color="text.secondary">
                    Esta arma tem acessórios com efeito: os valores abaixo são os <strong>originais</strong>, sem o que os acessórios somam. Ao salvar,
                    o dano, o crítico, o acerto, o peso e a descrição são refeitos com os acessórios por cima.
                </Typography>
            )}
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 180px), 1fr))', gap: 1.5 }}>
                {draftFields(type).map(field => {
                    const value = draft[field.key] ?? '';
                    const error = errors[field.key];
                    const common = {
                        size: 'small' as const,
                        label: field.label,
                        value,
                        error: Boolean(error),
                        helperText: error,
                        fullWidth: true,
                        sx: field.full ? { gridColumn: '1 / -1' } : undefined,
                        onChange: (event: { target: { value: string } }): void => { onChange(field.key, event.target.value); }
                    };
                    if (field.kind === 'select') {
                        // o valor que a ficha tem entra mesmo fora da lista (ficha antiga ou valor composto, como "Arma Mágica (Leve)")
                        const options = Array.from(new Set([ ...(value ? [ value ] : []), ...(field.options ?? []) ]));
                        return (
                            <TextField key={field.key} {...common} select>
                                {options.map(option => <MenuItem key={option} value={option}>{option}</MenuItem>)}
                            </TextField>
                        );
                    }
                    if (field.kind === 'multiline') return <TextField key={field.key} {...common} multiline minRows={field.key === 'description' ? 3 : 2} />;
                    if (field.kind === 'number') {
                        return <TextField key={field.key} {...common} type="number" inputProps={{ min: field.min, max: field.max, step: field.step }} />;
                    }
                    return <TextField key={field.key} {...common} />;
                })}
            </Box>
        </Box>
    );
}
