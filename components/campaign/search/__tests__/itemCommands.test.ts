import { gmBarCommands } from '../gmBarCommands'
import { command } from '../commands'
import { rankCommands } from '../rankCommands'
import type { SearchCommand } from '../types'

// Os comandos de item como o mestre os tem: a barra do mestre e o menu do cartão do jogador
const bar = gmBarCommands([
    { id: 'add-item', title: 'Adicionar item customizado', run: () => undefined, keywords: 'criar novo arma armadura' },
    { id: 'add-creature', title: 'Adicionar criatura', run: () => undefined },
    { id: 'effects', title: 'Efeitos de combate', run: () => undefined }
])
const player = (who: string): SearchCommand[] => [
    command(`p:${who}:item`, 'Ações do jogador', `${who}: adicionar item`, () => undefined, { keywords: 'criar dar entregar arma armadura' }),
    command(`p:${who}:notify`, 'Ações do jogador', `${who}: enviar notificação`, () => undefined)
]
const all = [ ...bar, ...player('Aria Valen'), ...player('Borin') ]
const titles = (query: string): string[] => rankCommands(all, query).map(each => each.title)

describe('busca (Ctrl+K) dos comandos de item', () => {
    it('acha o item customizado pelo que o mestre digita: criar, plural e "customizados"', () => {
        expect(titles('criar itens customizados')).toContain('Adicionar item customizado')
        expect(titles('criar item customizado')).toContain('Adicionar item customizado')
        expect(titles('adicionar itens customizados')).toContain('Adicionar item customizado')
        expect(titles('novo item')).toContain('Adicionar item customizado')
    })

    it('acha "adicionar item" de cada jogador, também no plural e com "criar"', () => {
        expect(titles('adicionar itens')).toEqual(expect.arrayContaining([ 'Aria Valen: adicionar item', 'Borin: adicionar item' ]))
        expect(titles('aria itens')).toEqual([ 'Aria Valen: adicionar item' ])
        expect(titles('criar item borin')).toEqual([ 'Borin: adicionar item' ])
        expect(titles('dar item aria')).toEqual([ 'Aria Valen: adicionar item' ])
    })

    it('não acha o que não é item', () => {
        expect(titles('criar itens')).not.toContain('Adicionar criatura')
        expect(titles('itens')).not.toContain('Efeitos de combate')
    })
})
