/**
 * Barrinhas e status da campanha (regra do dono, 30/11/2026). O mestre cria barras para os jogadores (fome, sanidade...), que
 * podem **cair com o tempo real**, e status com penalidades em perícias, LP/MP/AP máximos e nas próprias barras. Um status
 * entra à mão ou **sozinho**, enquanto uma barra está abaixo de um número escolhido.
 *
 * O tempo não precisa de servidor ligado: a barra guarda desde quando conta (`decay.since`) e quem abrir a campanha acerta o
 * atraso de uma vez. As penalidades em ficha usam o mecanismo das reduções temporárias (`utils/tempReductions.ts`), com um
 * registro por campanha (`statusReductions.<campanha>`): barras, cura, combate e rolagens as respeitam sem saber delas, e
 * tirar o status devolve exatamente o que saiu.
 */

import { planReductions, readReductions, REDUCIBLE_STATS, type ReducibleStat, type TempReductions } from './tempReductions'

export const BAR_COLORS = ['amber', 'cyan', 'success', 'danger', 'warning'] as const
export type BarColor = (typeof BAR_COLORS)[number]

export const DECAY_UNITS = { second: 1000, minute: 60_000, hour: 3_600_000 } as const
export type DecayUnit = keyof typeof DECAY_UNITS
export const DECAY_UNIT_LABEL: Record<DecayUnit, string> = { second: 'segundo(s)', minute: 'minuto(s)', hour: 'hora(s)' }

/** Menor intervalo de queda: cada queda é uma gravação no banco */
export const MIN_DECAY_MS = 10_000
export const MAX_BARS = 12
export const MAX_STATUSES = 30
export const MAX_RULES = 10
const MAX_BAR_VALUE = 100_000
const MAX_PENALTY = 9999
const MAX_PENALTY_ENTRIES = 40

export interface BarDecay {
    active: boolean
    /** Quanto cai a cada intervalo */
    amount: number
    /** O intervalo: `every` unidades de `unit` */
    every: number
    unit: DecayUnit
    /** Desde quando o intervalo atual conta (ISO); `null` com a queda desligada */
    since: string | null
}

export interface BarRule {
    /** O status vale enquanto a barra está **abaixo** deste número */
    below: number
    statusId: string
}

export interface CampaignBar {
    id: string
    name: string
    max: number
    color: BarColor
    decay: BarDecay
    rules: BarRule[]
    /** Valor de cada jogador, por ID da ficha */
    values: Record<string, number>
}

export interface StatusPenalties {
    stats: Partial<Record<ReducibleStat, number>>
    expertises: Record<string, number>
    /** Quanto sai do máximo de cada barra da campanha, por ID dela */
    bars: Record<string, number>
}

export interface CampaignStatus {
    id: string
    name: string
    description: string
    penalties: StatusPenalties
}

export interface CampaignTrackers {
    bars: CampaignBar[]
    statuses: CampaignStatus[]
    /** Status postos à mão, por ID da ficha */
    applied: Record<string, string[]>
    /** O que vale agora (à mão e pelas regras), calculado no servidor */
    active: Record<string, string[]>
}

export type TrackerAction =
    | { type: 'saveBar'; bar: unknown }
    | { type: 'deleteBar'; barId: string }
    | { type: 'saveStatus'; status: unknown }
    | { type: 'deleteStatus'; statusId: string }
    | { type: 'adjustValue'; barId: string; charsheetId: string; delta: number }
    | { type: 'setStatus'; charsheetId: string; statusId: string; on: boolean }
    | { type: 'tick' }

const asRecord = (value: unknown): Record<string, unknown> =>
    value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
const asList = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : [])

export function readTrackers(stored: unknown): CampaignTrackers {
    const source = asRecord(stored)
    return {
        bars: asList<CampaignBar>(source['bars']),
        statuses: asList<CampaignStatus>(source['statuses']),
        applied: asRecord(source['applied']) as Record<string, string[]>,
        active: asRecord(source['active']) as Record<string, string[]>
    }
}

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const whole = (value: unknown, min: number, max: number): number | null =>
    typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : null
const validId = (value: unknown): string | null =>
    typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value) ? value : null

/** Um mapa { nome: penalidade } só com inteiros positivos; `null` se algo está fora do formato */
function penaltyMap(value: unknown, validKey: (key: string) => boolean): Record<string, number> | null {
    const entries = Object.entries(asRecord(value)).filter(([, amount]) => amount !== 0)
    if (entries.length > MAX_PENALTY_ENTRIES) return null
    if (entries.some(([key, amount]) => !validKey(key) || whole(amount, 1, MAX_PENALTY) === null)) return null
    return Object.fromEntries(entries) as Record<string, number>
}

/** O status pedido pelo mestre, conferido; texto com o motivo se não serve */
export function parseStatus(value: unknown, newId: () => string): CampaignStatus | string {
    const source = asRecord(value)
    const name = text(source['name'], 40)
    if (!name) return 'Dê um nome ao status'

    const penalties = asRecord(source['penalties'])
    const stats = penaltyMap(penalties['stats'], key => REDUCIBLE_STATS.some(stat => stat.key === key))
    const expertises = penaltyMap(penalties['expertises'], key => key.length > 0 && key.length <= 60)
    const bars = penaltyMap(penalties['bars'], key => validId(key) !== null)
    if (!stats || !expertises || !bars) return 'Penalidade inválida: use inteiros de 1 a 9999'

    return {
        id: validId(source['id']) ?? newId(),
        name,
        description: text(source['description'], 300),
        penalties: { stats, expertises, bars }
    }
}

/** A barra pedida pelo mestre, conferida (sem os valores dos jogadores nem o relógio, que são do servidor) */
export function parseBar(value: unknown, newId: () => string): Omit<CampaignBar, 'values'> | string {
    const source = asRecord(value)
    const name = text(source['name'], 40)
    if (!name) return 'Dê um nome à barra'
    const max = whole(source['max'], 1, MAX_BAR_VALUE)
    if (max === null) return `O máximo vai de 1 a ${MAX_BAR_VALUE}`

    const decay = asRecord(source['decay'])
    const amount = whole(decay['amount'], 1, MAX_BAR_VALUE)
    const every = whole(decay['every'], 1, 1000)
    const unit = String(decay['unit']) as DecayUnit
    if (amount === null || every === null || !Object.prototype.hasOwnProperty.call(DECAY_UNITS, unit))
        return 'Queda inválida: informe quanto cai e a cada quanto tempo'
    if (every * DECAY_UNITS[unit] < MIN_DECAY_MS) return `O intervalo mínimo é de ${MIN_DECAY_MS / 1000} segundos`

    const rules: BarRule[] = []
    for (const raw of asList<unknown>(source['rules'])) {
        const rule = asRecord(raw)
        const below = whole(rule['below'], 0, MAX_BAR_VALUE + 1)
        const statusId = validId(rule['statusId'])
        if (below === null || !statusId) return 'Regra inválida: escolha o número e o status'
        rules.push({ below, statusId })
    }
    if (rules.length > MAX_RULES) return `No máximo ${MAX_RULES} regras por barra`

    const color = BAR_COLORS.find(option => option === source['color']) ?? 'amber'
    return {
        id: validId(source['id']) ?? newId(),
        name,
        max,
        color,
        decay: { active: decay['active'] === true, amount, every, unit, since: null },
        rules
    }
}

export const decayInterval = (decay: BarDecay): number => decay.every * (DECAY_UNITS[decay.unit] ?? DECAY_UNITS.minute)

/** Aplica o tempo que passou: tira o que caiu e adianta o relógio só pelos intervalos completos (o resto continua contando) */
export function settleDecay(bar: CampaignBar, now: number): CampaignBar {
    const { decay } = bar
    if (!decay.active || !decay.since) return bar
    const since = Date.parse(decay.since)
    const steps = Math.floor((now - since) / decayInterval(decay))
    if (!Number.isFinite(steps) || steps <= 0) return bar

    return {
        ...bar,
        values: Object.fromEntries(
            Object.entries(bar.values).map(([id, value]) => [id, Math.max(0, value - steps * decay.amount)])
        ),
        decay: { ...decay, since: new Date(since + steps * decayInterval(decay)).toISOString() }
    }
}

/** Quando a próxima queda da campanha vence (ms); `null` sem barra caindo ou com todas zeradas */
export function nextDecayAt(trackers: CampaignTrackers): number | null {
    const due = trackers.bars
        .filter(bar => bar.decay.active && bar.decay.since && Object.values(bar.values).some(value => value > 0))
        .map(bar => Date.parse(bar.decay.since!) + decayInterval(bar.decay))
    return due.length > 0 ? Math.min(...due) : null
}

/** Entrou jogador sem valor nas barras, ou sobrou dado de quem saiu: o servidor precisa acertar */
export function needsSync(trackers: CampaignTrackers, playerSheetIds: readonly string[]): boolean {
    const players = new Set(playerSheetIds)
    const stored = [
        ...Object.keys(trackers.applied),
        ...Object.keys(trackers.active),
        ...trackers.bars.flatMap(bar => Object.keys(bar.values))
    ]
    return (
        stored.some(id => !players.has(id)) ||
        trackers.bars.some(bar => playerSheetIds.some(id => bar.values[id] === undefined))
    )
}

/** A mudança que o mestre pediu, sobre as barras já acertadas no tempo; texto com o motivo se não dá */
export function applyTrackerAction(
    current: CampaignTrackers,
    action: TrackerAction,
    now: number,
    newId: () => string
): CampaignTrackers | string {
    // O atraso é acertado com a regra antiga antes de qualquer mudança: trocar o ritmo não vale para o tempo que já passou
    const trackers: CampaignTrackers = { ...current, bars: current.bars.map(bar => settleDecay(bar, now)) }

    switch (action.type) {
    case 'tick':
        return trackers
    case 'saveBar': {
        const parsed = parseBar(action.bar, newId)
        if (typeof parsed === 'string') return parsed
        const previous = trackers.bars.find(bar => bar.id === parsed.id)
        if (!previous && trackers.bars.length >= MAX_BARS) return `No máximo ${MAX_BARS} barras`

        // O relógio recomeça quando a queda é ligada ou o ritmo muda; senão segue contando
        const keepClock =
            previous?.decay.active &&
            previous.decay.since &&
            decayInterval(previous.decay) === decayInterval(parsed.decay)
        const since = !parsed.decay.active ? null : keepClock ? previous!.decay.since : new Date(now).toISOString()
        const bar: CampaignBar = { ...parsed, decay: { ...parsed.decay, since }, values: previous?.values ?? {} }
        return {
            ...trackers,
            bars: previous ? trackers.bars.map(each => (each.id === bar.id ? bar : each)) : [...trackers.bars, bar]
        }
    }
    case 'deleteBar':
        return { ...trackers, bars: trackers.bars.filter(bar => bar.id !== action.barId) }
    case 'saveStatus': {
        const status = parseStatus(action.status, newId)
        if (typeof status === 'string') return status
        const exists = trackers.statuses.some(each => each.id === status.id)
        if (!exists && trackers.statuses.length >= MAX_STATUSES) return `No máximo ${MAX_STATUSES} status`
        return {
            ...trackers,
            statuses: exists
                ? trackers.statuses.map(each => (each.id === status.id ? status : each))
                : [...trackers.statuses, status]
        }
    }
    case 'deleteStatus':
        return {
            ...trackers,
            statuses: trackers.statuses.filter(status => status.id !== action.statusId),
            bars: trackers.bars.map(bar => ({
                ...bar,
                rules: bar.rules.filter(rule => rule.statusId !== action.statusId)
            })),
            applied: Object.fromEntries(
                Object.entries(trackers.applied).map(([id, list]) => [id, list.filter(each => each !== action.statusId)])
            )
        }
    case 'adjustValue': {
        const delta = whole(action.delta, -MAX_BAR_VALUE, MAX_BAR_VALUE)
        const target = trackers.bars.find(bar => bar.id === action.barId)
        if (!target) return 'Essa barra não existe mais'
        if (delta === null || !validId(action.charsheetId)) return 'Valor inválido'
        const have = target.values[action.charsheetId] ?? target.max
        const next = Math.min(target.max, Math.max(0, have + delta))
        return {
            ...trackers,
            bars: trackers.bars.map(bar =>
                bar.id === target.id ? { ...bar, values: { ...bar.values, [action.charsheetId]: next } } : bar
            )
        }
    }
    case 'setStatus': {
        if (!validId(action.charsheetId)) return 'Jogador inválido'
        if (action.on && !trackers.statuses.some(status => status.id === action.statusId))
            return 'Esse status não existe mais'
        const others = (trackers.applied[action.charsheetId] ?? []).filter(each => each !== action.statusId)
        return {
            ...trackers,
            applied: { ...trackers.applied, [action.charsheetId]: action.on ? [...others, action.statusId] : others }
        }
    }
    default:
        return 'Ação inválida'
    }
}

/** Os status que valem para a ficha: os postos à mão mais os das regras cuja barra está abaixo do número */
export function activeStatusIds(trackers: CampaignTrackers, charsheetId: string): string[] {
    const automatic = trackers.bars.flatMap(bar =>
        bar.rules
            .filter(rule => (bar.values[charsheetId] ?? bar.max) < rule.below)
            .map(rule => rule.statusId)
    )
    const known = new Set(trackers.statuses.map(status => status.id))
    return [...new Set([...(trackers.applied[charsheetId] ?? []), ...automatic])].filter(id => known.has(id))
}

/** A soma das penalidades dos status */
export function sumPenalties(trackers: CampaignTrackers, statusIds: readonly string[]): StatusPenalties {
    const total: StatusPenalties = { stats: {}, expertises: {}, bars: {} }
    for (const status of trackers.statuses.filter(each => statusIds.includes(each.id))) {
        for (const group of ['stats', 'expertises', 'bars'] as const) {
            const into = total[group] as Record<string, number>
            for (const [key, amount] of Object.entries(status.penalties?.[group] ?? {})) {
                into[key] = (into[key] ?? 0) + (amount as number)
            }
        }
    }
    return total
}

/** O máximo da barra para a ficha agora, já com o que os status dela tiram */
export function barMaxFor(trackers: CampaignTrackers, bar: CampaignBar, charsheetId: string): number {
    const penalty = sumPenalties(trackers, trackers.active[charsheetId] ?? []).bars[bar.id] ?? 0
    return Math.max(0, bar.max - penalty)
}

/** Os campos da ficha a gravar para ela ficar com exatamente estas penalidades desta campanha; vazio se nada muda */
export function planSheetStatus(sheet: unknown, campaignId: string, penalties: StatusPenalties): Record<string, unknown> {
    const ledger = asRecord(asRecord(sheet)['statusReductions'])[campaignId]
    const have = readReductions({ reductions: ledger })

    const wanted: TempReductions = {}
    for (const { key } of REDUCIBLE_STATS) {
        // o que já estava tirado e não está no pedido volta (0)
        if (have[key] || penalties.stats[key]) wanted[key] = penalties.stats[key] ?? 0
    }
    const names = new Set([...Object.keys(have.expertises ?? {}), ...Object.keys(penalties.expertises)])
    if (names.size > 0) {
        wanted.expertises = Object.fromEntries([...names].map(name => [name, penalties.expertises[name] ?? 0]))
    }

    const { fields } = planReductions({ ...asRecord(sheet), reductions: ledger }, wanted)
    if (!('reductions' in fields)) return fields
    const { reductions, ...rest } = fields
    return { ...rest, [`statusReductions.${campaignId}`]: reductions }
}

export interface TrackerSync {
    trackers: CampaignTrackers
    /** Por ID da ficha, só as que têm o que gravar */
    sheetFields: Record<string, Record<string, unknown>>
}

/**
 * Fecha o estado: dá valor cheio a quem não tinha, recalcula os status ativos, corta a barra no máximo que sobrou e diz o que
 * gravar em cada ficha. Quem saiu da campanha perde os dados e recebe de volta o que os status tinham tirado
 */
export function syncTrackers(
    current: CampaignTrackers,
    campaignId: string,
    playerSheetIds: readonly string[],
    sheets: Record<string, unknown>
): TrackerSync {
    const players = new Set(playerSheetIds)
    const keepPlayers = <T>(record: Record<string, T>): Record<string, T> =>
        Object.fromEntries(Object.entries(record).filter(([id]) => players.has(id)))

    let trackers: CampaignTrackers = {
        ...current,
        applied: keepPlayers(current.applied),
        active: {},
        bars: current.bars.map(bar => ({
            ...bar,
            values: Object.fromEntries(playerSheetIds.map(id => [id, Math.min(bar.max, bar.values[id] ?? bar.max)]))
        }))
    }

    // Cortar uma barra pode ativar outra regra: repete até parar de mudar (o corte só diminui, então termina)
    for (let round = 0; round <= current.statuses.length; round++) {
        trackers.active = Object.fromEntries(
            playerSheetIds
                .map(id => [id, activeStatusIds(trackers, id)] as const)
                .filter(([, ids]) => ids.length > 0)
        )
        const bars = trackers.bars.map(bar => ({
            ...bar,
            values: Object.fromEntries(
                Object.entries(bar.values).map(([id, value]) => [id, Math.min(value, barMaxFor(trackers, bar, id))])
            )
        }))
        const changed = JSON.stringify(bars) !== JSON.stringify(trackers.bars)
        trackers = { ...trackers, bars }
        if (!changed) break
    }

    const sheetFields: TrackerSync['sheetFields'] = {}
    for (const [id, sheet] of Object.entries(sheets)) {
        const penalties = sumPenalties(trackers, players.has(id) ? trackers.active[id] ?? [] : [])
        const fields = planSheetStatus(sheet, campaignId, penalties)
        if (Object.keys(fields).length > 0) sheetFields[id] = fields
    }

    return { trackers, sheetFields }
}

/** "LP máximo −10", "Luta −2", "Fome −20 no máximo": o que um status tira */
export function describePenalties(trackers: CampaignTrackers, penalties: StatusPenalties): string[] {
    return [
        ...REDUCIBLE_STATS.flatMap(({ key, label }) =>
            penalties.stats[key] ? [`${label} −${penalties.stats[key]}`] : []
        ),
        ...Object.entries(penalties.expertises).map(([name, amount]) => `${name} −${amount}`),
        ...Object.entries(penalties.bars).flatMap(([barId, amount]) => {
            const bar = trackers.bars.find(each => each.id === barId)
            return bar ? [`${bar.name} (máximo) −${amount}`] : []
        })
    ]
}
