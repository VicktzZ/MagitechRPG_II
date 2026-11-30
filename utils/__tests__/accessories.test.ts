// o barril puxa um enum com erro de tipo antigo (ver CLAUDE.md)
jest.mock('@enums', () => ({ MessageType: {} }))
jest.mock('@models', () => ({ Message: class {} }))

import { accessoryHitLines, armorBonusUpdate, equipArmor, rollAccessories, transformDamage, validateAccessories } from '../accessories'
import { composeWeapon, baseStatsOf, equipWeapon } from '../weaponEdit'
import { rollWeaponDamage } from '../combat/weaponRoller'

const pistol = {
    name: 'Pistola',
    weaponKind: 'Pistola',
    categ: 'Arma de Fogo (Leve)',
    kind: 'Padrão',
    range: 'Padrão (9m)',
    magazineSize: 12,
    bonus: 'Pontaria',
    hit: 'des',
    weight: 2,
    description: '',
    effect: { value: '2d6', critValue: '2d10', critChance: 20, effectType: 'Perfurante' }
}
const sword = { name: 'Espada', categ: 'Arma Branca (Leve)', weight: 3, effect: { value: '1d8', critValue: '2d8' } }

describe('acessórios', () => {
    test('espaços: 3 científicos, ou 2 e 1 mágico, ou 2 mágicos; armadura nunca com 2 mágicos', () => {
        const ok = (names: string[], item = sword) => validateAccessories('weapon', names, item) === null
        expect(ok(['Lasering', 'Gravitron', 'Electrochip'])).toBe(true)
        expect(ok(['Lasering', 'Gravitron', 'Repetidor'])).toBe(true)
        expect(ok(['Repetidor', 'Paralisante'])).toBe(true)
        expect(ok(['Lasering', 'Repetidor', 'Paralisante'])).toBe(false)
        expect(ok(['Lasering', 'Gravitron', 'Electrochip', 'Repetidor'])).toBe(false)
        expect(ok(['CNT', 'Lasering', 'Gravitron'])).toBe(false)
        expect(ok(['Espaços adicionais', 'Lasering', 'Gravitron', 'Electrochip', 'Lanterna', 'Nióbio sônico'])).toBe(true)
        expect(ok(['Empunhadura'])).toBe(false) // só fogo e longo alcance
        expect(ok(['Gravitron'], pistol)).toBe(false) // só corpo a corpo
        expect(ok(['Cano/Lâmina Estriada', 'Cano/Lâmina Estriada'])).toBe(true)
        expect(ok(['Lanterna', 'Lanterna'])).toBe(false)
        expect(validateAccessories('armor', ['Reservatório de Mana', 'DSD'], {})).not.toBeNull()
        expect(validateAccessories('armor', ['Revestimento de Tungstênio', 'Exoesqueleto mecânico'], {})).not.toBeNull()
    })

    test('regras de dado: estriada, tungstênio, teleguiada e ponta oca', () => {
        const run = (names: string[], damage = '2d6', crit = '2d10') => transformDamage(damage, crit, names)
        expect(run(['Cano/Lâmina Estriada']).damage).toBe('2d8')
        expect(run(['Cano/Lâmina Estriada'], '1d12').damage).toBe('1d12')
        expect(run(['Cano/Lâmina Estriada', 'Cano/Lâmina Estriada'], '1d12').damage).toBe('1d20')
        expect(run(['Ponta de tungstênio']).damage).toBe('3d6')
        expect(run(['Munição teleguiada'], '2d10', '4d10')).toMatchObject({ damage: '1d8-5', critical: '3d8-5' })
        expect(run(['Ponta oca'], '1d10', '2d10').critical).toBe('3d10')
        expect(run(['Ponta oca'], '2d6', '')).toMatchObject({ critical: '', critMultiplierBonus: 1 })
    })

    test('a arma equipada muda sozinha e tirar o acessório desfaz', () => {
        const equipped = equipWeapon(pistol, ['Empunhadura', 'Munição perfurante', 'Mira'])
        expect(equipped).toMatchObject({ hitBonus: 3, range: 'Médio (18m)', weight: 5, autoHit: false })
        expect(equipped['effect'].critChance).toBe(19)
        const guided = equipWeapon(pistol, ['Munição teleguiada', 'Switch Elemental', 'Pente estendido'], 'FOGO')
        expect(guided).toMatchObject({ autoHit: true, hitExpertise: 'Tecnologia', magazineSize: 18 })
        expect(guided['effect'].effectType).toBe('FOGO')
        const bare = composeWeapon(guided, baseStatsOf(guided), [])
        expect(bare).toMatchObject({ autoHit: false, hitExpertise: '', bonus: 'Pontaria', magazineSize: 12, weight: 2 })
        expect(bare['effect']).toMatchObject({ value: '2d6', critValue: '2d10', effectType: 'Perfurante' })
        expect(equipWeapon(sword, ['Gravitron'])['effect'].value).toBe('1d8+3d6')
        expect(accessoryHitLines(equipWeapon(sword, ['Paralisante']), () => 0.3)[0]).toContain('paralisado')
    })

    test('ataque leve fica com 25% e fórmula negativa não passa de zero', () => {
        expect(rollWeaponDamage({ effect: { value: '40' } } as never, false, { light: true })?.total).toBe(10)
        expect(rollWeaponDamage({ effect: { value: '1d4-9' } } as never, false)?.total).toBe(0)
    })

    test('armadura: AP, peso e o que vai para a ficha, na entrada e na saída', () => {
        const armor = equipArmor({ ap: 3, value: 3, weight: 5 }, ['Exoesqueleto mecânico', 'Reservatório de Mana'])
        expect(armor).toMatchObject({ ap: 6, value: 6, weight: 12 })
        const sheet = {
            stats: { ap: 5, maxAp: 5, mp: 4, maxMp: 20 },
            displacement: 9,
            capacity: { max: 10 },
            expertises: { Atletismo: { value: 1 } }
        }
        expect(armorBonusUpdate(sheet, armor, 1, { ap: true })).toEqual({
            'stats.maxMp': 30,
            'stats.mp': 14,
            'stats.ap': 8,
            'stats.maxAp': 8,
            displacement: 15,
            'expertises.Atletismo.value': 3
        })
        expect(armorBonusUpdate({ ...sheet, stats: { mp: 28, maxMp: 30 } }, armor, -1)).toMatchObject({
            'stats.maxMp': 20,
            'stats.mp': 20
        })
    })

    test('o sorteio da loja só entrega combinações válidas', () => {
        for (let index = 0; index < 60; index++) {
            const names = rollAccessories('weapon', pistol)
            expect(names.length).toBeGreaterThan(0)
            expect(validateAccessories('weapon', names, pistol)).toBeNull()
            expect(validateAccessories('armor', rollAccessories('armor', {}), {})).toBeNull()
        }
    })
})
