import type { Dice, DiceEffect } from '@models/types/dices'
import type { SearchCommand } from './types'

/** Rolagens do jogador. Só recebem o que a tela dele já mostra: as perícias e os dados da própria ficha */

interface ExpertiseItem {
    label: string
    detail?: string
}

/** Cada perícia pede um segundo passo: "Rolar" (a primeira opção) ou "Ver na ficha" */
export function expertiseCommands(
    expertises: readonly ExpertiseItem[],
    actions: { roll: (index: number) => void; view: (label: string) => void }
): SearchCommand[] {
    return expertises.map(({ label, detail }, index) => ({
        id: `player:expertise:${label}`,
        group: 'Perícias',
        title: label,
        detail,
        keywords: 'rolar teste',
        children: () => [
            {
                id: `player:expertise:${label}:roll`,
                group: label,
                title: 'Rolar',
                detail,
                run: () => actions.roll(index)
            },
            {
                id: `player:expertise:${label}:view`,
                group: label,
                title: 'Ver na ficha',
                run: () => actions.view(label)
            }
        ]
    }))
}

const TARGET_LABEL: Record<DiceEffect['target'], string> = { lp: 'LP', mp: 'MP', ap: 'AP', ammo: 'munição' }

const describeEffect = (effect: DiceEffect): string =>
    `${effect.operation === 'increase' ? '+' : '-'}${effect.type === 'constant' ? effect.value ?? 0 : '[resultado]'} ${
        TARGET_LABEL[effect.target]
    }`

/**
 * Dados personalizados. Sem efeito, rola no primeiro Enter; o que altera a ficha passa pelo segundo passo, que diz o efeito;
 * com valor variável (precisa ser digitado no próprio dado) a busca só leva até ele.
 */
export function diceCommands<T extends Pick<Dice, 'id' | 'name' | 'dices' | 'effects'>>(
    dices: readonly T[],
    actions: { roll: (dice: T) => void; view: () => void }
): SearchCommand[] {
    return dices.map((dice, index) => {
        const base = {
            id: `player:dice:${dice.id || index}`,
            group: 'Dados',
            title: dice.name,
            keywords: 'dado rolar'
        }
        const formula = dice.dices.map(each => `${each.quantity}d${each.faces}`).join(' + ')
        const effects = dice.effects ?? []

        if (effects.some(effect => effect.type === 'variable')) {
            return { ...base, detail: 'Pede um valor: abre o dado', run: actions.view }
        }
        if (effects.length === 0) return { ...base, detail: `Rolar ${formula}`, run: () => actions.roll(dice) }

        return {
            ...base,
            detail: formula,
            children: () => [
                {
                    id: `${base.id}:roll`,
                    group: dice.name,
                    title: `Rolar: ${effects.map(describeEffect).join(', ')}`,
                    detail: 'Altera a ficha',
                    run: () => actions.roll(dice)
                },
                { id: `${base.id}:view`, group: dice.name, title: 'Ver na ficha', run: actions.view }
            ]
        }
    })
}
