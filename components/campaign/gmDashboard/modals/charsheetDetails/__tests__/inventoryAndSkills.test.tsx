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
import { healthySheet } from '../../../../../../utils/__tests__/charsheetFixture';
import theme from '../../../../../../themes/theme';
import { InventoryDetailsBody } from '../InventoryDetailsDialog';
import { inventoryDetails } from '../inventoryDetails';
import InventoryTab from '../InventoryTab';
import SkillsTab from '../SkillsTab';
import { collectSkills, searchSkills, skillsOfTab } from '../skillTabs';

const render = (element: ReactElement): string =>
    renderToStaticMarkup(<ThemeProvider theme={theme}>{element}</ThemeProvider>).replace(/<style[\s\S]*?<\/style>/g, '');
const noop = (): void => undefined;

const spear = {
    id: 'lanca', name: 'Lança', kind: 'Arremessável', categ: 'Arma Branca', range: 'Corpo-a-corpo', rarity: 'Raro',
    hit: 'des', bonus: 'Luta', ammo: 'Não consome', weight: 3, description: 'Uma lança longa.',
    effect: { value: '2d8', critValue: '4d8', critChance: 19, effectType: 'Perfurante' }, accessories: [ 'Fita' ]
};
const skills = {
    class: [ { name: 'Magia Simbólica', description: 'Cria runas.', level: 0 } ],
    subclass: [],
    bonus: { 0: { name: 'Rápido no Gatilho', description: 'Troca armas.', origin: 'Roguelite' } },
    lineage: [ { name: 'Poder Sobre-humano', description: 'Além dos limites.' } ],
    race: [ { name: 'Sangue Antigo', description: 'Herança.' } ]
};

describe('detalhes do inventário', () => {
    it('junta os campos da arma sem repetir rótulo nem trazer campo vazio', () => {
        const details = inventoryDetails(spear, 'weapon', 'kg');
        const labels = details.stats.map(stat => stat.label);
        expect(new Set(labels).size).toBe(labels.length);
        expect(details.stats.every(stat => stat.value !== '')).toBe(true);
        expect(labels).toEqual(expect.arrayContaining([ 'Teste de acerto', 'Dano', 'Crítico', 'Alcance', 'Categoria', 'Munição', 'Peso', 'Tipo', 'Raridade' ]));
        expect(labels).not.toContain('Sempre acerta');
        expect(details.description).toBe('Uma lança longa.');
        expect(details.accessories).toEqual([ 'Fita' ]);
    });

    it('armadura mostra AP e item mostra efeitos e quantidade', () => {
        expect(inventoryDetails({ name: 'Uniforme', value: 5 }, 'armor', 'kg').stats).toContainEqual({ label: 'AP', value: '5' });
        const item = inventoryDetails({ name: 'Pedra', kind: 'Utilidade', quantity: 2, effects: [ 'Recupera MP' ] }, 'item', 'kg');
        expect(item.stats).toContainEqual({ label: 'Quantidade', value: '2' });
        expect(item.effects).toEqual([ 'Recupera MP' ]);
    });

    it('a aba tem um botão de detalhes por entrada e o corpo do modal mostra os dados', () => {
        const charsheet = { ...healthySheet(), inventory: { weapons: [ spear ], armors: [ { name: 'Uniforme', value: 5 } ], items: [ { name: 'Pedra' } ] } } as never;
        const html = render(<InventoryTab charsheet={charsheet} editedData={{}} isEditing={false} updateNestedField={noop} weightUnit="kg" />);
        for (const name of [ 'Lança', 'Uniforme', 'Pedra' ]) expect(html).toContain(`aria-label="Detalhes de ${name}"`);
        expect(render(<InventoryDetailsBody item={spear} type="weapon" weightUnit="kg" />)).toContain('Uma lança longa.');
    });
});

describe('abas de habilidades', () => {
    const entries = collectSkills({}, skills);

    it('cada aba filtra o seu tipo e "Todas" traz tudo', () => {
        expect(skillsOfTab(entries, 'all')).toHaveLength(4);
        expect(skillsOfTab(entries, 'class').map(entry => entry.skill.name)).toEqual([ 'Magia Simbólica' ]);
        expect(skillsOfTab(entries, 'subclass')).toHaveLength(0);
        expect(skillsOfTab(entries, 'bonus')).toHaveLength(1);
        expect(skillsOfTab(entries, 'lineage')).toHaveLength(1);
    });

    it('a busca olha nome, descrição e origem, sem acento nem caixa', () => {
        const names = (query: string): string[] => searchSkills(entries, query).map(entry => entry.skill.name);
        expect(names('magia simbolica')).toEqual([ 'Magia Simbólica' ]);
        expect(names('ROGUELITE')).toEqual([ 'Rápido no Gatilho' ]);
        expect(names('alem dos limites')).toEqual([ 'Poder Sobre-humano' ]);
        expect(names('  ')).toHaveLength(4);
    });

    it('a lista editada vale no lugar da salva, inclusive vazia', () => {
        expect(skillsOfTab(collectSkills({ class: [] }, skills), 'class')).toHaveLength(0);
    });

    it('mostra as contagens nas abas e o botão de excluir só em edição', () => {
        const charsheet = { ...healthySheet(), skills } as never;
        const view = (isEditing: boolean): string => render(<SkillsTab charsheet={charsheet} editedData={{}} isEditing={isEditing} updateNestedField={noop} />);
        for (const label of [ 'Todas (4)', 'Classe (1)', 'Subclasse (0)', 'Bônus (1)', 'Linhagem (1)' ]) expect(view(false)).toContain(label);
        expect(view(false)).not.toContain('Excluir ');
        expect(view(true)).toContain('aria-label="Excluir Rápido no Gatilho"');
    });
});
