'use client';

import { MenuItem, TextField } from '@mui/material';
import { accessoriesFor, fitsItem, findAccessory, NO_ACCESSORIES_LABEL, type AccessoryTarget } from '@utils/accessories';
import { SWITCH_ELEMENTS } from '@utils/accessories/shopStock';
import type { ReactElement } from 'react';
import { mapArrayToOptions } from './InventoryCreateModalWrapper';

/** As opções do seletor de acessórios: só os que servem na peça que está sendo criada, com os mesmos nomes das fichas */
export function accessoryOptions(target: AccessoryTarget, item: Record<string, unknown>) {
    const names = (school: 'scientific' | 'magic'): string[] =>
        accessoriesFor(target).filter(def => def.school === school && fitsItem(target, def, item)).map(def => def.name);

    return [
        { header: 'Geral', options: [ { value: NO_ACCESSORIES_LABEL, label: NO_ACCESSORIES_LABEL } ] },
        { header: 'Científicos', options: mapArrayToOptions(names('scientific')) },
        { header: 'Mágicos', options: mapArrayToOptions(names('magic')) }
    ];
}

/** O elemento do Switch Elemental; só aparece quando ele está entre os escolhidos */
export function AccessoryElementField({ target, selected, value, onChange }: {
    target: AccessoryTarget
    selected: unknown
    value: string
    onChange: (element: string) => void
}): ReactElement | null {
    const needsElement = Array.isArray(selected) && selected.some(name => {
        const def = findAccessory(target, String(name));
        return def?.special === 'element' || def?.combat === 'element-resistance';
    });
    if (!needsElement) return null;

    return (
        <TextField select size="small" label="Elemento do Switch" value={value} onChange={event => { onChange(event.target.value); }} sx={{ minWidth: 180 }}>
            {SWITCH_ELEMENTS.map(element => <MenuItem key={element} value={element}>{element}</MenuItem>)}
        </TextField>
    );
}
