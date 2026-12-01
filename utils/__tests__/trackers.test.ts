import {
    applyTrackerAction,
    barMaxFor,
    needsSync,
    nextDecayAt,
    readTrackers,
    syncTrackers,
    type CampaignTrackers,
    type TrackerAction
} from '../trackers'

const NOW = Date.parse('2026-11-30T12:00:00.000Z')
const MINUTE = 60_000

let counter = 0
const run = (trackers: CampaignTrackers, action: TrackerAction, now = NOW): CampaignTrackers => {
    const next = applyTrackerAction(trackers, action, now, () => `id${++counter}`)
    if (typeof next === 'string') throw new Error(next)
    return next
}

const status = {
    id: 'fome',
    name: 'Com fome',
    penalties: { stats: { maxLp: 10 }, expertises: { Luta: 2 }, bars: { energia: 40 } }
}
const bar = (patch: object = {}) => ({
    id: 'comida',
    name: 'Comida',
    max: 100,
    color: 'success',
    decay: { active: true, amount: 5, every: 1, unit: 'minute' },
    rules: [{ below: 50, statusId: 'fome' }],
    ...patch
})
const energy = {
    id: 'energia',
    name: 'Energia',
    max: 100,
    decay: { active: false, amount: 1, every: 1, unit: 'hour' }
}
const sheet = () => ({ stats: { lp: 30, maxLp: 30 }, expertises: { Luta: { value: 5 } } })

const setup = (): CampaignTrackers => {
    let trackers = readTrackers(undefined)
    for (const action of [
        { type: 'saveStatus', status } as TrackerAction,
        { type: 'saveBar', bar: bar() } as TrackerAction,
        { type: 'saveBar', bar: energy } as TrackerAction
    ]) {
        trackers = run(trackers, action)
    }
    return syncTrackers(trackers, 'camp', ['ana'], { ana: sheet() }).trackers
}

/** A ficha depois de gravar os campos (caminhos com ponto, como os que a regra devolve) */
const apply = (target: any, fields: Record<string, unknown>): any => {
    const next = JSON.parse(JSON.stringify(target))
    for (const [path, value] of Object.entries(fields)) {
        const keys = path.split('.')
        const last = keys.pop()!
        keys.reduce((node, key) => (node[key] ??= {}), next)[last] = value
    }
    return next
}

describe('barrinhas e status da campanha', () => {
    it('quem entra começa cheio; a barra cai pelo tempo real e guarda o resto do intervalo', () => {
        const start = setup()
        expect(start.bars[0]!.values).toEqual({ ana: 100 })
        const later = run(start, { type: 'tick' }, NOW + 3.5 * MINUTE)
        expect(later.bars[0]!.values).toEqual({ ana: 85 })
        expect(later.bars[0]!.decay.since).toBe(new Date(NOW + 3 * MINUTE).toISOString())
        expect(nextDecayAt(later)).toBe(NOW + 4 * MINUTE)
        expect(run(later, { type: 'tick' }, NOW + 999 * MINUTE).bars[0]!.values).toEqual({ ana: 0 })
    })

    it('abaixo do número o status entra sozinho, tira da ficha e corta a outra barra; subindo, tudo volta', () => {
        const hungry = syncTrackers(run(setup(), { type: 'tick' }, NOW + 11 * MINUTE), 'camp', ['ana'], { ana: sheet() })
        expect(hungry.trackers.active).toEqual({ ana: ['fome'] })
        const after = apply(sheet(), hungry.sheetFields['ana']!)
        expect(after.stats).toEqual({ lp: 20, maxLp: 20 })
        expect(after.expertises.Luta.value).toBe(3)
        expect(after.statusReductions.camp).toEqual({ maxLp: 10, expertises: { Luta: 2 } })
        const energyBar = hungry.trackers.bars[1]!
        expect(energyBar.values).toEqual({ ana: 60 })
        expect(barMaxFor(hungry.trackers, energyBar, 'ana')).toBe(60)
        // o mesmo estado de novo não grava nada: não tira duas vezes
        expect(syncTrackers(hungry.trackers, 'camp', ['ana'], { ana: after }).sheetFields).toEqual({})

        const eat: TrackerAction = { type: 'adjustValue', barId: 'comida', charsheetId: 'ana', delta: 80 }
        const synced = syncTrackers(run(hungry.trackers, eat, NOW + 11 * MINUTE), 'camp', ['ana'], { ana: after })
        expect(synced.trackers.active).toEqual({})
        const restored = apply(after, synced.sheetFields['ana']!)
        // o máximo e a perícia voltam; o LP atual cortado não é curado
        expect(restored.stats).toEqual({ lp: 20, maxLp: 30 })
        expect(restored.expertises.Luta.value).toBe(5)
    })

    it('desligar a queda para o relógio, e ligar de novo não cobra o tempo parado', () => {
        const stopped = bar({ decay: { active: false, amount: 5, every: 1, unit: 'minute' } })
        const off = run(setup(), { type: 'saveBar', bar: stopped }, NOW + 2 * MINUTE)
        expect(off.bars[0]!.values).toEqual({ ana: 90 })
        expect(nextDecayAt(off)).toBeNull()
        const on = run(off, { type: 'saveBar', bar: bar() }, NOW + 60 * MINUTE)
        expect(run(on, { type: 'tick' }, NOW + 61 * MINUTE).bars[0]!.values).toEqual({ ana: 85 })
    })

    it('status à mão apagado, ou jogador que saiu: a ficha recebe de volta', () => {
        const manual = run(setup(), { type: 'setStatus', charsheetId: 'ana', statusId: 'fome', on: true })
        const on = syncTrackers(manual, 'camp', ['ana'], { ana: sheet() })
        const reduced = apply(sheet(), on.sheetFields['ana']!)
        const cases: Array<[CampaignTrackers, string[]]> = [
            [run(on.trackers, { type: 'deleteStatus', statusId: 'fome' }), ['ana']],
            [on.trackers, []]
        ]
        for (const [trackers, players] of cases) {
            const synced = syncTrackers(trackers, 'camp', players, { ana: reduced })
            expect(apply(reduced, synced.sheetFields['ana']!).stats.maxLp).toBe(30)
        }
    })

    it('quem entrou ou saiu pede o acerto', () => {
        const trackers = setup()
        expect(needsSync(trackers, ['ana'])).toBe(false)
        expect(needsSync(trackers, ['ana', 'bia'])).toBe(true)
        expect(needsSync(trackers, [])).toBe(true)
    })

    it('recusa pedido fora do formato', () => {
        const refuse = (action: TrackerAction): unknown => applyTrackerAction(setup(), action, NOW, () => 'x')
        const fast = bar({ decay: { active: true, amount: 1, every: 1, unit: 'second' } })
        const negative = { name: 'x', penalties: { expertises: { Luta: -3 } } }
        for (const action of [
            { type: 'saveBar', bar: bar({ max: 0 }) },
            { type: 'saveBar', bar: fast },
            { type: 'saveStatus', status: negative },
            { type: 'setStatus', charsheetId: 'ana', statusId: 'nao-existe', on: true },
            { type: 'adjustValue', barId: 'comida', charsheetId: 'a.b', delta: 1 }
        ] as TrackerAction[]) {
            expect(refuse(action)).toEqual(expect.any(String))
        }
    })
})
