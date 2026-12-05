// o barril `@services` puxa serviços com erro de tipo antigo que o ts-jest barra
jest.mock('@services', () => ({ charsheetService: { updateFields: jest.fn() } }));
// `constants/dataTypes.ts` tem um erro de tipo antigo (falta `Relíquia` nas tabelas de bônus) que o ts-jest barra: as listas vêm de um mock
jest.mock('@constants/dataTypes', () => ({
    ballisticWeaponAmmo: [ '9mm' ],
    energyWeaponAmmo: [ 'Célula de energia' ],
    otherWeaponAmmo: [ 'Flecha' ],
    armorCateg: [ 'Leve', 'Média', 'Pesada' ],
    armorKind: [ 'Padrão', 'Cortante' ],
    damages: [ 'Cortante', 'Perfurante' ],
    itemKind: [ 'Padrão', 'Especial', 'Capacidade' ],
    ranges: [ 'Corpo-a-corpo', 'Curto (3m)' ],
    rarities: [ 'Comum', 'Incomum', 'Raro' ],
    weaponBonuses: [ 'Agilidade', 'Luta' ],
    weaponCateg: [ 'Arma Branca', 'Arma Mágica' ],
    weaponHit: [ 'des', 'foc' ],
    weaponKind: [ 'Padrão', 'Duas mãos' ]
}));

import { ThemeProvider } from '@mui/material';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { equipWeapon } from '../../../../../../utils/weaponEdit';
import { healthySheet } from '../../../../../../utils/__tests__/charsheetFixture';
import theme from '../../../../../../themes/theme';
import InventoryItemForm, { draftFields } from '../InventoryItemForm';
import InventoryTab from '../InventoryTab';
import { applyItemDraft, capacityMaxDelta, hasAccessoryMods, itemDraft, validateItemDraft } from '../inventoryEdit';

const render = (element: ReactElement): string =>
    renderToStaticMarkup(<ThemeProvider theme={theme}>{element}</ThemeProvider>).replace(/<style[\s\S]*?<\/style>/g, '');
const noop = (): void => undefined;

const katana = {
    id: 'k1', name: 'Katana', description: 'Lâmina fina', rarity: 'Incomum', type: 'weapon', weight: 1.5, quantity: 1, kind: 'Duas mãos',
    categ: 'Arma Branca', range: 'Curto (3m)', hit: 'des', bonus: 'Agilidade', ammo: 'Não consome', magazineSize: 0,
    effect: { value: '2d12', critValue: '4d12', critChance: 20, effectType: 'Cortante' }, accessories: [ 'Não possui acessórios' ]
};
const uniform = { id: 'u1', name: 'Uniforme', description: 'Azul', rarity: 'Comum', type: 'armor', weight: 3, quantity: 1, kind: 'Padrão', categ: 'Leve', value: 5, displacementPenalty: 0, accessories: [] };
const bag = { id: 'b1', name: 'Mochila', description: 'Grande', rarity: 'Comum', type: 'item', weight: 2, quantity: 1, kind: 'Capacidade', effects: [ 'Guarda tudo' ] };

describe('rascunho de uma arma', () => {
    it('mostra os valores atuais e devolve a mesma arma se nada mudou', () => {
        const draft = itemDraft(katana, 'weapon');
        expect(draft).toMatchObject({ name: 'Katana', damage: '2d12', critDamage: '4d12', critChance: '20', damageType: 'Cortante', hit: 'des', weight: '1.5' });
        const same = applyItemDraft(katana, 'weapon', draft);
        expect(same).toMatchObject({ name: 'Katana', weight: 1.5, effect: katana.effect, kind: 'Duas mãos', id: 'k1' });
    });

    it('aplica o que o mestre mudou e mantém o que o formulário não mostra', () => {
        const draft = { ...itemDraft(katana, 'weapon'), name: 'Katana Lunar', damage: '2d20', critChance: '19', weight: '2', rarity: 'Raro', hitBonus: '2' };
        const next = applyItemDraft(katana, 'weapon', draft);
        expect(next).toMatchObject({ id: 'k1', type: 'weapon', name: 'Katana Lunar', rarity: 'Raro', weight: 2, hitBonus: 2, effect: { value: '2d20', critValue: '4d12', critChance: 19, effectType: 'Cortante' } });
    });

    it('arma com acessórios mostra e edita os valores originais, e os acessórios continuam por cima', () => {
        const equipped = equipWeapon({ ...katana }, [ 'Cano curto' ]) as Record<string, any>;
        expect(hasAccessoryMods(equipped)).toBe(true);
        const draft = itemDraft(equipped, 'weapon');
        // o dano mostrado é o original, não o que os acessórios somaram
        expect(draft['damage']).toBe('2d12');
        const next = applyItemDraft(equipped, 'weapon', { ...draft, damage: '3d12' });
        expect(next['accessoryMods']).toEqual(equipped['accessoryMods']);
        expect(next['baseStats']).toMatchObject({ damage: '3d12' });
        expect(String(next['effect'].value)).toContain('3d12');
        expect(next).not.toHaveProperty('effectType');
    });
});

describe('rascunho de armadura e de item', () => {
    it('armadura grava os pontos onde já estavam (`value` nas fichas antigas)', () => {
        expect(itemDraft(uniform, 'armor')['ap']).toBe('5');
        const draft = { ...itemDraft(uniform, 'armor'), ap: '7', name: 'Uniforme Reforçado' };
        const next = applyItemDraft(uniform, 'armor', draft);
        expect(next).toMatchObject({ name: 'Uniforme Reforçado', value: 7, displacementPenalty: 0, id: 'u1' });
        expect(next).not.toHaveProperty('ap');
        expect(applyItemDraft({ ...uniform, ap: 5, value: undefined }, 'armor', { ...draft, ap: '6' })).toMatchObject({ ap: 6 });
    });

    it('item guarda os efeitos como lista, uma linha cada', () => {
        const draft = { ...itemDraft(bag, 'item'), effects: 'Guarda tudo\n\n  Leve  ', quantity: '3', level: '' };
        expect(draft['quantity']).toBe('3');
        const next = applyItemDraft({ ...bag, level: 2 }, 'item', draft);
        expect(next).toMatchObject({ effects: [ 'Guarda tudo', 'Leve' ], quantity: 3 });
        expect(next).not.toHaveProperty('level');
    });

    it('item de Capacidade muda o máximo da ficha junto com o peso', () => {
        const heavier = { ...bag, weight: 5 };
        expect(capacityMaxDelta(bag, heavier, 'item')).toBe(3);
        expect(capacityMaxDelta(bag, { ...bag, kind: 'Padrão' }, 'item')).toBe(-2);
        expect(capacityMaxDelta(bag, heavier, 'weapon')).toBe(0);
        expect(capacityMaxDelta({ ...bag, kind: 'Padrão' }, { ...bag, kind: 'Padrão', weight: 9 }, 'item')).toBe(0);
    });
});

describe('validação do formulário', () => {
    it('sem nome, peso ou quantidade inválidos e dado fora do formato não salvam', () => {
        const draft = { ...itemDraft(katana, 'weapon'), name: '  ', weight: '-1', quantity: '1.5', damage: 'forte', critChance: '1' };
        expect(Object.keys(validateItemDraft(draft, 'weapon')).sort()).toEqual([ 'critChance', 'damage', 'name', 'quantity', 'weight' ]);
        expect(validateItemDraft(itemDraft(katana, 'weapon'), 'weapon')).toEqual({});
        expect(validateItemDraft(itemDraft(uniform, 'armor'), 'armor')).toEqual({});
        expect(validateItemDraft({ ...itemDraft(uniform, 'armor'), ap: 'x' }, 'armor')).toHaveProperty('ap');
        expect(validateItemDraft({ ...itemDraft(bag, 'item'), level: '' }, 'item')).toEqual({});
        expect(validateItemDraft({ ...itemDraft(bag, 'item'), level: '-3' }, 'item')).toHaveProperty('level');
    });
});

describe('formulário e aba', () => {
    it('cada tipo mostra os campos dele, e o valor fora da lista continua aparecendo', () => {
        expect(draftFields('weapon').map(field => field.key)).toEqual(expect.arrayContaining([ 'damage', 'critDamage', 'range', 'ammo', 'hit' ]));
        expect(draftFields('armor').map(field => field.key)).toEqual(expect.arrayContaining([ 'ap', 'displacementPenalty' ]));
        expect(draftFields('item').map(field => field.key)).toEqual(expect.arrayContaining([ 'effects', 'level' ]));
        const html = render(<InventoryItemForm type="weapon" draft={{ ...itemDraft(katana, 'weapon'), categ: 'Arma Mágica (Leve)' }} errors={{ name: 'Nome é obrigatório' }} onChange={noop} hasAccessories />);
        expect(html).toContain('Nome é obrigatório');
        expect(html).toContain('originais');
        expect(html).toContain('Arma Mágica (Leve)');
    });

    it('a aba tem busca, filtro por tipo com contagem e mostra tudo sem filtro', () => {
        const charsheet = { ...healthySheet(), inventory: { weapons: [ katana ], armors: [ uniform ], items: [ bag, { name: 'Pedra' } ] } } as never;
        const html = render(<InventoryTab charsheet={charsheet} editedData={{}} isEditing={false} updateNestedField={noop} weightUnit="kg" />);
        expect(html).toContain('aria-label="Buscar item"');
        for (const tab of [ 'all', 'weapons', 'armors', 'items' ]) expect(html).toContain(`inventory-tab-${tab}`);
        expect((html.match(/data-testid="gm-inventory-item"/g) ?? []).length).toBe(4);
        expect(html).toContain('Armas (1)');
        expect(html).toContain('Itens (2)');
        expect(html).not.toContain('Nenhum item encontrado');
    });
});
