import { applyStockEdit, canSeeShop, EMPTY_SHOP_FILTER, filterShopItems, parseStockEdit, purchaseRestriction, shopHighlights } from '../shop'

const items = [
    { id: 'a', name: 'Adaga', perkType: 'ARMA', rarity: 'Comum', price: 10 },
    { id: 'b', name: 'Colete', perkType: 'ARMADURA', rarity: 'Épico', price: 90 }
]

describe('loja', () => {
    test('visibilidade: o mestre vê tudo, o jogador só se a loja o inclui', () => {
        const shop = { visibleToAll: false, visibleToPlayers: ['u1'] }
        expect([canSeeShop(shop, 'u1', false), canSeeShop(shop, 'u2', false), canSeeShop(shop, 'u2', true)]).toEqual([true, false, true])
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

    test('filtros: busca sem acento, tipo, só o que dá para pagar e ordem', () => {
        const names = (patch: object) => filterShopItems(items, { ...EMPTY_SHOP_FILTER, ...patch }, 50).map(item => item.name)
        expect(names({ search: 'epico' })).toEqual(['Colete'])
        expect(names({ kind: 'weapon' })).toEqual(['Adaga'])
        expect(names({ affordableOnly: true })).toEqual(['Adaga'])
        expect(names({ sort: 'expensive' })).toEqual(['Colete', 'Adaga'])
    })

    test('destaques do cartão saem do tipo, sem campos vazios', () => {
        expect(shopHighlights('ARMA', { effect: { value: '1d8' }, hit: 'des' })).toEqual([
            { label: 'Dano', value: '1d8' },
            { label: 'Acerto', value: 'DES' }
        ])
    })
})
