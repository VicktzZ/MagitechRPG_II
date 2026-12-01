import { buildEditSnapshot, collectCharsheetChanges } from '../../components/campaign/gmDashboard/modals/charsheetDetails/charsheetEdit'
import { accessoriesOf, baseStatsOf, composeWeapon, isDamageTerm, weaponSaveFields } from '../weaponEdit'

const weapon = {
    id: 'w',
    name: 'Adaga',
    weight: 1,
    description: 'Uma adaga.',
    effect: { value: '1d4', critValue: '2d4', critChance: 20 },
    accessories: ['Cano curto']
}

describe('edição de arma', () => {
    test('o acessório muda dano, acerto, margem, peso e descrição; tirar desfaz tudo', () => {
        const base = baseStatsOf(weapon)
        const mods = [{ name: 'Electrochip', damage: '1d6', hit: 1, critMargin: 1, weight: 0.5 }]
        const next = composeWeapon(weapon, base, mods)
        expect(next['effect']).toEqual({ value: '1d4+1d6', critValue: '2d4+1d6', critChance: 19 })
        expect([next['hitBonus'], next['weight'], next['accessories']]).toEqual([1, 1.5, ['Electrochip']])
        expect(next['description']).toBe(
            'Uma adaga.\n\nAcessórios:\n• Electrochip: +1d6 de dano, +1 no acerto, margem de crítico −1, +0.5 kg'
        )

        const clean = composeWeapon(next, baseStatsOf(next), [])
        expect([clean['effect'], clean['weight'], clean['description'], clean['hitBonus']]).toEqual([
            weapon.effect,
            1,
            'Uma adaga.',
            0
        ])
    })

    test('acessório antigo vem sem efeito; dano a mais precisa ser número ou dado', () => {
        expect(accessoriesOf(weapon)).toEqual([{ name: 'Cano curto' }])
        expect([isDamageTerm('2'), isDamageTerm('+1d4'), isDamageTerm('muito')]).toEqual([true, true, false])
    })

    test('salvar troca só a arma e ajusta a carga', () => {
        const fields = weaponSaveFields([weapon, { id: 'x', weight: 2 }], 0, { ...weapon, weight: 1.5 }, {
            capacity: { cargo: 99 }
        })
        // a carga sai das armas novas, não do número gravado
        expect(fields['capacity.cargo']).toBe(3.5)
        expect((fields['inventory.weapons'] as unknown[])[1]).toEqual({ id: 'x', weight: 2 })
    })
})

describe('carga editada pelo mestre em "Informações"', () => {
    const charsheet = {
        capacity: { max: 20, cargo: 99 },
        inventory: { money: 0, weapons: [{ id: 'w', name: 'Faca', weight: 2 }], armors: [], items: [] }
    } as never

    test('digitar a carga atual grava o ajuste sobre a soma dos itens', () => {
        const base = buildEditSnapshot(charsheet)
        // a tela parte da soma (2), não do número velho gravado (99)
        expect(base.capacity!.cargo).toBe(2)
        const edited = { ...base, capacity: { ...base.capacity!, cargo: 5.5 } }
        expect(collectCharsheetChanges(edited, base)).toEqual({ 'capacity.cargo': 5.5, 'capacity.adjust': 3.5 })
        expect(collectCharsheetChanges(base, base)).toEqual({})
    })

    test('tirar um item sem tocar na carga recalcula o número gravado', () => {
        const base = buildEditSnapshot(charsheet)
        const edited = { ...base, inventory: { ...base.inventory!, weapons: [] } }
        expect(collectCharsheetChanges(edited, base)).toMatchObject({ 'capacity.cargo': 0 })
    })
})
