import { SHEET_WINDOW_KINDS, WINDOW_KIND_LABEL, type WindowKind } from '../gmDashboard/windows/windowKinds'
import type { SearchCommand } from './types'

interface Named {
    id: string
    name?: string
}

const NAV_GROUP = 'Ir para'

export function scrollToId(id: string): void {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(id)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
}

const section = (id: string, title: string, keywords?: string): SearchCommand => ({
    id: `nav:${id}`,
    group: NAV_GROUP,
    title,
    keywords,
    suggested: true,
    run: () => {
        scrollToId(id)
    }
})

const chat = (openChat: () => void): SearchCommand => ({
    id: 'nav:chat',
    group: NAV_GROUP,
    title: 'Chat',
    keywords: 'mensagens conversa',
    suggested: true,
    run: openChat
})

const SECTION_KEYWORDS: Record<string, string> = {
    acoes: 'combate atacar',
    inventario: 'armas armaduras itens mochila',
    habilidades: 'poderes classe',
    recursos: 'dinheiro municao',
    pericias: 'testes',
    dados: 'rolagem personalizados'
}

/** Jogador: só recebe as seções que a própria tela dele desenha (nada vem do contexto da campanha) */
export function playerNavCommands(
    sections: ReadonlyArray<{ id: string; label: string }>,
    openChat: () => void,
    hasNotes = true
): SearchCommand[] {
    return [
        section('personagem', 'Pontos vitais', 'vida mana armadura lp mp ap personagem atributos'),
        ...sections.map(each => section(each.id, each.label, SECTION_KEYWORDS[each.id])),
        ...(hasNotes ? [ section('notas', 'Notas da campanha') ] : []),
        chat(openChat)
    ]
}

interface GmNavInput {
    charsheets: readonly Named[]
    creatures: readonly Named[]
    /** Combatentes do combate ativo, jogadores e criaturas */
    combatants: readonly Named[]
    combatActive: boolean
    openWindow: (kind: WindowKind, targetId: string) => void
    openChat: () => void
}

/** Mestre: seções do dashboard e as janelas de fichas, criaturas e combatentes. Só a árvore do mestre usa */
export function gmNavCommands({
    charsheets,
    creatures,
    combatants,
    combatActive,
    openWindow,
    openChat
}: GmNavInput): SearchCommand[] {
    const openCommand = (
        kind: WindowKind,
        targetId: string,
        group: string,
        title: string,
        suggested = false
    ): SearchCommand => ({
        id: `gm:window:${kind}:${targetId}`,
        group,
        title,
        suggested,
        detail: 'Janela',
        run: () => {
            openWindow(kind, targetId)
        }
    })
    const nameOf = (each: Named): string => each.name || 'Sem nome'

    return [
        ...(combatActive ? [ section('combate', 'Painel de combate', 'turno iniciativa ataques') ] : []),
        section('jogadores', 'Jogadores', 'fichas grupo'),
        section('criaturas', 'Criaturas customizadas', 'monstros inimigos'),
        section('notas', 'Notas da campanha'),
        chat(openChat),
        ...charsheets.flatMap(sheet =>
            SHEET_WINDOW_KINDS.map(kind =>
                openCommand(
                    kind,
                    sheet.id,
                    'Fichas',
                    `${nameOf(sheet)}: ${WINDOW_KIND_LABEL[kind]}`,
                    kind === 'summary'
                )
            )
        ),
        ...(combatActive
            ? combatants.map(each => openCommand('combatant', each.id, 'Em combate', `${nameOf(each)}: em combate`))
            : []),
        ...creatures.map(each => openCommand('creature', each.id, 'Criaturas', `${nameOf(each)}: ficha da criatura`))
    ]
}
