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

import { color as tokenColor } from '../themes/tokens'
import { planReductions, readReductions, REDUCIBLE_STATS, type ReducibleStat, type TempReductions } from './tempReductions'

/** Os nomes de cor das barras criadas antes do seletor livre, e a cor de cada um */
const NAMED_COLORS: Record<string, string> = {
    amber: tokenColor.amber,
    cyan: tokenColor.cyan,
    success: tokenColor.success,
    danger: tokenColor.danger,
    warning: tokenColor.warning
}
export const DEFAULT_BAR_COLOR: string = tokenColor.amber

/** A cor da barra em `#rrggbb` (o formato do seletor); nome antigo vira a cor dele e o que não é cor vira a padrão */
export function barColor(value: unknown): string {
    const text = String(value ?? '')
    if (/^#[0-9a-fA-F]{6}$/.test(text)) return text.toLowerCase()
    return Object.prototype.hasOwnProperty.call(NAMED_COLORS, text) ? NAMED_COLORS[text]! : DEFAULT_BAR_COLOR
}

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
    /** `below` é porcentagem (1 a 100) do máximo da barra */
    percent?: boolean
    statusId: string
}

/**
 * O valor abaixo do qual a regra liga. A porcentagem é do máximo **configurado** da barra, e não do que sobrou com os status:
 * senão um status que reduz o máximo mudaria o próprio limite
 */
export const ruleLimit = (bar: Pick<CampaignBar, 'max'>, rule: BarRule): number =>
    rule.percent ? (bar.max * rule.below) / 100 : rule.below

export interface CampaignBar {
    id: string
    name: string
    max: number
    /** `#rrggbb` (barras antigas guardam um nome: leia por `barColor`) */
    color: string
    decay: BarDecay
    rules: BarRule[]
    /** Valor de cada jogador, por ID da ficha */
    values: Record<string, number>
    /** Relógio da queda de cada jogador (o ritmo muda com os status dele); sem ele vale o começo da barra no ritmo normal */
    clocks?: Record<string, BarClock>
    /** Fichas cujo jogador não vê esta barra (o mestre vê sempre) */
    hiddenFrom?: string[]
}

export interface BarClock {
    since: string
    /** O intervalo em vigor, em ms */
    interval: number
}

export const DECAY_MODES = { speed: 'mais rápido', amount: 'mais unidades' } as const
export type DecayMode = keyof typeof DECAY_MODES

/** O que um status faz com a queda de uma barra: multiplica a velocidade ou as unidades */
export interface StatusDecay {
    mode: DecayMode
    factor: number
}

export const MIN_FACTOR = 0.1
export const MAX_FACTOR = 100

export interface StatusPenalties {
    stats: Partial<Record<ReducibleStat, number>>
    expertises: Record<string, number>
    /** Quanto sai do máximo de cada barra da campanha, por ID dela */
    bars: Record<string, number>
    /** O mesmo em porcentagem do máximo (1 a 100) */
    percent?: {
        stats: Partial<Record<ReducibleStat, number>>
        bars: Record<string, number>
    }
}

export interface CampaignStatus {
    id: string
    name: string
    description: string
    penalties: StatusPenalties
    /** Por ID de barra: como o status mexe na queda dela */
    decay?: Record<string, StatusDecay>
}

export interface CampaignTrackers {
    bars: CampaignBar[]
    statuses: CampaignStatus[]
    /** Status postos à mão, por ID da ficha */
    applied: Record<string, string[]>
    /** Fichas cujo jogador não vê **nada** das barras e status, nem o que for criado depois (o mestre vê sempre) */
    concealed?: string[]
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
    | { type: 'setHidden'; barId: string; charsheetIds: string[]; hidden: boolean }
    | { type: 'setConcealed'; charsheetIds: string[]; concealed: boolean }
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
        concealed: asList<string>(source['concealed']),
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

    const percent = asRecord(penalties['percent'])
    const percentStats = penaltyMap(percent['stats'], key => REDUCIBLE_STATS.some(stat => stat.key === key))
    const percentBars = penaltyMap(percent['bars'], key => validId(key) !== null)
    const overHundred = [percentStats, percentBars].some(map => Object.values(map ?? {}).some(value => value > 100))
    if (!percentStats || !percentBars || overHundred) return 'Porcentagem inválida: use inteiros de 1 a 100'

    const decay: Record<string, StatusDecay> = {}
    for (const [barId, raw] of Object.entries(asRecord(source['decay']))) {
        const entry = asRecord(raw)
        const factor = Number(entry['factor'])
        if (!validId(barId) || !(factor >= MIN_FACTOR && factor <= MAX_FACTOR))
            return `Multiplicador inválido: use de ${MIN_FACTOR} a ${MAX_FACTOR}`
        if (factor !== 1) decay[barId] = { mode: entry['mode'] === 'amount' ? 'amount' : 'speed', factor }
    }

    return {
        id: validId(source['id']) ?? newId(),
        name,
        description: text(source['description'], 300),
        penalties: { stats, expertises, bars, percent: { stats: percentStats, bars: percentBars } },
        decay
    }
}

/** A barra pedida pelo mestre, conferida (sem os valores dos jogadores nem o relógio, que são do servidor) */
export function parseBar(
    value: unknown,
    newId: () => string
): Omit<CampaignBar, 'values' | 'clocks' | 'hiddenFrom'> | string {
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
        const percent = rule['percent'] === true
        const below = percent ? whole(rule['below'], 1, 100) : whole(rule['below'], 0, MAX_BAR_VALUE + 1)
        const statusId = validId(rule['statusId'])
        if (below === null || !statusId) return 'Regra inválida: escolha o status e o número (em %, de 1 a 100)'
        rules.push(percent ? { below, percent, statusId } : { below, statusId })
    }
    if (rules.length > MAX_RULES) return `No máximo ${MAX_RULES} regras por barra`

    const color = barColor(source['color'])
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

/**
 * O ritmo de queda de uma barra para quem tem estes status. Os multiplicadores **se acumulam multiplicando** (2x e 3x dão 6x).
 * O resultado tira sempre unidades inteiras, num intervalo ajustado para a taxa ficar exata e nunca menor que o mínimo
 */
export function effectiveDecay(
    statuses: readonly CampaignStatus[],
    bar: CampaignBar,
    activeIds: readonly string[]
): { amount: number; interval: number } {
    let speed = 1
    let units = 1
    for (const status of statuses.filter(each => activeIds.includes(each.id))) {
        const effect = status.decay?.[bar.id]
        if (effect?.mode === 'speed') speed *= effect.factor
        else if (effect) units *= effect.factor
    }

    const wanted = bar.decay.amount * units
    let amount = Math.max(1, Math.floor(wanted))
    let interval = ((decayInterval(bar.decay) / speed) * amount) / wanted
    if (interval < MIN_DECAY_MS) {
        const times = Math.ceil(MIN_DECAY_MS / interval)
        amount *= times
        interval *= times
    }
    return { amount, interval: Math.round(interval) }
}

const isDecaying = (bar: CampaignBar): boolean => bar.decay.active && Boolean(bar.decay.since)

const clockOf = (bar: CampaignBar, charsheetId: string): BarClock =>
    bar.clocks?.[charsheetId] ?? { since: bar.decay.since!, interval: decayInterval(bar.decay) }

/**
 * Aplica o tempo que passou, jogador por jogador e **na ordem em que as coisas aconteceram**: quando uma barra cruza o número
 * de uma regra no meio do atraso, o status que entra muda o ritmo das outras só dali em diante. Quando o ritmo muda, a fração
 * do intervalo já contada é mantida
 */
export function settleTrackers(current: CampaignTrackers, now: number): CampaignTrackers {
    const bars = current.bars.map(bar => ({ ...bar, values: { ...bar.values }, clocks: { ...bar.clocks } }))
    const trackers: CampaignTrackers = { ...current, bars }
    const players = [...new Set(bars.filter(isDecaying).flatMap(bar => Object.keys(bar.values)))]

    for (const id of players) {
        let cursor = now
        // cada volta termina numa regra cruzada ou numa barra zerada; o limite só protege contra dado estragado
        for (let round = 0; round < 500; round++) {
            const active = activeStatusIds(trackers, id)
            const running = bars
                .filter(bar => isDecaying(bar) && bar.values[id] !== undefined)
                .map(bar => {
                    const pace = effectiveDecay(trackers.statuses, bar, active)
                    const clock = clockOf(bar, id)
                    let since = Date.parse(clock.since)
                    if (clock.interval !== pace.interval) {
                        since = cursor - ((cursor - since) / clock.interval) * pace.interval
                    }
                    return { bar, pace, since }
                })

            // quando acontece a próxima coisa que pode mudar os status
            let nextEvent = Infinity
            for (const { bar, pace, since } of running) {
                const value = bar.values[id]!
                if (value <= 0) continue
                const steps = [
                    Math.ceil(value / pace.amount),
                    ...bar.rules
                        .map(rule => ruleLimit(bar, rule))
                        .filter(limit => value >= limit && limit > 0)
                        .map(limit => Math.floor((value - limit) / pace.amount) + 1)
                ]
                nextEvent = Math.min(nextEvent, since + Math.min(...steps) * pace.interval)
            }

            const target = Math.min(nextEvent, now)
            for (const { bar, pace, since } of running) {
                const steps = Math.max(0, Math.floor((target - since) / pace.interval))
                bar.values[id] = Math.max(0, bar.values[id]! - steps * pace.amount)
                bar.clocks[id] = {
                    since: new Date(since + steps * pace.interval).toISOString(),
                    interval: pace.interval
                }
            }
            if (nextEvent > now) break
            cursor = target
        }
    }
    return trackers
}

/** Quando a próxima queda da campanha vence (ms); `null` sem barra caindo ou com todas zeradas */
export function nextDecayAt(trackers: CampaignTrackers): number | null {
    const due = trackers.bars.filter(isDecaying).flatMap(bar =>
        Object.entries(bar.values)
            .filter(([, value]) => value > 0)
            .map(([id]) => Date.parse(clockOf(bar, id).since) + clockOf(bar, id).interval)
    )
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
    const trackers = settleTrackers(current, now)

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
        const bar: CampaignBar = {
            ...parsed,
            decay: { ...parsed.decay, since },
            values: previous?.values ?? {},
            // relógio novo quando a queda recomeça: cada jogador volta a contar de agora
            clocks: keepClock ? previous?.clocks ?? {} : {},
            hiddenFrom: previous?.hiddenFrom ?? []
        }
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
    case 'setHidden': {
        const ids = asList<unknown>(action.charsheetIds).flatMap(id => validId(id) ?? [])
        if (!trackers.bars.some(bar => bar.id === action.barId)) return 'Essa barra não existe mais'
        if (ids.length === 0) return 'Escolha de quem ocultar ou mostrar'
        return {
            ...trackers,
            bars: trackers.bars.map(bar => {
                if (bar.id !== action.barId) return bar
                const others = (bar.hiddenFrom ?? []).filter(id => !ids.includes(id))
                return { ...bar, hiddenFrom: action.hidden ? [...others, ...ids] : others }
            })
        }
    }
    case 'setConcealed': {
        const ids = asList<unknown>(action.charsheetIds).flatMap(id => validId(id) ?? [])
        if (ids.length === 0) return 'Escolha de quem ocultar ou mostrar'
        const others = (trackers.concealed ?? []).filter(id => !ids.includes(id))
        if (action.concealed) return { ...trackers, concealed: [...others, ...ids] }
        // exibir é exibir tudo: some também o que estava oculto barra por barra
        return {
            ...trackers,
            concealed: others,
            bars: trackers.bars.map(bar => ({ ...bar, hiddenFrom: (bar.hiddenFrom ?? []).filter(id => !ids.includes(id)) }))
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

/**
 * Os status que uma barra liga sozinha neste valor: **só os do limite mais baixo atingido** (Faminto, abaixo de 30, toma o
 * lugar de Fome, abaixo de 50; subindo, Fome volta). Regras com o mesmo limite valem juntas
 */
function barStatusIds(bar: CampaignBar, value: number, known: ReadonlySet<string>): string[] {
    const reached = bar.rules.filter(rule => known.has(rule.statusId) && value < ruleLimit(bar, rule))
    const lowest = Math.min(...reached.map(rule => ruleLimit(bar, rule)))
    return reached.filter(rule => ruleLimit(bar, rule) === lowest).map(rule => rule.statusId)
}

/** Os status que valem para a ficha: os postos à mão mais os de cada barra (barras diferentes se somam) */
export function activeStatusIds(trackers: CampaignTrackers, charsheetId: string): string[] {
    const known = new Set(trackers.statuses.map(status => status.id))
    const automatic = trackers.bars.flatMap(bar => barStatusIds(bar, bar.values[charsheetId] ?? bar.max, known))
    return [...new Set([...(trackers.applied[charsheetId] ?? []), ...automatic])].filter(id => known.has(id))
}

/** A soma das penalidades dos status (os números somam, as porcentagens somam entre si) */
export function sumPenalties(trackers: CampaignTrackers, statusIds: readonly string[]): StatusPenalties {
    const total = { stats: {}, expertises: {}, bars: {}, percent: { stats: {}, bars: {} } }
    const add = (into: Record<string, number>, from: Record<string, number | undefined> | undefined): void => {
        for (const [key, amount] of Object.entries(from ?? {})) into[key] = (into[key] ?? 0) + (amount ?? 0)
    }
    for (const status of trackers.statuses.filter(each => statusIds.includes(each.id))) {
        add(total.stats, status.penalties?.stats)
        add(total.expertises, status.penalties?.expertises)
        add(total.bars, status.penalties?.bars)
        add(total.percent.stats, status.penalties?.percent?.stats)
        add(total.percent.bars, status.penalties?.percent?.bars)
    }
    return total
}

/**
 * Quanto sai de um máximo: o número fixo mais a porcentagem dele, sem passar do máximo. A porcentagem arredonda a favor da
 * penalidade (o que sobra é arredondado para baixo, como nos efeitos de combate)
 */
export const removedFromMax = (base: number, flat = 0, percent = 0): number =>
    Math.min(Math.max(0, base), flat + Math.ceil((Math.max(0, base) * Math.min(100, percent)) / 100))

/** O máximo da barra para a ficha agora, já com o que os status dela tiram */
export function barMaxFor(trackers: CampaignTrackers, bar: CampaignBar, charsheetId: string): number {
    const penalties = sumPenalties(trackers, trackers.active[charsheetId] ?? [])
    return bar.max - removedFromMax(bar.max, penalties.bars[bar.id], penalties.percent?.bars[bar.id])
}

/** As barras que o jogador desta ficha pode ver */
export const visibleBars = (trackers: CampaignTrackers, charsheetId: string): CampaignBar[] =>
    isConcealed(trackers, charsheetId) ? [] : trackers.bars.filter(bar => !bar.hiddenFrom?.includes(charsheetId))

export const isConcealed = (trackers: CampaignTrackers, charsheetId: string): boolean =>
    Boolean(trackers.concealed?.includes(charsheetId))

/** Status que pesa contra o jogador. Só não é o que apenas deixa alguma queda mais lenta */
export function isHarmfulStatus(status: CampaignStatus): boolean {
    const { stats, expertises, bars, percent } = status.penalties
    const maps = [stats, expertises, bars, percent?.stats ?? {}, percent?.bars ?? {}]
    const factors = Object.values(status.decay ?? {}).map(effect => effect.factor)
    return maps.some(map => Object.keys(map).length > 0) || factors.length === 0 || factors.some(factor => factor > 1)
}

/** Os status que pesam contra o jogador e entraram desde o retrato anterior, por ficha */
export function newHarmfulStatuses(
    previous: Record<string, string[]>,
    trackers: CampaignTrackers
): Array<{ charsheetId: string; status: CampaignStatus }> {
    return Object.entries(trackers.active).flatMap(([charsheetId, ids]) =>
        ids
            .filter(id => !previous[charsheetId]?.includes(id))
            .flatMap(id => trackers.statuses.filter(status => status.id === id && isHarmfulStatus(status)))
            .map(status => ({ charsheetId, status }))
    )
}

/** Os campos da ficha a gravar para ela ficar com exatamente estas penalidades desta campanha; vazio se nada muda */
export function planSheetStatus(sheet: unknown, campaignId: string, penalties: StatusPenalties): Record<string, unknown> {
    const ledger = asRecord(asRecord(sheet)['statusReductions'])[campaignId]
    const have = readReductions({ reductions: ledger })
    const stats = asRecord(asRecord(sheet)['stats'])

    const wanted: TempReductions = {}
    for (const { key } of REDUCIBLE_STATS) {
        const flat = penalties.stats[key] ?? 0
        const percent = penalties.percent?.stats[key] ?? 0
        // a porcentagem é sobre o máximo sem o que estes status já tinham tirado, então repetir não encolhe de novo
        const base = (Number(stats[key]) || 0) + (have[key] ?? 0)
        const target = percent > 0 ? removedFromMax(base, flat, percent) : flat
        // o que já estava tirado e não está no pedido volta (0)
        if (have[key] || target) wanted[key] = target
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
    sheets: Record<string, unknown>,
    now: number = Date.now()
): TrackerSync {
    const players = new Set(playerSheetIds)
    const keepPlayers = <T>(record: Record<string, T>): Record<string, T> =>
        Object.fromEntries(Object.entries(record).filter(([id]) => players.has(id)))

    let trackers: CampaignTrackers = {
        ...current,
        applied: keepPlayers(current.applied),
        concealed: (current.concealed ?? []).filter(id => players.has(id)),
        active: {},
        bars: current.bars.map(bar => ({
            ...bar,
            values: Object.fromEntries(playerSheetIds.map(id => [id, Math.min(bar.max, bar.values[id] ?? bar.max)])),
            // quem acabou de entrar conta o tempo a partir de agora, não desde que a barra começou a cair
            clocks: keepPlayers({
                ...Object.fromEntries(
                    playerSheetIds
                        .filter(id => bar.decay.active && bar.values[id] === undefined)
                        .map(id => [id, { since: new Date(now).toISOString(), interval: decayInterval(bar.decay) }])
                ),
                ...bar.clocks
            })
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

    // Os status de agora fixam o ritmo a partir deste instante: o próximo acerto não o aplica ao tempo que já passou
    trackers = { ...settleTrackers(trackers, now), active: trackers.active }

    const sheetFields: TrackerSync['sheetFields'] = {}
    for (const [id, sheet] of Object.entries(sheets)) {
        const penalties = sumPenalties(trackers, players.has(id) ? trackers.active[id] ?? [] : [])
        const fields = planSheetStatus(sheet, campaignId, penalties)
        if (Object.keys(fields).length > 0) sheetFields[id] = fields
    }

    return { trackers, sheetFields }
}

/** "LP máximo −10%", "Luta −2", "Oxigênio cai 2x mais rápido": o que um status faz. `hidden`: barras que não podem aparecer */
export function describePenalties(
    trackers: CampaignTrackers,
    penalties: StatusPenalties,
    decay: ReadonlyArray<Record<string, StatusDecay> | undefined> = [],
    hidden: readonly string[] = []
): string[] {
    const barName = (barId: string): string | null =>
        hidden.includes(barId) ? null : trackers.bars.find(bar => bar.id === barId)?.name ?? null
    return [
        ...REDUCIBLE_STATS.flatMap(({ key, label }) => [
            ...(penalties.stats[key] ? [`${label} −${penalties.stats[key]}`] : []),
            ...(penalties.percent?.stats[key] ? [`${label} −${penalties.percent.stats[key]}%`] : [])
        ]),
        ...Object.entries(penalties.expertises).map(([name, amount]) => `${name} −${amount}`),
        ...Object.entries(penalties.bars).flatMap(([barId, amount]) =>
            barName(barId) ? [`${barName(barId)} (máximo) −${amount}`] : []
        ),
        ...Object.entries(penalties.percent?.bars ?? {}).flatMap(([barId, amount]) =>
            barName(barId) ? [`${barName(barId)} (máximo) −${amount}%`] : []
        ),
        ...decay.flatMap(effects =>
            Object.entries(effects ?? {}).flatMap(([barId, effect]) =>
                barName(barId) ? [`${barName(barId)} cai ${effect.factor}x ${DECAY_MODES[effect.mode]}`] : []
            )
        )
    ]
}
