import { command, confirmStep } from './commands'
import type { SearchCommand } from './types'

interface SpellActions<T, S> {
    /** Os estágios que dá para conjurar agora, já com o rótulo ("Estágio 2 · 5 MP") */
    stages: (spell: T) => ReadonlyArray<{ stage: S; label: string }>
    /** O estágio conjurado com sucesso que espera o "Efetuar" */
    pending: (spell: T) => S | undefined
    sustained: (spell: T) => boolean
    cast: (spell: T, stage: S) => void
    effect: (spell: T, stage: S) => void
    end: (spell: T) => void
    see: (spell: T) => void
}

/** Magias da própria ficha: o segundo passo lista o que dá para fazer, com o custo. Só nomes entram no índice */
export function spellCommands<T extends { id?: string; name: string }, S>(
    spells: readonly T[],
    actions: SpellActions<T, S>
): SearchCommand[] {
    return spells.map(spell => {
        const id = `player:spell:${spell.id || spell.name}`
        return {
            id,
            group: 'Magias',
            title: spell.name,
            keywords: 'conjurar efetuar',
            children: () => {
                const pending = actions.pending(spell)
                const casting = actions.sustained(spell)
                    ? [ confirmStep(`${id}:end`, spell.name, 'Desconjurar', () => { actions.end(spell) }) ]
                    : actions.stages(spell).map(({ stage, label }) =>
                        command(`${id}:cast:${String(stage)}`, spell.name, `Conjurar: ${label}`, () => { actions.cast(spell, stage) })
                    )
                return [
                    ...(pending === undefined
                        ? []
                        : [ command(`${id}:effect`, spell.name, 'Efetuar', () => { actions.effect(spell, pending) }) ]),
                    ...casting,
                    command(`${id}:see`, spell.name, 'Ver magia', () => { actions.see(spell) })
                ]
            }
        }
    })
}
