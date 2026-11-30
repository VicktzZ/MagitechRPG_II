import { matchesSearch, normalizeSearchText } from '@utils/searchText'
import type { SearchCommand } from './types'

export const MAX_RESULTS = 50

/** 0: o título começa com a busca; 1: uma palavra do título começa com ela; 2: o resto */
function score(command: SearchCommand, query: string): number {
    const title = normalizeSearchText(command.title)
    if (title.startsWith(query)) return 0
    return title.split(/[^a-z0-9]+/).some(word => word.startsWith(query)) ? 1 : 2
}

/** Os resultados, melhores primeiro e com cada grupo junto (o grupo entra na posição do seu melhor item) */
export function rankCommands(
    commands: readonly SearchCommand[],
    query: string,
    /** `all`: com a busca vazia mostra tudo, não só os sugeridos (segundo passo) */
    /** `recent`: ids escolhidos há pouco; com a busca vazia vêm primeiro, no grupo "Recentes" */
    {
        limit = MAX_RESULTS,
        all = false,
        recent = []
    }: { limit?: number; all?: boolean; recent?: readonly string[] } = {}
): SearchCommand[] {
    const needle = normalizeSearchText(query)
    const recents = needle
        ? []
        : recent.flatMap(id => commands.filter(each => each.id === id).map(each => ({ ...each, group: 'Recentes' })))
    const found = needle
        ? commands
            .filter(each => matchesSearch(`${each.title} ${each.group} ${each.keywords ?? ''}`, needle))
            .sort((a, b) => score(a, needle) - score(b, needle))
        : [ ...recents, ...commands.filter(each => (all || each.suggested) && !recent.includes(each.id)) ]

    const groups = new Map<string, SearchCommand[]>()
    for (const each of found.slice(0, limit)) {
        const group = groups.get(each.group)
        if (group) group.push(each)
        else groups.set(each.group, [ each ])
    }
    return [ ...groups.values() ].flat()
}
