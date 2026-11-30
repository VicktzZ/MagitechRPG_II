import { lightDamage } from '../lightAttack'

describe('ataque leve', () => {
    test('25% do total, para baixo, com mínimo 1', () => {
        expect([lightDamage(40), lightDamage(11), lightDamage(7), lightDamage(3), lightDamage(0)]).toEqual([10, 2, 1, 1, 1])
    })
})
