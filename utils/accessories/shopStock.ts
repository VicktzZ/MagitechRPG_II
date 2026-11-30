/** A arma ou armadura da loja que sai do sorteio já com acessórios */
import { equipWeapon } from '../weaponEdit'
import { accessoriesPrice, equipArmor, rollAccessories, type AccessoryTarget } from '.'

/** Os elementos que o Switch Elemental de um item sorteado pode trazer (os primários) */
export const SWITCH_ELEMENTS = ['Fogo', 'Água', 'Terra', 'Ar', 'Eletricidade', 'Trevas', 'Luz'] as const

export interface AccessorizeOptions {
    /** Chance (0 a 100) de a peça vir com acessórios */
    chance: number
    /** Multiplica o preço dos acessórios (o dos acessórios e o geral da loja, já juntos) */
    multiplier: number
}

export function accessorize(
    target: AccessoryTarget,
    data: Record<string, any>,
    { chance, multiplier }: AccessorizeOptions,
    random: () => number = Math.random
): { data: Record<string, any>; extraPrice: number } {
    if (!(random() * 100 < chance)) return { data, extraPrice: 0 }
    const names = rollAccessories(target, data, random)
    if (names.length === 0) return { data, extraPrice: 0 }

    const element = names.includes('Switch Elemental')
        ? SWITCH_ELEMENTS[Math.floor(random() * SWITCH_ELEMENTS.length)]
        : undefined
    const equipped = target === 'weapon' ? equipWeapon(data, names, element) : equipArmor(data, names, element)
    return { data: equipped, extraPrice: Math.round(accessoriesPrice(target, names) * multiplier) }
}
