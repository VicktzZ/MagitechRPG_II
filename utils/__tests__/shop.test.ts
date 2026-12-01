import {
    applyStockEdit,
    carriedAfterPurchase,
    hasStockQuantity,
    MAX_SHOP_QUANTITY,
    manualStock,
    toSheetMoney,
    asPurchasedData,
    canSeeShop,
    EMPTY_SHOP_FILTER,
    filterShopItems,
    parseStockEdit,
    purchaseRestriction,
    shopHighlights,
    allocateByWeight,
    alreadyOwned,
    pickByProportion,
    proportionShortages,
    parseReprice,
    repriceStock,
    rarityBonusText
} from '../shop'
import { addToFormula, planUpgrade } from '../shopUpgrade'

const items = [
    { id: 'a', name: 'Adaga', perkType: 'ARMA', rarity: 'Comum', price: 10 },
    { id: 'b', name: 'Colete', perkType: 'ARMADURA', rarity: 'Épico', price: 90 }
]

describe('loja', () => {
    test('proporção entre os tipos soma o total e é um teto: tipo sem itens não é completado pelos outros', () => {
        expect(allocateByWeight(10, ['ARMA', 'ITEM'], { ARMA: 3, ITEM: 2 })).toEqual({ ARMA: 6, ITEM: 4 })
        expect(Object.values(allocateByWeight(5, ['a', 'b', 'c'])).reduce((x, y) => x + y)).toBe(5)
        const pool = ['a1', 'b1', 'b2', 'b3']
        const picked = pickByProportion(
            pool,
            4,
            ['a', 'b'],
            { a: 1, b: 1 },
            entry => entry[0]!,
            (list, count) => list.slice(0, count)
        )
        expect(picked.sort()).toEqual(['a1', 'b1', 'b2'])
        expect(proportionShortages(picked, 4, ['a', 'b'], { a: 1, b: 1 }, entry => entry[0]!)).toEqual([
            { type: 'a', got: 1, wanted: 2 }
        ])
    })

    test('novo multiplicador no estoque não acumula arredondamento e voltar devolve o preço', () => {
        const stock = [{ id: 'a', price: 15 }]
        const doubled = repriceStock(stock, 1.5, 3)
        expect(doubled[0]!.price).toBe(30)
        expect(repriceStock(repriceStock(doubled, 3, 1.1), 1.1, 1.5)[0]!.price).toBe(15)
        expect(parseReprice({ priceMultiplier: 2 })).toBe(2)
        expect([parseReprice({ priceMultiplier: 0 }), parseReprice({ priceMultiplier: '2' }), parseReprice({})]).toEqual([
            null,
            null,
            null
        ])
    })

    test('bônus da raridade mostra só o que foi somado ao item', () => {
        const upgraded = { rarity: 'Raro', effect: { originalValue: '2d6', originalCritValue: '3d6' } }
        expect(rarityBonusText('ARMA', upgraded)).toBe('+4 no dano · +8 no crítico')
        expect(rarityBonusText('ARMA', { rarity: 'Raro', effect: { value: '2d6' } })).toBe('Nenhum somado')
        expect(rarityBonusText('ARMADURA', { rarity: 'Épico', originalValue: 2, value: 5 })).toBe('+3 de AP')
        expect(rarityBonusText('ARMADURA', { rarity: 'Épico', originalValue: 2, value: 5, ap: 2 })).toBe('Nenhum somado')
        expect(rarityBonusText('ARMA', { rarity: 'Comum' })).toBe('')
        expect(rarityBonusText('ITEM', { rarity: 'Raro' })).toBe('')
    })

    test('magia que a ficha já tem não se compra de novo', () => {
        expect(alreadyOwned({ spells: ['s1'] }, 'MAGIA', { id: 's1' })).toBe('Essa magia já está na ficha')
        expect(alreadyOwned({ spells: [] }, 'MAGIA', { id: 's1' })).toBeNull()
        expect(alreadyOwned({ spells: ['s1'] }, 'ARMA', { id: 's1' })).toBeNull()
    })

    test('upgrade: +2 no dano, +4 no crítico, +1 no AP, e não cobra duas vezes', () => {
        expect([
            addToFormula('2d6', 2),
            addToFormula('2d6+2', 2),
            addToFormula('1d8 - 2', 2),
            addToFormula('5', 2),
            addToFormula('', 2)
        ]).toEqual(['2d6+2', '2d6+4', '1d8', '7', ''])
        const sheet = {
            inventory: {
                money: 100,
                weapons: [{ id: 'w', name: 'Adaga', rarity: 'Comum', effect: { value: '1d4', critValue: '2d4' } }],
                armors: [{ id: 'r', name: 'Colete', rarity: 'Incomum', ap: 3, value: 3 }]
            },
            stats: { ap: 8, maxAp: 8 }
        }
        const weapon = planUpgrade(sheet, 'weapon', 'w', 'Comum')
        expect(
            typeof weapon !== 'string' && [weapon.fields['inventory.money'], weapon.option.upgraded['effect']]
        ).toEqual([70, { value: '1d4+2', critValue: '2d4+4' }])
        const armor = planUpgrade(sheet, 'armor', 'r', 'Incomum')
        expect(
            typeof armor !== 'string' && [
                armor.fields['stats.maxAp'],
                armor.option.upgraded['ap'],
                armor.option.upgraded['value']
            ]
        ).toEqual([9, 4, 4])
        expect(planUpgrade(sheet, 'weapon', 'w', 'Raro')).toBe('Esse item mudou ou não está mais no inventário')
    })

    test('visibilidade: o mestre vê tudo, o jogador só se a loja o inclui', () => {
        const shop = { visibleToAll: false, visibleToPlayers: ['u1'] }
        expect([canSeeShop(shop, 'u1', false), canSeeShop(shop, 'u2', false), canSeeShop(shop, 'u2', true)]).toEqual([
            true,
            false,
            true
        ])
        expect(canSeeShop({}, 'u2', false)).toBe(true)
    })

    test('limites de inventário só no Roguelite', () => {
        const sheet = { inventory: { weapons: [1, 2], armors: [1] } }
        expect(purchaseRestriction(sheet, 'ARMA', 'Roguelite')).toBe('Você já possui 2 armas')
        expect(purchaseRestriction(sheet, 'ARMADURA', 'Roguelite')).toBe('Você já possui uma armadura')
        expect(purchaseRestriction(sheet, 'ARMADURA', 'Classic')).toBeNull()
    })

    test('o mestre muda o preço ou tira o item; pedido inválido é recusado', () => {
        expect(applyStockEdit(items, { itemId: 'a', price: 5 })?.[0]?.price).toBe(5)
        expect(applyStockEdit(items, { itemId: 'a', remove: true })).toHaveLength(1)
        expect(applyStockEdit(items, { itemId: 'z', remove: true })).toBeNull()
        expect(parseStockEdit({ itemId: 'a', price: -1 })).toBeNull()
        expect(parseStockEdit({ itemId: 'a', price: 1.5 })).toBeNull()
    })

    test('o mestre muda a quantidade de um item, sem mexer no preço; fora da faixa é recusado', () => {
        const stock = [{ id: 'p', price: 10, basePrice: 10, perkType: 'ITEM', data: { quantity: 1, weight: 0.5 } }]
        expect(parseStockEdit({ itemId: 'p', quantity: 3 })).toEqual({ itemId: 'p', quantity: 3 })
        for (const quantity of [0, -1, 1.5, MAX_SHOP_QUANTITY + 1, '3', null]) {
            expect(parseStockEdit({ itemId: 'p', quantity })).toBeNull()
        }
        expect(parseStockEdit({ itemId: 'p', quantity: 3, price: 5 })).toBeNull()
        expect(applyStockEdit(stock, { itemId: 'p', quantity: 3 })?.[0]).toEqual({
            ...stock[0],
            data: { quantity: 3, weight: 0.5 }
        })
        expect(hasStockQuantity(stock[0]!)).toBe(true)
        expect(hasStockQuantity({ perkType: 'ARMA', data: { quantity: 1 } })).toBe(false)
        expect(hasStockQuantity({ perkType: 'ITEM', data: {} })).toBe(false)
        expect(carriedAfterPurchase({}, 'ITEM', { weight: 0.5, quantity: 3 })?.after).toBe(1.5)
    })

    test('quantidade manual: cada tipo recebe exatamente o que o mestre digitou', () => {
        const types = ['ARMA', 'ITEM', 'ARMADURA', 'MAGIA']
        const { itemCount, typeWeights } = manualStock(types, { ARMA: 7, ITEM: 13, ARMADURA: 0, SOBRA: 9 })
        expect(itemCount).toBe(21)
        expect(allocateByWeight(itemCount, types, typeWeights)).toEqual({ ARMA: 7, ITEM: 13, ARMADURA: 0, MAGIA: 1 })
    })

    test('loja em Ienes: o preço do estoque é em milhares e a ficha guarda o iene cheio', () => {
        expect(toSheetMoney(253, 'YEN')).toBe(253_000)
        expect(toSheetMoney(253, 'SCRAP')).toBe(253)
        expect(toSheetMoney(253, undefined)).toBe(253)
    })

    test('habilidade comprada entra em Bônus, guardando de onde veio; o resto não muda', () => {
        expect(asPurchasedData('HABILIDADE', { name: 'X', type: 'Classe' })).toEqual({
            name: 'X',
            type: 'Bônus',
            origin: 'Classe'
        })
        expect(asPurchasedData('ITEM', { type: 'Classe' })).toEqual({ type: 'Classe' })
    })

    test('filtros: busca sem acento, tipo, só o que dá para pagar e ordem', () => {
        const names = (patch: object) =>
            filterShopItems(items, { ...EMPTY_SHOP_FILTER, ...patch }, 50).map(item => item.name)
        expect(names({ search: 'epico' })).toEqual(['Colete'])
        expect(names({ kind: 'weapon' })).toEqual(['Adaga'])
        expect(names({ affordableOnly: true })).toEqual(['Adaga'])
        expect(names({ sort: 'expensive' })).toEqual(['Colete', 'Adaga'])
    })

    test('destaques do cartão saem do tipo, sem campos vazios', () => {
        expect(
            shopHighlights('ARMA', {
                effect: { value: '1d8', critValue: '2d8', critChance: 19 },
                hit: 'des',
                weight: 2
            })
        ).toEqual([
            { label: 'Teste de acerto', value: 'DES' },
            { label: 'Dano', value: '1d8' },
            { label: 'Crítico', value: '2d8 · d20 ≥ 19' },
            { label: 'Peso', value: '2 kg' }
        ])
        expect(shopHighlights('MAGIA', { level: 1, mpCost: 2 })).toContainEqual({
            label: 'DT por estágio',
            value: '15/17/20'
        })
    })

    test('carga depois da compra; o item de Capacidade soma ao máximo', () => {
        // a carga sai dos itens; o campo gravado (aqui desatualizado) não conta
        const sheet = { capacity: { cargo: 2, max: 10 }, inventory: { items: [{ weight: 3, quantity: 3 }] } }
        expect(carriedAfterPurchase(sheet, 'ARMA', { weight: 2 })).toEqual({
            before: 9,
            after: 11,
            max: 10,
            over: true
        })
        expect(carriedAfterPurchase(sheet, 'ITEM', { weight: 5, kind: 'Capacidade' })).toEqual({
            before: 9,
            after: 9,
            max: 15,
            over: false
        })
        expect(carriedAfterPurchase(sheet, 'MAGIA', {})).toBeNull()
    })
})
