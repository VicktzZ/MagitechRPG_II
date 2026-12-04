/**
 * Segunda leva das habilidades: gatilhos na resolução do ataque, efeitos "no próximo ataque" e "contra um inimigo", metamagia nova, bônus em teste e o Prejuízo.
 * A parte do servidor que grava (uso da habilidade, dano que vira ataque pendente) depende do emulador.
 */
import type { AppliedEffect } from '@models';
import { effectDice } from '../../effectDice';
import type { PendingAttackData } from '../../pendingAttacks';
import { firedTriggers } from '../../resolveTriggers';
import {
    buildAbilityEffect,
    consumeAbilityEffects,
    critMarginReduction,
    critMultiplierSources,
    effectsAgainst,
    findPassive,
    ownedPassives,
    planCast,
    type PassiveSheet
} from '..';

// resolveTriggers grava na ficha pelo Admin SDK, e o diceRoller puxa o barril de @enums (o ts-jest barra um erro de tipo antigo dele)
jest.mock('@utils/firestore/adminDocs', () => ({}));
jest.mock('@utils/firestore/charsheetStats', () => ({}));
jest.mock('@enums', () => ({ MessageType: {} }));

const sheet = (classSkills: string[], subclassSkills: string[] = []): PassiveSheet => ({
    skills: { class: classSkills.map(name => ({ name })), subclass: subclassSkills.map(name => ({ name })) }
});

const attack = (patch: Partial<PendingAttackData> = {}) => ({ source: 'weapon', kind: 'fisico', targetId: 'orc', ...patch }) as PendingAttackData;

const effectOf = (source: 'class' | 'subclass', name: string, versus?: string): AppliedEffect => {
    const def = findPassive(source, name)!;
    return buildAbilityEffect(def, def.activation!.effect!, null, 1, 'Aria', 'aria', versus);
};

describe('gatilhos na resolução', () => {
    const passives = ownedPassives(sheet([ 'Ataque Duplo' ], [ 'Frenesi de Batalha', 'Absorção Entrópica' ]));
    const fired = (side: 'attacker' | 'target', pending: PendingAttackData, hit: boolean, dealt: number, resisted = false) =>
        firedTriggers(passives, pending, { hit, dealt, resisted }, { side, maxLp: 100, enemy: true }).map(entry => entry.def.name);

    it('errar, sofrer 15% ou mais e escapar de magia inimiga', () => {
        expect(fired('attacker', attack(), false, 0)).toEqual([ 'Ataque Duplo' ]);
        expect(fired('target', attack(), true, 14)).toEqual([]);
        expect(fired('target', attack(), true, 15)).toEqual([ 'Frenesi de Batalha' ]);
        expect(fired('target', attack({ source: 'spell', kind: 'magico' }), true, 0, true)).toEqual([ 'Absorção Entrópica' ]);
        expect(fired('target', attack({ source: 'spell', kind: 'magico' }), true, 5)).toEqual([]);
    });

    it('dano de habilidade (sem teste de acerto) não erra nem é "escapado"', () => {
        expect(fired('attacker', attack({ noDefense: true }), false, 0)).toEqual([]);
        expect(fired('target', attack({ source: 'manual', kind: 'magico', noDefense: true }), false, 0)).toEqual([]);
    });
});

describe('efeitos de um ataque só', () => {
    it('"no próximo ataque" sai depois dele; o marcado contra um inimigo só vale contra ele', () => {
        const stealthStrike = effectOf('subclass', 'Assassino Etéreo');
        const lead = effectOf('subclass', 'Liderar', 'orc');
        const both = [ stealthStrike, lead ];
        expect(effectsAgainst(both, 'goblin')).toEqual([ stealthStrike ]);
        expect(effectsAgainst(both, 'orc')).toEqual(both);
        expect(consumeAbilityEffects(both, 'weapon', 'orc')).toEqual([ lead ]);
    });
});

describe('metamagia, testes e Prejuízo', () => {
    const spell = { type: 'Ataque (imediato)', level: 2, element: 'FOGO', execution: 'Padrão' };

    it('Magia Simbólica com Furtiva soma ao efeito; Instável traz a tabela do caos', () => {
        const passives = ownedPassives(sheet([ 'Magia Simbólica', 'Magia Furtiva' ], [ 'Magia Instável' ]));
        const plan = planCast({ spell, stage: 1, stageCount: 3, passives, context: { sheet: null }, selected: [ 'symbolic', 'chaos' ], baseCost: 4, twin: 'none', quickCastReady: false, fixed: false, fixedAtMaxStage: false, guidedDice: 0 });
        expect(plan.cost).toBe(9);
        expect(plan.effectSpecs).toEqual([ expect.objectContaining({ source: 'Magia Furtiva', dice: [ '2d4' ], flat: 1 }) ]);
        expect(plan.tables[0]!.results).toHaveLength(6);
    });

    it('Aura Serena soma em RES Mental; Esforço não vale na esquiva nem na resistência', () => {
        expect(effectDice([ effectOf('subclass', 'Aura Serena') ], 'resistance', 'RES Mental').flat).toBe(2);
        const effort = [ effectOf('class', 'Esforço') ];
        expect(effectDice(effort, null, 'Atletismo').flat).toBe(2);
        expect(effectDice(effort, 'dodge', 'Reflexos').flat).toBeUndefined();
        expect(effectDice(effort, 'resistance', 'RES Física').flat).toBeUndefined();
    });

    it('Prejuízo: crítico acima de 15 no alvo em estado negativo e ×3 furtivo', () => {
        const passives = ownedPassives(sheet([ 'Prejuízo' ]));
        expect(critMarginReduction(passives, { sheet: null }, 'weapon').reduction).toBe(0);
        expect(critMarginReduction(passives, { sheet: null, targetDebuffed: true }, 'weapon').reduction).toBe(4);
        expect(critMultiplierSources(passives, { sheet: null, stealthy: true }, 'spell')).toEqual([ 3 ]);
    });
});
