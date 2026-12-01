import type { CampaignTrackers, TrackerAction } from '@utils/trackers'
import { command, confirmStep } from './commands'
import type { SearchCommand } from './types'

export const PLAYER_TRACKERS_ID = 'barras-e-status'
const KEYWORDS = 'barrinha barra status fome sanidade oxigenio'
/** Os passos oferecidos na busca; outro valor se muda na janela "Barras e status" */
const STEPS = [-10, -5, -1, 1, 5, 10]

/** O jogador só ganha o atalho até o quadro dele, que já vem sem o que o mestre ocultou. Nada daqui lê a campanha */
export const playerTrackerCommands = (): SearchCommand[] => [
    command(
        'player:trackers',
        'Ir para',
        'Barras e status',
        () => {
            document.getElementById(PLAYER_TRACKERS_ID)?.scrollIntoView({ block: 'start' })
        },
        { keywords: KEYWORDS }
    )
]

interface GmTrackerContext {
    trackers: CampaignTrackers
    sheets: ReadonlyArray<{ id: string; name: string }>
    open: () => void
    send: (action: TrackerAction) => void
}

/** Os comandos do mestre. Só a árvore do mestre usa */
export function gmTrackerCommands({ trackers, sheets, open, send }: GmTrackerContext): SearchCommand[] {
    const { bars, statuses } = trackers
    const group = 'Barras e status'

    const decay = bars.map(bar =>
        confirmStep(
            `gm:trackers:decay:${bar.id}`,
            group,
            `${bar.decay.active ? 'Parar' : 'Ligar'} a queda de ${bar.name}`,
            () => {
                send({ type: 'saveBar', bar: { ...bar, decay: { ...bar.decay, active: !bar.decay.active } } })
            },
            { keywords: KEYWORDS }
        )
    )

    // um clique, sem segundo passo: é só o que o jogador vê
    const conceal = (id: string, title: string, charsheetIds: string[], concealed: boolean): SearchCommand =>
        command(
            id,
            group,
            title,
            () => {
                send({ type: 'setConcealed', charsheetIds, concealed })
            },
            { keywords: `${KEYWORDS} ocultar esconder exibir mostrar visibilidade` }
        )
    const anything = bars.length > 0 || statuses.length > 0
    const everyone = sheets.map(sheet => sheet.id)
    const visibility =
        anything && sheets.length > 0
            ? [
                  conceal('gm:trackers:conceal-all', 'Ocultar barras e status de todos os jogadores', everyone, true),
                  conceal('gm:trackers:reveal-all', 'Exibir barras e status a todos os jogadores', everyone, false)
              ]
            : []

    const perPlayer = sheets.flatMap(sheet => {
        const commands: SearchCommand[] = []
        const concealed = Boolean(trackers.concealed?.includes(sheet.id))
        if (anything && !concealed) {
            commands.push(
                conceal(`gm:trackers:conceal:${sheet.id}`, `Ocultar barras e status de ${sheet.name}`, [sheet.id], true)
            )
        }
        if (anything && (concealed || bars.some(bar => bar.hiddenFrom?.includes(sheet.id)))) {
            commands.push(
                conceal(`gm:trackers:reveal:${sheet.id}`, `Exibir barras e status a ${sheet.name}`, [sheet.id], false)
            )
        }
        if (bars.length > 0) {
            commands.push({
                id: `gm:trackers:value:${sheet.id}`,
                group,
                title: `Mudar barras de ${sheet.name}`,
                keywords: `${KEYWORDS} ${bars.map(bar => bar.name).join(' ')}`,
                children: () =>
                    bars.flatMap(bar =>
                        STEPS.map(delta =>
                            command(
                                `gm:trackers:value:${sheet.id}:${bar.id}:${delta}`,
                                bar.name,
                                `${bar.name} ${delta > 0 ? '+' : '−'}${Math.abs(delta)}`,
                                () => {
                                    send({ type: 'adjustValue', barId: bar.id, charsheetId: sheet.id, delta })
                                },
                                { detail: `Agora ${bar.values[sheet.id] ?? bar.max} de ${bar.max}` }
                            )
                        )
                    )
            })
            commands.push({
                id: `gm:trackers:hidden:${sheet.id}`,
                group,
                title: `Ocultar ou mostrar barras de ${sheet.name}`,
                keywords: KEYWORDS,
                children: () =>
                    bars.map(bar => {
                        const hidden = Boolean(bar.hiddenFrom?.includes(sheet.id))
                        return command(
                            `gm:trackers:hidden:${sheet.id}:${bar.id}`,
                            sheet.name,
                            `${hidden ? 'Mostrar' : 'Ocultar'} ${bar.name}`,
                            () => {
                                send({ type: 'setHidden', barId: bar.id, charsheetIds: [sheet.id], hidden: !hidden })
                            },
                            concealed ? { disabled: true, detail: 'Tudo está oculto: use "Exibir barras e status"' } : {}
                        )
                    })
            })
        }
        if (statuses.length > 0) {
            commands.push({
                id: `gm:trackers:status:${sheet.id}`,
                group,
                title: `Status de ${sheet.name}`,
                keywords: `${KEYWORDS} ${statuses.map(status => status.name).join(' ')}`,
                children: () =>
                    statuses.map(status => {
                        const manual = Boolean(trackers.applied[sheet.id]?.includes(status.id))
                        const automatic = !manual && Boolean(trackers.active[sheet.id]?.includes(status.id))
                        return command(
                            `gm:trackers:status:${sheet.id}:${status.id}`,
                            sheet.name,
                            `${manual ? 'Tirar' : 'Dar'} ${status.name}`,
                            () => {
                                send({ type: 'setStatus', charsheetId: sheet.id, statusId: status.id, on: !manual })
                            },
                            automatic ? { disabled: true, detail: 'Ligado por uma barra baixa' } : {}
                        )
                    })
            })
        }
        return commands
    })

    return [
        command('gm:trackers:open', group, 'Abrir barras e status', open, { keywords: KEYWORDS }),
        ...visibility,
        ...decay,
        ...perPlayer
    ]
}
