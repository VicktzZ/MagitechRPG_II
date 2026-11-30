import type { Combatant } from '@models'
import { attachManaExhaustion, manaExhaustionLevel } from '../manaExhaustion'

const combat = (combatants: Partial<Combatant>[]) => ({ isActive: true, combatants: combatants as Combatant[] })

describe('exaustão de mana', () => {
    test('o nível sai do MP restante', () => {
        expect([40, 11, 10, 5, 4, 1, 0].map(mp => manaExhaustionLevel(mp, 40))).toEqual([0, 0, 1, 1, 2, 2, 3])
        expect(manaExhaustionLevel(0, 0)).toBe(0)
        expect(manaExhaustionLevel(undefined, 40)).toBe(0)
    })

    test('jogador usa a ficha; a criatura só aparece para o mestre', () => {
        const base = combat([
            { id: 'aria', type: 'player', effects: [] },
            { id: 'orc-1', type: 'creature', currentMp: 0, maxMp: 10, effects: [] }
        ])
        const sheets = [{ id: 'aria', stats: { mp: 2, maxMp: 40 } }]

        const forGM = attachManaExhaustion(base, { sheets, isGM: true })
        expect(forGM.combatants.map(c => c.effects?.map(e => e.level))).toEqual([[2], [3]])

        const forPlayer = attachManaExhaustion(base, { sheets, isGM: false })
        expect(forPlayer.combatants[1]!.effects).toEqual([])
        expect(base.combatants[0]!.effects).toEqual([])
    })

    test('sem ninguém exausto, ou no Roguelite, o combate volta como veio', () => {
        const base = combat([{ id: 'aria', type: 'player', effects: [] }])
        expect(attachManaExhaustion(base, { sheets: [{ id: 'aria', stats: { mp: 40, maxMp: 40 } }], isGM: true })).toBe(
            base
        )
        expect(
            attachManaExhaustion(base, {
                sheets: [{ id: 'aria', stats: { mp: 0, maxMp: 40 } }],
                isGM: true,
                campaignMode: 'Roguelite'
            })
        ).toBe(base)
    })
})
