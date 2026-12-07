import { canConsumeCustomBars, lockedCustomBarIds, nextLockedCustomBarIds } from '../customBarsConsumption';

describe('customBarsConsumption', () => {
    it('sem o campo todos consomem; lixo vale vazio', () => {
        expect(canConsumeCustomBars({}, 'a')).toBe(true);
        expect(canConsumeCustomBars(null, 'a')).toBe(true);
        expect(lockedCustomBarIds({ customBarsLocked: 'x' })).toEqual([]);
        expect(lockedCustomBarIds({ customBarsLocked: [ 'a', 3, '' ] })).toEqual([ 'a' ]);
    });

    it('ficha travada não consome, as outras sim', () => {
        const campaign = { customBarsLocked: [ 'a' ] };
        expect(canConsumeCustomBars(campaign, 'a')).toBe(false);
        expect(canConsumeCustomBars(campaign, 'b')).toBe(true);
        expect(canConsumeCustomBars(campaign, undefined)).toBe(true);
    });

    it('salvar trava quem não está ativo e preserva ids fora da campanha', () => {
        expect(nextLockedCustomBarIds([ 'old' ], [ 'a', 'b', 'c' ], new Set([ 'b' ]))).toEqual([ 'old', 'a', 'c' ]);
        expect(nextLockedCustomBarIds([ 'a' ], [ 'a', 'b' ], new Set([ 'a', 'b' ]))).toEqual([]);
    });
});
