'use client'

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type MutableRefObject,
    type ReactElement,
    type ReactNode
} from 'react'
import { useChatContext } from '@contexts/chatContext'
import { freeRollCommands } from './commands'
import SearchDialog from './SearchDialog'
import type { SearchCommand } from './types'

type Builder = MutableRefObject<() => SearchCommand[]>

interface SearchApi {
    open: () => void
    register: (source: string, builder: Builder) => () => void
}

const SearchContext = createContext<SearchApi | null>(null)

export const useSearch = (): SearchApi | null => useContext(SearchContext)

/**
 * Declara os comandos de um componente montado. `build` só roda quando a busca abre, então registrar não custa render.
 * Sem provedor (fora da campanha) não faz nada.
 * Segredo do mestre: uma fonte da árvore do jogador só pode usar o que a tela dele já mostra.
 */
export function useSearchCommands(source: string, build: () => SearchCommand[]): void {
    const register = useSearch()?.register
    const builder = useRef(build)
    builder.current = build
    useEffect(() => register?.(source, builder), [ register, source ])
}

/** O mesmo que `useSearchCommands`, como elemento: vale depois de um retorno antecipado do componente */
export function SearchSource({ source, build }: { source: string; build: () => SearchCommand[] }): null {
    useSearchCommands(source, build)
    return null
}

const RECENT_KEY = 'campaign-search-recent'
const MAX_RECENT = 5

function readRecent(): string[] {
    try {
        const saved: unknown = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? '[]')
        return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []
    } catch {
        return []
    }
}

function rememberRecent(id: string): void {
    try {
        const next = [ id, ...readRecent().filter(each => each !== id) ].slice(0, MAX_RECENT)
        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    } catch {
        // sem armazenamento: só não há recentes
    }
}

export function SearchProvider({ children }: { children: ReactNode }): ReactElement {
    const { handleSendMessage, setIsChatOpen } = useChatContext()
    const [ recent, setRecent ] = useState<string[]>([])
    const sources = useRef(new Map<string, Builder>())
    // Os comandos são uma foto tirada na abertura; null = busca fechada
    const [ commands, setCommands ] = useState<SearchCommand[] | null>(null)
    const [ isOpen, setIsOpen ] = useState(false)
    // O escolhido roda depois de o diálogo sair, senão a devolução de foco desfaz a rolagem ou rouba o foco
    const [ chosen, setChosen ] = useState<SearchCommand | null>(null)

    const register = useCallback((source: string, builder: Builder) => {
        sources.current.set(source, builder)
        return () => {
            if (sources.current.get(source) === builder) sources.current.delete(source)
        }
    }, [])

    const open = useCallback(() => {
        setCommands([ ...sources.current.values() ].flatMap(builder => builder.current()))
        setRecent(readRecent())
        setChosen(null)
        setIsOpen(true)
    }, [])

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent): void => {
            if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k')
                return
            event.preventDefault()
            if (isOpen) setIsOpen(false)
            // Não abre por cima de outro modal (diálogo, menu, gaveta)
            else if (!document.querySelector('.MuiModal-root:not(.MuiModal-hidden)')) open()
        }
        // Captura: vale mesmo que um campo ou uma janela flutuante segure o evento
        window.addEventListener('keydown', onKeyDown, true)
        return () => {
            window.removeEventListener('keydown', onKeyDown, true)
        }
    }, [ isOpen, open ])

    const api = useMemo(() => ({ open, register }), [ open, register ])

    return (
        <SearchContext.Provider value={api}>
            {children}
            {commands && (
                <SearchDialog
                    open={isOpen}
                    commands={commands}
                    hasChosen={chosen !== null}
                    onClose={() => {
                        setIsOpen(false)
                    }}
                    recent={recent}
                    fromQuery={query =>
                        freeRollCommands(query, notation => {
                            setIsChatOpen(true)
                            void handleSendMessage(notation)
                        })
                    }
                    onChoose={command => {
                        rememberRecent(command.id)
                        setChosen(command)
                        setIsOpen(false)
                    }}
                    onExited={() => {
                        setCommands(null)
                        setChosen(null)
                        chosen?.run?.()
                    }}
                />
            )}
        </SearchContext.Provider>
    )
}
