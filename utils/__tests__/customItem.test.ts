import { isCustomItemType, validateCustomItem } from '../customItem'

// Corpos reais do formulário "Adicionar Item Customizado" (o servidor os recebia como 400 "categ must be a string")
const ITEM = { name: 'Poção X', description: 'Cura um pouco', rarity: 'Comum', weight: 0, quantity: 1, level: 1, kind: 'Padrão' }
const ARMOR = {
    name: 'Casaco', rarity: 'Comum', description: 'desc', weight: 0, quantity: 1, kind: 'Padrão', categ: 'Leve', value: 0, displacementPenalty: 0,
    accessories: [ 'Não possui acessórios' ]
}
const WEAPON = {
    name: 'Faca', description: 'desc', rarity: 'Comum', weight: 0, quantity: 1, ammo: 'Não consome', categ: 'Arma Branca', bonus: 'Agilidade', hit: 'foc',
    kind: 'Padrão', range: 'Corpo-a-corpo', accessories: [ 'Não possui acessórios' ], magazineSize: 0,
    effect: { effectType: 'Cortante', critChance: 20, critValue: '2d6', value: '1d6' }
}

const properties = (errors: Awaited<ReturnType<typeof validateCustomItem>>): string[] => errors.map(error => error.property)

describe('item customizado da campanha', () => {
    it('item comum, armadura e arma passam pela classe do próprio tipo', async () => {
        expect(await validateCustomItem('item', ITEM)).toEqual([])
        expect(await validateCustomItem('armor', ARMOR)).toEqual([])
        expect(await validateCustomItem('weapon', WEAPON)).toEqual([])
    })

    it('o item comum não é cobrado como arma (era o 400 "categ must be a string")', async () => {
        const asWeapon = await validateCustomItem('weapon', ITEM)
        expect(properties(asWeapon)).toEqual(expect.arrayContaining([ 'categ', 'range', 'hit', 'bonus' ]))
        expect(await validateCustomItem('item', ITEM)).toEqual([])
    })

    it('ainda recusa o que falta no tipo pedido', async () => {
        expect(properties(await validateCustomItem('item', { ...ITEM, kind: undefined }))).toEqual([ 'kind' ])
        expect(properties(await validateCustomItem('armor', { ...ARMOR, categ: undefined }))).toEqual([ 'categ' ])
        expect(properties(await validateCustomItem('item', { ...ITEM, name: 5 }))).toContain('name')
    })

    it('só aceita os três tipos', () => {
        expect(isCustomItemType('weapon')).toBe(true)
        expect(isCustomItemType('armor')).toBe(true)
        expect(isCustomItemType('item')).toBe(true)
        expect(isCustomItemType('constructor')).toBe(false)
        expect(isCustomItemType('shield')).toBe(false)
        expect(isCustomItemType(undefined)).toBe(false)
    })
})
