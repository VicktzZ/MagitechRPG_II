import { parseNextTest, takeNextTest } from '../nextTest';
import { parseReductionRequest, planReductions } from '../tempReductions';
import { applyOverVital } from '../vitals';

const sheet = () => ({
    stats: { lp: 40, maxLp: 40, mp: 5, maxMp: 20, ap: 8, maxAp: 8 },
    expertises: { Luta: { value: 4, defaultAttribute: 'vig' } }
});

/** Aplica o plano como o banco faria com os caminhos de campo */
const apply = (target: any, fields: Record<string, unknown>): any => {
    const next = JSON.parse(JSON.stringify(target));
    for (const [ path, value ] of Object.entries(fields)) {
        const [ head, tail ] = path.split('.') as [ string, string? ];
        if (tail) next[head][tail] = value;
        else next[head] = value;
    }
    return next;
};

describe('reduções temporárias', () => {
    test('tira do máximo e da perícia, e devolver volta ao que era', () => {
        const reduced = apply(sheet(), planReductions(sheet(), { maxLp: 10, maxAp: 3, expertises: { Luta: 2 } }).fields);
        expect(reduced.stats).toMatchObject({ maxLp: 30, lp: 30, maxAp: 5, ap: 5 });
        expect(reduced.expertises.Luta.value).toBe(2);

        const restored = apply(reduced, planReductions(reduced, { maxLp: 0, maxAp: 0, expertises: { Luta: 0 } }).fields);
        // LP não cura sozinho; o AP (armadura) volta junto
        expect(restored.stats).toMatchObject({ maxLp: 40, lp: 30, maxAp: 8, ap: 8 });
        expect(restored.expertises.Luta.value).toBe(4);
        expect(restored.reductions).toEqual({});
    });

    test('repetir o mesmo pedido não tira duas vezes', () => {
        const reduced = apply(sheet(), planReductions(sheet(), { maxMp: 5 }).fields);
        expect(planReductions(reduced, { maxMp: 5 }).fields).toEqual({});
    });

    test('não tira mais do que a ficha tem, e ignora perícia que ela não tem', () => {
        const plan = planReductions(sheet(), { maxMp: 999, expertises: { Inventada: 3 } });
        expect(plan.reductions).toEqual({ maxMp: 20 });
        expect(plan.fields['stats.maxMp']).toBe(0);
    });

    test('pedido fora do formato é recusado', () => {
        expect(parseReductionRequest({ maxLp: -10000 })).toBeNull();
        expect(parseReductionRequest({ lp: 3 })).toBeNull();
        expect(parseReductionRequest({})).toBeNull();
        expect(parseReductionRequest({ expertises: { Luta: 1.5 } })).toBeNull();
        expect(parseReductionRequest({ maxLp: 0 })).toEqual({ maxLp: 0 });
    });
});

describe('buffs', () => {
    test('negativo soma no máximo e na perícia, e desfazer volta sem perder a sobrecura que já havia', () => {
        const over = { ...sheet(), stats: { ...sheet().stats, lp: 45 } };
        const buffed = apply(over, planReductions(over, { maxLp: -10, maxAp: -2, expertises: { Luta: -3 } }).fields);
        expect(buffed.stats).toMatchObject({ maxLp: 50, lp: 45, maxAp: 10, ap: 10 });
        expect(buffed.expertises.Luta.value).toBe(7);

        const restored = apply(buffed, planReductions(buffed, { maxLp: 0, maxAp: 0, expertises: { Luta: 0 } }).fields);
        expect(restored.stats).toMatchObject({ maxLp: 40, lp: 40, maxAp: 8, ap: 8 });
        const reduced = apply(over, planReductions(over, { maxLp: 10 }).fields);
        expect(reduced.stats).toMatchObject({ maxLp: 30, lp: 35 });
        expect(applyOverVital(10, 40, 5)).toBe(45);
        expect(applyOverVital(45, 40, 0)).toBe(40);
        expect(applyOverVital(10, 40, 0)).toBe(10);
    });
});

describe('próximo teste', () => {
    const marked = { nextTest: { all: 1, expertises: { Luta: -3, Magia: 2 } } };

    it('o teste leva o geral mais o da perícia e o resto continua esperando', () => {
        expect(takeNextTest(marked, 'Luta')).toEqual({ amount: -2, rest: { expertises: { Magia: 2 } } });
        expect(takeNextTest(marked, '')).toEqual({ amount: 1, rest: { expertises: { Luta: -3, Magia: 2 } } });
        expect(takeNextTest({}, 'Luta')).toEqual({ amount: 0, rest: {} });
    });

    it('recusa pedido fora do formato e tira zeros', () => {
        expect(parseNextTest({ all: 0, expertises: { Luta: 2, Foco: 0 } })).toEqual({ expertises: { Luta: 2 } });
        expect(parseNextTest({ all: 1.5 })).toBeNull();
        expect(parseNextTest({ maxLp: 1 })).toBeNull();
    });
});
