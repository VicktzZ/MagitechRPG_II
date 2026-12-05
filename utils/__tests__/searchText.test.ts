import { matchesSearch, normalizeSearchText, wordVariants } from '../searchText'

describe('normalizeSearchText', () => {
    it('tira acento, caixa e espaços das pontas', () => {
        expect(normalizeSearchText('  Atlétismo ')).toBe('atletismo')
        expect(normalizeSearchText('EXPLOSÃO')).toBe('explosao')
    })

    it('valores vazios viram texto vazio', () => {
        expect(normalizeSearchText(null)).toBe('')
        expect(normalizeSearchText(undefined)).toBe('')
        expect(normalizeSearchText(12)).toBe('12')
    })
})

describe('matchesSearch', () => {
    it('busca vazia acha tudo', () => {
        expect(matchesSearch('Furtividade', '')).toBe(true)
        expect(matchesSearch('Furtividade', '   ')).toBe(true)
    })

    it('ignora acento e caixa', () => {
        expect(matchesSearch('Atletismo', 'ATLÉT')).toBe(true)
        expect(matchesSearch('Percepção', 'percepcao')).toBe(true)
    })

    it('cada palavra precisa aparecer, em qualquer ordem', () => {
        expect(matchesSearch('Arco de Luz fogo', 'luz arco')).toBe(true)
        expect(matchesSearch('Arco de Luz', 'luz espada')).toBe(false)
    })
})

describe('plural na busca', () => {
    it('o plural acha o singular', () => {
        expect(matchesSearch('Adicionar item customizado', 'itens')).toBe(true)
        expect(matchesSearch('Adicionar item customizado', 'customizados')).toBe(true)
        expect(matchesSearch('Aria: enviar notificação', 'notificações')).toBe(true)
        expect(matchesSearch('Remover jogador', 'jogadores')).toBe(true)
        expect(matchesSearch('Espada curta', 'espadas')).toBe(true)
    })

    it('o singular continua achando o plural, e o que não tem nada a ver segue de fora', () => {
        expect(matchesSearch('Todos os itens', 'item')).toBe(true)
        expect(matchesSearch('Aria: enviar notificações', 'notificacao')).toBe(true)
        expect(matchesSearch('Adicionar item', 'criaturas')).toBe(false)
        expect(matchesSearch('Adicionar item', 'itens armas')).toBe(false)
    })

    it('palavra curta não vira singular', () => {
        expect(wordVariants('os')).toEqual([])
        expect(wordVariants('mas')).toEqual([])
        expect(wordVariants('mao')).toEqual([])
        expect(wordVariants('itens')).toContain('item')
        expect(wordVariants('jogadores')).toContain('jogador')
        expect(wordVariants('animais')).toContain('animal')
    })
})
