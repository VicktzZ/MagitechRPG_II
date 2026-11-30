import { command, confirmStep } from './commands'
import type { SearchCommand } from './types'

/** A barra e o menu de ações do mestre: cada item chama o mesmo handler do botão. Só a árvore do mestre usa */
export interface GmBarEntry {
    id: string
    title: string
    run: () => void
    keywords?: string
    /** Muda o jogo na hora, sem diálogo: pede o segundo passo */
    confirm?: boolean
    hidden?: boolean
}

export function gmBarCommands(entries: readonly GmBarEntry[]): SearchCommand[] {
    return entries
        .filter(entry => !entry.hidden)
        .map(({ id, title, run, keywords, confirm }) =>
            (confirm ? confirmStep : command)(`gm:bar:${id}`, 'Mestre', title, run, { keywords })
        )
}
