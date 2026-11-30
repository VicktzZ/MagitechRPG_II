import type { Combatant } from '@models'
import { moveInOrder, removeFromOrder } from '../turnList'

const make = (currentTurnIndex: number, acted: string[] = []) => ({
    phase: 'ACTION' as const,
    currentTurnIndex,
    combatants: ['a', 'b', 'c'].map(id => ({ id, hasActed: acted.includes(id) }) as Combatant)
})

const ids = (combat: ReturnType<typeof make>): string[] => combat.combatants.map(c => c.id)
const turn = (combat: ReturnType<typeof make>): string | undefined => combat.combatants[combat.currentTurnIndex]?.id

describe('removeFromOrder', () => {
    test('tirar quem vem antes não muda quem tem a vez', () => {
        const combat = make(1, ['a'])
        expect(removeFromOrder(combat, 'a')?.newCurrent).toBeNull()
        expect(turn(combat)).toBe('b')
    })

    test('tirar quem tem a vez passa para o próximo que não agiu', () => {
        const combat = make(1, ['a'])
        expect(removeFromOrder(combat, 'b')?.newCurrent?.id).toBe('c')
        expect(turn(combat)).toBe('c')
    })

    test('sem ninguém para agir, avisa que a rodada acabou', () => {
        const combat = make(2, ['a', 'b'])
        expect(removeFromOrder(combat, 'c')).toMatchObject({ newCurrent: null, roundOver: true })
        expect(turn(combat)).toBe('b')
    })

    test('id desconhecido não mexe em nada', () => {
        expect(removeFromOrder(make(0), 'z')).toBeNull()
    })
})

describe('moveInOrder', () => {
    test('quem tem a vez continua o mesmo', () => {
        const combat = make(1)
        expect(moveInOrder(combat, 'c', -1)).toBe(true)
        expect(ids(combat)).toEqual(['a', 'c', 'b'])
        expect(turn(combat)).toBe('b')
    })

    test('nas pontas não anda', () => {
        const combat = make(0)
        expect(moveInOrder(combat, 'a', -1)).toBe(false)
        expect(moveInOrder(combat, 'c', 1)).toBe(false)
        expect(ids(combat)).toEqual(['a', 'b', 'c'])
    })
})
