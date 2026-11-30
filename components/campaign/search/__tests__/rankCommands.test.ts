import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { gmNavCommands, playerNavCommands } from '../navCommands'
import { DEFAULT_CATEGORIES, rankCommands } from '../rankCommands'
import type { SearchCommand } from '../types'

const command = (title: string, extra: Partial<SearchCommand> = {}): SearchCommand => ({
    id: title,
    group: 'Ir para',
    title,
    run: () => undefined,
    ...extra
})
const titles = (commands: SearchCommand[]): string[] => commands.map(each => each.title)

describe('rankCommands', () => {
    it('sem busca mostra só os sugeridos, na ordem de registro', () => {
        const all = [
            command('Magias', { suggested: true }),
            command('Aria: Magias'),
            command('Chat', { suggested: true })
        ]
        expect(titles(rankCommands(all, '  '))).toEqual([ 'Magias', 'Chat' ])
    })

    it('ignora acento e caixa e exige todas as palavras, em qualquer ordem', () => {
        const all = [
            command('Perícias'),
            command('Aria: Magias', { group: 'Jogadores' }),
            command('Borin: Magias', { group: 'Jogadores' })
        ]
        expect(titles(rankCommands(all, 'PERICIA'))).toEqual([ 'Perícias' ])
        expect(titles(rankCommands(all, 'magias aria'))).toEqual([ 'Aria: Magias' ])
    })

    it('ordena título que começa com a busca, depois início de palavra, depois o resto', () => {
        const all = [ command('Anotações', { keywords: 'mago' }), command('Aria: Magias'), command('Magias') ]
        expect(titles(rankCommands(all, 'mag'))).toEqual([ 'Magias', 'Aria: Magias', 'Anotações' ])
    })

    it('mantém os grupos juntos e corta no limite', () => {
        const all = [
            command('Magias', { group: 'A' }),
            command('Aria: Magias', { group: 'B' }),
            command('Ver Magias', { group: 'A' })
        ]
        expect(rankCommands(all, 'mag').map(each => each.group)).toEqual([ 'A', 'A', 'B' ])
        expect(rankCommands(all, 'mag', { limit: 2 })).toHaveLength(2)
    })
})

describe('comandos de navegação', () => {
    it('jogador: só personagem, as seções que a tela passou, notas e chat', () => {
        const commands = playerNavCommands([ { id: 'magias', label: 'Magias' } ], () => undefined)
        expect(titles(commands)).toEqual([ 'Pontos vitais', 'Magias', 'Notas da campanha', 'Chat' ])
    })

    it('mestre: abre as janelas de ficha, criatura e combatente', () => {
        const opened: string[] = []
        const commands = gmNavCommands({
            charsheets: [ { id: 's1', name: 'Aria' } ],
            creatures: [ { id: 'c1', name: 'Orc' } ],
            combatants: [ { id: 'c1-1', name: 'Orc (2)' } ],
            combatActive: true,
            openWindow: (kind, id) => {
                opened.push(`${kind}:${id}`)
            },
            openChat: () => undefined
        })
        for (const title of [ 'Aria: Magias', 'Orc: ficha da criatura', 'Orc (2): em combate' ])
            commands.find(each => each.title === title)?.run?.()
        expect(opened).toEqual([ 'spells:s1', 'creature:c1', 'combatant:c1-1' ])
        expect(titles(commands)).toContain('Painel de combate')
        expect(new Set(commands.map(each => each.id)).size).toBe(commands.length)
    })
})

describe('categorias da lista', () => {
    const list = [
        { id: 'a', group: 'Ir para', title: 'Chat', suggested: true },
        { id: 'b', group: 'Fichas', title: 'Aria: Resumo', suggested: true },
        { id: 'c', group: 'Fichas', title: 'Aria: Magias' },
        { id: 'd', group: 'Rolagens', title: 'Aria: rolar perícia' }
    ]
    const ids = (query: string, categories: readonly string[], recent: string[] = []): string[] =>
        rankCommands(list, query, { categories, recent }).map(each => each.id)

    it('com a busca vazia mostra as marcadas; categoria sem sugeridos aparece inteira', () => {
        expect(ids('', DEFAULT_CATEGORIES)).toEqual([ 'a', 'b' ])
        expect(ids('', [ 'Rolagens' ])).toEqual([ 'd' ])
        expect(ids('', [])).toEqual([])
    })

    it('os recentes vêm sempre, e digitar o nome da categoria acha mesmo desmarcada', () => {
        expect(ids('', [], [ 'd' ])).toEqual([ 'd' ])
        expect(ids('rolagens', DEFAULT_CATEGORIES)).toEqual([ 'd' ])
    })
})

// Segredo do mestre: o que registra comandos do mestre só pode ser montado pela árvore dele
describe('vazamento', () => {
    const files = (dir: string): string[] =>
        readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
            entry.isDirectory() ? files(join(dir, entry.name)) : [ join(dir, entry.name) ]
        )

    it('nada do painel do jogador usa as fontes do mestre', () => {
        const offenders = files(join(__dirname, '../../playerDashboard')).filter(file =>
            /GmSearchSource|gmNavCommands|gmRollCommands|gmBarCommands/.test(readFileSync(file, 'utf8'))
        )
        expect(offenders).toEqual([])
    })
})
