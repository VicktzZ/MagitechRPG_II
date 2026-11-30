import { halveDiceFormula, halveExtraSpec } from '../lightAttack'

describe('ataque leve', () => {
    test('metade dos dados; o dado ímpar entra com metade das faces', () => {
        expect(halveDiceFormula('2d6')).toBe('1d6')
        expect(halveDiceFormula('1d8')).toBe('1d4')
        expect(halveDiceFormula('3d6')).toBe('1d6+1d3')
        expect(halveDiceFormula('d12')).toBe('1d6')
    })

    test('o bônus fixo cai pela metade, para baixo', () => {
        expect(halveDiceFormula('2d6 + 5')).toBe('1d6+2')
        expect(halveDiceFormula('4d4-3')).toBe('2d4-1')
        expect(halveDiceFormula('1')).toBe('0')
    })

    test('fórmula que não é soma simples fica para quem rola', () => {
        expect(halveDiceFormula('(1d6)*2')).toBeNull()
        expect(halveDiceFormula('fogo')).toBeNull()
    })

    test('o dano adicional também vai pela metade', () => {
        expect(halveExtraSpec({ source: 'Armado', dice: ['1d8', '2d6'], flat: 5, sameDie: 0 })).toEqual({
            source: 'Armado',
            dice: ['1d4', '1d6'],
            flat: 2,
            sameDie: 0
        })
    })
})
