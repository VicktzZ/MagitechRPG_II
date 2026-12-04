import { Combatant, type Combat } from '@models';
import { effectiveBudget, combatantActionBlocks } from '../../actionFlags';
import { processEffectTicks } from '../../processEffectTicks';
import { markSecondCast, secondCastReady } from '../../secondCast';
import { castExecution, ownedPassives, planCast, spellCostAdjustment, spellEffectSpecs, spellHitExtras } from '..';

// processEffectTicks importa o repositório de fichas e o diceRoller, que puxa o barril de @enums (o ts-jest barra um erro de tipo antigo dele)
jest.mock('@repositories', () => ({ charsheetRepository: {} }));
jest.mock('@enums', () => ({ MessageType: {} }));

const sheet = (items: string[], ORMLevel = 3) => ({
    ORMLevel,
    elementalMastery: 'FOGO',
    inventory: { items: items.map(name => ({ name, quantity: 1 })) }
});

const spell = (patch: Record<string, unknown> = {}) => ({ type: 'Ataque (imediato)', level: 1, element: 'FOGO', execution: 'Padrão', ...patch });

const flat = (items: string[], target = spell(), level?: number): number => {
    const owner = sheet(items, level);
    return spellEffectSpecs(ownedPassives(owner), { sheet: owner }, target).reduce((sum, spec) => sum + spec.flat, 0);
};

describe('itens ORM', () => {
    it('ORMA soma pelo nível de ORM e ORMAN pelo nível da magia', () => {
        expect(flat([ 'ORMA' ], spell(), 2)).toBe(4);
        expect(flat([ 'ORMA' ], spell(), 0)).toBe(0);
        // Não se acumulam: vale o primeiro com efeito na ordem do inventário (o "ORM" básico não conta)
        expect(flat([ 'orma', 'ORM Aprimorado' ], spell(), 4)).toBe(8);
        expect(flat([ 'ORM', 'ORM Aprimorado', 'ORMA' ], spell(), 4)).toBe(1);
        expect([ 1, 2, 3, 4 ].map(level => flat([ 'ORMAN' ], spell({ level })))).toEqual([ 10, 5, 3, 1 ]);
        // O item "ORM" básico e quantidade zero não fazem nada
        expect(flat([ 'ORM' ])).toBe(0);
        expect(ownedPassives({ ORMLevel: 4, inventory: { items: [ { name: 'ORMA', quantity: 0 } ] } })).toEqual([]);
    });

    it('MEORM: soma na maestria e penaliza o resto', () => {
        const owner = sheet([ 'MEORM' ]);
        const passives = ownedPassives(owner);
        const water = spell({ element: 'ÁGUA' });
        expect(flat([ 'MEORM' ])).toBe(8);
        expect(flat([ 'MEORM' ], water)).toBe(0);
        expect(spellCostAdjustment(passives, { sheet: owner }, water).delta).toBe(2);
        expect(spellCostAdjustment(passives, { sheet: owner }, spell()).delta).toBe(0);
        expect(spellHitExtras(passives, { sheet: owner }, water).flat).toBe(-5);
    });

    it('ORMC: Completa vira Padrão quando é o primeiro ORM com efeito', () => {
        expect(castExecution(ownedPassives(sheet([ 'ORMC' ])), 'Completa')).toBe('Padrão');
        expect(castExecution(ownedPassives(sheet([ 'ORMC' ])), 'Reação')).toBe('Reação');
        expect(castExecution(ownedPassives(sheet([ 'ORMC', 'ORMA' ])), 'Completa')).toBe('Padrão');
        expect(castExecution(ownedPassives(sheet([ 'ORMA', 'ORMC' ])), 'Completa')).toBe('Completa');
    });

    it('AVORM: o plano marca a segunda magia só em Bônus ou Movimento com a ação já gasta', () => {
        const owner = sheet([ 'AVORM' ]);
        const plan = (execution: string, open: boolean) => planCast({
            spell: spell({ execution }), stage: 1, stageCount: 3, passives: ownedPassives(owner), context: { sheet: owner }, selected: [], baseCost: 2,
            twin: 'none', quickCastReady: false, fixed: false, fixedAtMaxStage: false, guidedDice: 0, secondCastOpen: () => open
        });
        expect(plan('Livre', true).secondCast).toBe(true);
        expect(plan('Movimento', true).secondCast).toBe(true);
        expect(plan('Padrão', true).secondCast).toBe(false);
        expect(plan('Bônus', false).secondCast).toBe(false);
    });

    it('AVORM: a segunda magia de Movimento custa o Movimento do próximo turno e a esquiva até lá', () => {
        const caster = new Combatant({ id: 'aria', name: 'Aria', type: 'player' });
        caster.effects = [];
        // Com o Movimento livre não há "segunda"
        expect(markSecondCast(caster, 'movimento', 1)).toBe(false);
        caster.actions = { padrao: 1, bonus: 1, movimento: 0, reacao: 1 };
        expect(markSecondCast(caster, 'movimento', 1)).toBe(true);
        expect(secondCastReady(caster, 'movimento', 1)).toBe(false);

        const combat = { isActive: true, round: 2, currentTurnIndex: 0, combatants: [ caster ], logs: [] } as unknown as Combat;
        // Rodada nova: as ações voltam, mas o Movimento continua perdido
        caster.actions = { padrao: 1, bonus: 1, movimento: 1, reacao: 1 };
        // O turno de outro não conta
        processEffectTicks(combat, { type: 'turn_advance', newCombatantId: 'outro' });
        expect(combatantActionBlocks(combat, 'aria').no_dodge).toHaveLength(1);
        // Começa o próximo turno dele (abrindo a rodada): a esquiva volta, o Movimento não
        processEffectTicks(combat, { type: 'turn_start', combatantId: 'aria' });
        expect(combatantActionBlocks(combat, 'aria').no_dodge).toHaveLength(0);
        expect(effectiveBudget(caster).movimento).toBe(0);
        // E no turno seguinte ao perdido tudo volta
        processEffectTicks(combat, { type: 'turn_advance', newCombatantId: 'aria' });
        expect(effectiveBudget(caster).movimento).toBe(1);
    });
});
