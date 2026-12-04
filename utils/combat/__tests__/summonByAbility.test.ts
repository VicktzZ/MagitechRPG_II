import type { Combat, Creature } from '@models';
import { findPassive, PASSIVE_CATALOG } from '../passives';
import { summonNewcomers } from '../summonByAbility';
import { findSummonTemplate } from '../summonTemplates';

// A iniciativa puxa o diceRoller, que importa o barril de @enums (o ts-jest barra um erro de tipo antigo dele)
jest.mock('@enums', () => ({ MessageType: {} }));

const golem = { id: 'invocado-golem-arcano', name: 'Golem Arcano', attributes: { des: 5 }, stats: { lp: 40, maxLp: 40, mp: 0, maxMp: 0, ap: 15 } } as unknown as Creature;

describe('invocação pelas habilidades', () => {
    it('todo modelo citado pelo catálogo existe', () => {
        const templates = [ ...PASSIVE_CATALOG.values() ]
            .flatMap(def => [ def.activation?.summon, ...(def.activation?.choices ?? []).map(choice => choice.summon) ])
            .flatMap(summon => (summon ? [ summon.template ] : []));
        expect(templates.length).toBeGreaterThan(5);
        for (const id of templates) expect(findSummonTemplate(id)).toBeDefined();
    });

    it('cada cópia tem id e nome próprios, o controlador, o invocador, o lado aliado e o efeito da duração', () => {
        const spec = findPassive('subclass', 'Legião Profana')!.activation!.summon!;
        const combat = { combatants: [] } as unknown as Combat;
        let n = 0;
        const entries = summonNewcomers(combat, { id: 'aria' }, golem, { spec: { ...spec, count: 2 }, label: 'Curadora', effect: () => ({ id: `efeito-${++n}` }) as never }, { userId: 'user-aria', charsheetId: 'aria' });

        expect(entries.map(entry => entry.combatant.id)).toEqual([ 'invocado-golem-arcano-1', 'invocado-golem-arcano-2' ]);
        expect(entries[1]!.combatant).toMatchObject({ name: 'Golem Arcano (2): Curadora', type: 'creature', controllerId: 'user-aria', summonerId: 'aria', side: 'ally', currentLp: 40 });
        expect(entries.map(entry => entry.combatant.effects![0]!.id)).toEqual([ 'efeito-1', 'efeito-2' ]);
    });
});
