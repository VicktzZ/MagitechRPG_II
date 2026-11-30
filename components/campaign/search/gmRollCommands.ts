import type { Creature } from '@models'
import { describeCreatureDice, sanitizeCreatureDices, type CreatureDice } from '@utils/combat/creatureDice'
import type { SearchCommand } from './types'

/** Rolagens do mestre. Só a árvore do mestre pode usar: expõe fichas e criaturas */

interface GmExpertiseInput {
    sheetId: string
    name: string
    expertises: readonly string[]
    /** A descrição da rolagem ("2d20+1"), ou `null` quando não dá para rolar essa perícia agora */
    describe: (expertise: string) => string | null
    roll: (expertise: string) => void
}

/** "Aria: rolar perícia", com as perícias no segundo passo */
export function gmExpertiseCommand({ sheetId, name, expertises, describe, roll }: GmExpertiseInput): SearchCommand {
    const group = `${name}: rolar perícia`
    return {
        id: `gm:expertise:${sheetId}`,
        group: 'Rolagens',
        title: group,
        keywords: 'teste dado',
        children: () =>
            [ ...expertises ]
                .sort((a, b) => a.localeCompare(b, 'pt-BR'))
                .flatMap(expertise => {
                    const detail = describe(expertise)
                    if (detail === null) return []
                    return [
                        {
                            id: `gm:expertise:${sheetId}:${expertise}`,
                            group,
                            title: expertise,
                            detail,
                            run: () => roll(expertise)
                        }
                    ]
                })
    }
}

type CreatureWithDices = Pick<Creature, 'id' | 'name' | 'dices'>

export function creatureDiceCommands<T extends CreatureWithDices>(
    creatures: readonly T[],
    roll: (creature: T, dice: CreatureDice) => void
): SearchCommand[] {
    return creatures.flatMap(creature =>
        sanitizeCreatureDices(creature.dices).map(dice => ({
            id: `gm:creature-dice:${creature.id}:${dice.id}`,
            group: 'Dados das criaturas',
            title: `${creature.name || 'Sem nome'}: ${dice.name}`,
            detail: describeCreatureDice(dice),
            keywords: 'rolar criatura',
            run: () => roll(creature, dice)
        }))
    )
}
