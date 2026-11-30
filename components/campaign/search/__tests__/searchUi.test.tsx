import { renderToStaticMarkup } from 'react-dom/server'
import SearchButton from '../SearchButton'
import { SearchProvider } from '../SearchProvider'

describe('botão de busca', () => {
    it('aparece dentro do provedor, com nome acessível', () => {
        expect(
            renderToStaticMarkup(
                <SearchProvider>
                    <SearchButton />
                </SearchProvider>
            )
        ).toContain('aria-label="Pesquisar na campanha (Ctrl+K)"')
    })

    it('sem provedor não desenha nada', () => {
        expect(renderToStaticMarkup(<SearchButton />)).toBe('')
    })
})
