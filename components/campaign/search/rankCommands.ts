import { matchesSearch, normalizeSearchText } from '@utils/searchText'
import type { SearchCommand } from './types'

export const MAX_RESULTS = 50
export const RECENT_GROUP = 'Recentes'
/** O que a lista mostra com a busca vazia enquanto ninguém mexe na seleção (os "Recentes" vêm sempre) */
export const DEFAULT_CATEGORIES: readonly string[] = [ 'Ir para', 'Fichas' ]

/** Das categorias marcadas: os itens sugeridos de cada uma; a que não tem sugerido nenhum aparece inteira */
function browse(commands: readonly SearchCommand[], categories: readonly string[]): SearchCommand[] {
    const withSuggested = new Set(commands.filter(each => each.suggested).map(each => each.group))
    return commands.filter(
        each => categories.includes(each.group) && (each.suggested || !withSuggested.has(each.group))
    )
}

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
    /** `categories`: com a busca vazia, mostra estas categorias; digitando, a busca vale em todas */
    {
        limit = MAX_RESULTS,
        all = false,
        recent = [],
        categories
    }: { limit?: number; all?: boolean; recent?: readonly string[]; categories?: readonly string[] } = {}
): SearchCommand[] {
    const needle = normalizeSearchText(query)
    const recents = needle
        ? []
        : recent.flatMap(id => commands.filter(each => each.id === id).map(each => ({ ...each, group: RECENT_GROUP })))
    const listed = categories ? browse(commands, categories) : commands.filter(each => all || each.suggested)
    const found = needle
        ? commands
            .filter(each => matchesSearch(`${each.title} ${each.group} ${each.keywords ?? ''}`, needle))
            .sort((a, b) => score(a, needle) - score(b, needle))
        : [ ...recents, ...listed.filter(each => !recent.includes(each.id)) ]

    const groups = new Map<string, SearchCommand[]>()
    for (const each of found.slice(0, limit)) {
        const group = groups.get(each.group)
        if (group) group.push(each)
        else groups.set(each.group, [ each ])
    }
    return [ ...groups.values() ].flat()
}
