import { isDiceNotation } from '@utils/diceNotation';
import { normalizeToArray } from '@utils/normalizeToArray';
import { accessoriesOf, baseStatsOf, composeWeapon, type AccessoryMod, type WeaponBaseStats } from '@utils/weaponEdit';
import type { InventoryItemType } from '../../../playerDashboard/inventory/inventoryTypes';

/**
 * Edição dos detalhes de uma arma, armadura ou item no inventário que o mestre vê. O formulário trabalha com texto (`ItemDraft`);
 * `applyItemDraft` devolve o item novo. Arma com acessórios guarda os valores originais em `baseStats` e recalcula dano, crítico,
 * acerto, peso e descrição a partir deles (`composeWeapon`), então os campos mostrados nesse caso são os **originais** e os
 * acessórios continuam valendo em cima.
 */
export type ItemDraft = Record<string, string>;

export interface DraftField {
    key: string;
    label: string;
    kind: 'text' | 'multiline' | 'number' | 'select';
    /** Opções do select; o valor atual sempre entra, mesmo fora da lista (ficha antiga) */
    options?: readonly string[];
    min?: number;
    max?: number;
    step?: number;
    full?: boolean;
}

const str = (value: unknown): string => (value === undefined || value === null ? '' : String(value));

/** Um modificador de acessório já posto na arma: a arma tem acessórios com efeito para recalcular */
export const hasAccessoryMods = (weapon: Record<string, any>): boolean => accessoriesOf(weapon).length > 0;

/** Os valores que o formulário mostra: os atuais ou, na arma com acessórios, os originais (sem o que eles mudam) */
export function itemDraft(item: Record<string, any>, type: InventoryItemType): ItemDraft {
    const common: ItemDraft = {
        name: str(item['name']),
        rarity: str(item['rarity']),
        weight: str(item['weight'] ?? 0),
        quantity: str(item['quantity'] ?? 1)
    };

    if (type === 'weapon') {
        const base = hasAccessoryMods(item) ? baseStatsOf(item) : null;
        const traits = base?.traits ?? {};
        return {
            ...common,
            description: base ? base.description : str(item['description']),
            weight: base ? str(base.weight) : common['weight'] ?? '',
            kind: str(traits.kind ?? item['kind']),
            categ: str(traits.categ ?? item['categ']),
            range: str(traits.range ?? item['range']),
            hit: str(item['hit']),
            bonus: str(traits.bonus ?? item['bonus']),
            ammo: str(item['ammo']),
            magazineSize: str(traits.magazineSize ?? item['magazineSize'] ?? 0),
            damage: base ? base.damage : str(item['effect']?.value),
            critDamage: base ? base.critDamage : str(item['effect']?.critValue),
            critChance: base ? str(base.critMargin) : str(item['effect']?.critChance ?? 20),
            damageType: str(traits.effectType ?? item['effect']?.effectType),
            hitBonus: base ? str(base.hitBonus) : str(item['hitBonus'] ?? 0)
        };
    }

    if (type === 'armor') {
        return {
            ...common,
            description: str(item['description']),
            kind: str(item['kind']),
            categ: str(item['categ']),
            ap: str(item['ap'] ?? item['value'] ?? 0),
            displacementPenalty: str(item['displacementPenalty'] ?? 0)
        };
    }

    return {
        ...common,
        description: str(item['description']),
        kind: str(item['kind']),
        level: str(item['level'] ?? ''),
        effects: normalizeToArray<unknown>(item['effects']).map(str).filter(Boolean).join('\n')
    };
}

const FIELD_NAMES: Record<string, string> = {
    name: 'Nome',
    weight: 'Peso',
    quantity: 'Quantidade',
    critChance: 'Margem de crítico',
    magazineSize: 'Pente',
    hitBonus: 'Bônus no acerto',
    ap: 'AP',
    displacementPenalty: 'Penalidade de deslocamento',
    level: 'Nível'
};

const numeric = (value: string): number => Number(value.replace(',', '.'));

/** O que impede de salvar, por campo (vazio = pode salvar) */
export function validateItemDraft(draft: ItemDraft, type: InventoryItemType): Record<string, string> {
    const errors: Record<string, string> = {};
    const need = (key: string, ok: boolean, message: string): void => {
        if (!ok) errors[key] = message;
    };
    const asNumber = (key: string, { min, max, integer = false, optional = false }: { min?: number; max?: number; integer?: boolean; optional?: boolean }): void => {
        const raw = (draft[key] ?? '').trim();
        if (raw === '' && optional) return;
        const value = numeric(raw);
        const name = FIELD_NAMES[key] ?? key;
        if (raw === '' || !Number.isFinite(value)) errors[key] = `${name}: informe um número`;
        else if (integer && !Number.isInteger(value)) errors[key] = `${name}: use um número inteiro`;
        else if (min !== undefined && value < min) errors[key] = `${name}: no mínimo ${min}`;
        else if (max !== undefined && value > max) errors[key] = `${name}: no máximo ${max}`;
    };

    need('name', (draft['name'] ?? '').trim() !== '', 'Nome é obrigatório');
    asNumber('weight', { min: 0 });
    asNumber('quantity', { min: 0, integer: true });

    if (type === 'weapon') {
        for (const key of [ 'damage', 'critDamage' ]) {
            const raw = (draft[key] ?? '').trim();
            need(key, raw === '' || isDiceNotation(raw), 'Use o formato XdY (ex: 2d6+1)');
        }
        asNumber('critChance', { min: 2, max: 20, integer: true });
        asNumber('magazineSize', { min: 0, integer: true });
        asNumber('hitBonus', { integer: true });
    } else if (type === 'armor') {
        asNumber('ap', { min: 0, integer: true });
        asNumber('displacementPenalty', { integer: true });
    } else {
        asNumber('level', { min: 0, integer: true, optional: true });
    }
    return errors;
}

/** Só inclui a chave quando o item já a tinha ou o formulário trouxe valor (não enche a ficha de campos vazios) */
function setText(target: Record<string, any>, key: string, value: string): void {
    if (value !== '' || key in target) target[key] = value;
}

/** O item com os valores do formulário; os campos que o formulário não mostra (id, acessórios, etc.) ficam como estavam */
export function applyItemDraft(item: Record<string, any>, type: InventoryItemType, draft: ItemDraft): Record<string, any> {
    const next: Record<string, any> = { ...item };
    next['name'] = (draft['name'] ?? '').trim();
    setText(next, 'rarity', draft['rarity'] ?? '');
    next['quantity'] = numeric(draft['quantity'] ?? '');

    if (type === 'armor') {
        setText(next, 'description', draft['description'] ?? '');
        next['weight'] = numeric(draft['weight'] ?? '');
        setText(next, 'kind', draft['kind'] ?? '');
        setText(next, 'categ', draft['categ'] ?? '');
        const ap = numeric(draft['ap'] ?? '');
        // a armadura guarda os pontos em `ap` ou, nas fichas antigas, em `value`: grava onde já estava
        if ('ap' in next || !('value' in next)) next['ap'] = ap;
        if ('value' in next) next['value'] = ap;
        next['displacementPenalty'] = numeric(draft['displacementPenalty'] ?? '');
        return next;
    }

    if (type === 'item') {
        setText(next, 'description', draft['description'] ?? '');
        next['weight'] = numeric(draft['weight'] ?? '');
        setText(next, 'kind', draft['kind'] ?? '');
        const level = (draft['level'] ?? '').trim();
        if (level !== '') next['level'] = numeric(level);
        else delete next['level'];
        next['effects'] = (draft['effects'] ?? '').split('\n').map(line => line.trim()).filter(Boolean);
        return next;
    }

    // arma
    next['hit'] = draft['hit'] ?? '';
    setText(next, 'ammo', draft['ammo'] ?? '');
    const fields = {
        kind: draft['kind'] ?? '',
        categ: draft['categ'] ?? '',
        range: draft['range'] ?? '',
        bonus: draft['bonus'] ?? '',
        magazineSize: numeric(draft['magazineSize'] ?? '')
    };
    const effectType = (draft['damageType'] ?? '') || null;

    if (hasAccessoryMods(item)) {
        // os campos são os originais: o que os acessórios mudam é refeito por cima
        const mods: AccessoryMod[] = accessoriesOf(item);
        const base: WeaponBaseStats = {
            ...baseStatsOf(item),
            damage: (draft['damage'] ?? '').trim(),
            critDamage: (draft['critDamage'] ?? '').trim(),
            critMargin: numeric(draft['critChance'] ?? ''),
            hitBonus: numeric(draft['hitBonus'] ?? ''),
            weight: numeric(draft['weight'] ?? ''),
            description: draft['description'] ?? '',
            traits: { ...fields, effectType }
        };
        return composeWeapon({ ...next, ...fields, effect: { ...next['effect'], effectType } }, base, mods);
    }

    const hitBonus = numeric(draft['hitBonus'] ?? '');
    const plain: Record<string, any> = {
        ...next,
        ...fields,
        description: draft['description'] ?? '',
        weight: numeric(draft['weight'] ?? ''),
        effect: {
            ...next['effect'],
            value: (draft['damage'] ?? '').trim(),
            critValue: (draft['critDamage'] ?? '').trim(),
            critChance: numeric(draft['critChance'] ?? ''),
            effectType
        }
    };
    // `hitBonus` só entra quando há valor (ou já existia), para não encher a arma de campo zerado
    if (hitBonus !== 0 || 'hitBonus' in item) plain['hitBonus'] = hitBonus;
    return plain;
}

/** O que muda na capacidade máxima da ficha: item de Capacidade (mochila) soma o peso dele ao máximo */
export function capacityMaxDelta(before: Record<string, any>, after: Record<string, any>, type: InventoryItemType): number {
    if (type !== 'item') return 0;
    const gain = (item: Record<string, any>): number => (item['kind'] === 'Capacidade' ? Math.abs(Number(item['weight']) || 0) : 0);
    return Math.round((gain(after) - gain(before)) * 100) / 100;
}
