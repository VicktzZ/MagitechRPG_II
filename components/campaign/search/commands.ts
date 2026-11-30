import type { SearchCommand } from './types'

/** Atalho para declarar um comando simples */
export const command = (
    id: string,
    group: string,
    title: string,
    run: () => void,
    extra: Partial<SearchCommand> = {}
): SearchCommand => ({ id, group, title, run, ...extra })

/** O que muda o jogo ou gasta algo não dispara no primeiro Enter: passa por um segundo passo */
export function confirmStep(
    id: string,
    group: string,
    title: string,
    run: () => void,
    extra: Partial<SearchCommand> = {}
): SearchCommand {
    return {
        id,
        group,
        title,
        ...extra,
        children: () => [ command(`${id}:ok`, title, `Confirmar: ${title}`, run, { detail: extra.detail }) ]
    }
}

const NOTATION = /^#?\d{1,2}d\d{1,4}([+-]\d{1,4})?$/i

/** "2d6+3" digitado na busca vai ao chat, que já rola essa notação */
export function freeRollCommands(query: string, send: (notation: string) => void): SearchCommand[] {
    const notation = query.replace(/\s+/g, '')
    if (!NOTATION.test(notation)) return []
    return [ command('free-roll', 'Rolagem livre', `Rolar ${notation}`, () => { send(notation) }) ]
}
