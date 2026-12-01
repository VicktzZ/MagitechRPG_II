import {
    applyTrackerAction,
    barColor,
    DEFAULT_BAR_COLOR,
    barMaxFor,
    describePenalties,
    newHarmfulStatuses,
    sumPenalties,
    visibleBars,
    needsSync,
    nextDecayAt,
    readTrackers,
    syncTrackers,
    type CampaignTrackers,
    type TrackerAction
} from '../trackers'
import { gmTrackerCommands, playerTrackerCommands } from '../../components/campaign/search/trackerCommands'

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
    return syncTrackers(trackers, 'camp', ['ana'], { ana: sheet() }, NOW).trackers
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
        expect(later.bars[0]!.clocks!['ana']!.since).toBe(new Date(NOW + 3 * MINUTE).toISOString())
        expect(nextDecayAt(later)).toBe(NOW + 4 * MINUTE)
        expect(run(later, { type: 'tick' }, NOW + 999 * MINUTE).bars[0]!.values).toEqual({ ana: 0 })
    })

    it('abaixo do número o status entra sozinho, tira da ficha e corta a outra barra; subindo, tudo volta', () => {
        const hungry = syncTrackers(run(setup(), { type: 'tick' }, NOW + 11 * MINUTE), 'camp', ['ana'], { ana: sheet() }, NOW + 11 * MINUTE)
        expect(hungry.trackers.active).toEqual({ ana: ['fome'] })
        const after = apply(sheet(), hungry.sheetFields['ana']!)
        expect(after.stats).toEqual({ lp: 20, maxLp: 20 })
        expect(after.expertises.Luta.value).toBe(3)
        expect(after.statusReductions.camp).toEqual({ maxLp: 10, expertises: { Luta: 2 } })
        const energyBar = hungry.trackers.bars[1]!
        expect(energyBar.values).toEqual({ ana: 60 })
        expect(barMaxFor(hungry.trackers, energyBar, 'ana')).toBe(60)
        // o mesmo estado de novo não grava nada: não tira duas vezes
        expect(syncTrackers(hungry.trackers, 'camp', ['ana'], { ana: after }, NOW + 11 * MINUTE).sheetFields).toEqual({})

        const eat: TrackerAction = { type: 'adjustValue', barId: 'comida', charsheetId: 'ana', delta: 80 }
        const synced = syncTrackers(run(hungry.trackers, eat, NOW + 11 * MINUTE), 'camp', ['ana'], { ana: after }, NOW + 11 * MINUTE)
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

describe('status que mexem na queda, porcentagem, barras ocultas e avisos', () => {
    const minute = { active: true, amount: 5, every: 1, unit: 'minute' }
    const oxygen = { id: 'o2', name: 'Oxigênio', max: 100, decay: minute }
    const stress = { id: 'estresse', name: 'Estresse', max: 100, decay: minute, rules: [{ below: 50, statusId: 'tenso' }] }
    const status = (id: string, factor: number, mode = 'speed') => ({ id, name: id, decay: { o2: { mode, factor } } })

    const build = (statuses: object[], bars: object[], players = ['ana']): CampaignTrackers => {
        let trackers = readTrackers(undefined)
        for (const each of statuses) trackers = run(trackers, { type: 'saveStatus', status: each })
        for (const each of bars) trackers = run(trackers, { type: 'saveBar', bar: each })
        return syncTrackers(trackers, 'camp', players, {}, NOW).trackers
    }
    const at = (trackers: CampaignTrackers, minutes: number, players = ['ana']): CampaignTrackers =>
        syncTrackers(run(trackers, { type: 'tick' }, NOW + minutes * MINUTE), 'camp', players, {}, NOW + minutes * MINUTE).trackers
    const value = (trackers: CampaignTrackers, barId: string, id = 'ana'): number =>
        trackers.bars.find(each => each.id === barId)!.values[id]!

    it('os multiplicadores se acumulam multiplicando, em velocidade ou em unidades', () => {
        for (const mode of ['speed', 'amount']) {
            let trackers = build([status('a', 2, mode), status('b', 3, mode)], [oxygen])
            trackers = syncTrackers(run(trackers, { type: 'setStatus', charsheetId: 'ana', statusId: 'a', on: true }), 'camp', ['ana'], {}, NOW).trackers
            expect([mode, value(at(trackers, 2), 'o2')]).toEqual([mode, 80])
            trackers = syncTrackers(run(trackers, { type: 'setStatus', charsheetId: 'ana', statusId: 'b', on: true }), 'camp', ['ana'], {}, NOW).trackers
            expect([mode, value(at(trackers, 2), 'o2')]).toEqual([mode, 40])
        }
    })

    it('o status que entra no meio do tempo atrasado só acelera dali em diante', () => {
        // o estresse cruza 50 no 11º minuto (45); até lá o oxigênio caiu 55, depois cai o dobro
        const trackers = build([status('tenso', 2)], [stress, oxygen])
        const once = at(trackers, 15)
        expect(value(once, 'estresse')).toBe(25)
        expect(value(once, 'o2')).toBe(100 - 11 * 5 - 4 * 10)
        // acertar de minuto em minuto dá o mesmo resultado que de uma vez só
        let steps = trackers
        for (let minutes = 1; minutes <= 15; minutes++) steps = at(steps, minutes)
        expect(value(steps, 'o2')).toBe(value(once, 'o2'))
    })

    it('ligar um status não cobra o ritmo novo do tempo já passado, e cada jogador tem o próprio ritmo', () => {
        const players = ['ana', 'bia']
        const trackers = build([status('a', 2)], [oxygen], players)
        const half = NOW + 2.5 * MINUTE
        const on = syncTrackers(run(trackers, { type: 'setStatus', charsheetId: 'ana', statusId: 'a', on: true }, half), 'camp', players, {}, half).trackers
        expect(value(on, 'o2')).toBe(90)
        const later = at(on, 10, players)
        expect(value(later, 'o2', 'bia')).toBe(50)
        expect(value(later, 'o2', 'ana')).toBe(15)
    })

    it('quem entra depois não paga o tempo anterior', () => {
        const trackers = at(build([], [oxygen]), 10)
        const joined = syncTrackers(trackers, 'camp', ['ana', 'novo'], {}, NOW + 10 * MINUTE).trackers
        expect(value(at(joined, 12, ['ana', 'novo']), 'o2', 'novo')).toBe(90)
    })

    it('porcentagem sai do máximo da ficha e da barra, somada ao número fixo, e volta igual', () => {
        const sick = {
            id: 'doente',
            name: 'Doente',
            penalties: { stats: { maxLp: 1 }, percent: { stats: { maxLp: 10 }, bars: { o2: 25 } } }
        }
        let trackers = build([sick], [oxygen])
        trackers = run(trackers, { type: 'setStatus', charsheetId: 'ana', statusId: 'doente', on: true })
        const original = { stats: { lp: 25, maxLp: 25 } }
        const on = syncTrackers(trackers, 'camp', ['ana'], { ana: original }, NOW)
        const reduced = apply(original, on.sheetFields['ana']!)
        // 1 fixo + 10% de 25 arredondado a favor da penalidade (3)
        expect(reduced.stats.maxLp).toBe(21)
        expect(syncTrackers(on.trackers, 'camp', ['ana'], { ana: reduced }, NOW).sheetFields).toEqual({})
        expect(barMaxFor(on.trackers, on.trackers.bars[0]!, 'ana')).toBe(75)
        const off = run(on.trackers, { type: 'setStatus', charsheetId: 'ana', statusId: 'doente', on: false })
        expect(apply(reduced, syncTrackers(off, 'camp', ['ana'], { ana: reduced }, NOW).sheetFields['ana']!).stats.maxLp).toBe(25)
    })

    it('barra oculta some só para o jogador escolhido, e editar a barra não a revela', () => {
        let trackers = build([], [oxygen], ['ana', 'bia'])
        trackers = run(trackers, { type: 'setHidden', barId: 'o2', charsheetIds: ['ana'], hidden: true })
        trackers = run(trackers, { type: 'saveBar', bar: { ...oxygen, max: 90 } })
        expect(visibleBars(trackers, 'ana')).toEqual([])
        expect(visibleBars(trackers, 'bia')).toHaveLength(1)
        const text = describePenalties(trackers, sumPenalties(trackers, []), [{ o2: { mode: 'speed', factor: 2 } }], ['o2'])
        expect(text).toEqual([])
    })

    it('avisa só o status novo que pesa contra o jogador', () => {
        const slow = status('calmo', 0.5)
        const trackers = build([status('tenso', 2), slow, { id: 'fome', name: 'Fome' }], [oxygen])
        const next = { ...trackers, active: { ana: ['tenso', 'calmo', 'fome'] } }
        expect(newHarmfulStatuses({ ana: ['fome'] }, next).map(each => each.status.id)).toEqual(['tenso'])
        expect(newHarmfulStatuses({}, next).map(each => each.status.id)).toEqual(['tenso', 'fome'])
    })

    it('recusa porcentagem acima de 100 e multiplicador fora da faixa', () => {
        const trackers = build([], [oxygen])
        for (const bad of [{ name: 'x', penalties: { percent: { stats: { maxLp: 101 } } } }, { name: 'x', decay: { o2: { mode: 'speed', factor: 0 } } }]) {
            expect(applyTrackerAction(trackers, { type: 'saveStatus', status: bad }, NOW, () => 'x')).toEqual(expect.any(String))
        }
    })
})

describe('barras e status no Ctrl+K', () => {
    it('o mestre abre, liga a queda com confirmação e muda barra e status de um jogador', () => {
        const sent: unknown[] = []
        const commands = gmTrackerCommands({
            trackers: setup(),
            sheets: [{ id: 'ana', name: 'Ana' }],
            open: () => sent.push('open'),
            send: action => sent.push(action)
        })
        const find = (id: string) => commands.find(each => each.id === id)!
        find('gm:trackers:open').run!()
        expect(find('gm:trackers:decay:comida').run).toBeUndefined()
        find('gm:trackers:value:ana').children!().find(each => each.title === 'Comida −5')!.run!()
        find('gm:trackers:status:ana').children!()[0]!.run!()
        find('gm:trackers:hidden:ana').children!()[0]!.run!()
        expect(sent).toEqual([
            'open',
            { type: 'adjustValue', barId: 'comida', charsheetId: 'ana', delta: -5 },
            { type: 'setStatus', charsheetId: 'ana', statusId: 'fome', on: true },
            { type: 'setHidden', barId: 'comida', charsheetIds: ['ana'], hidden: true }
        ])
    })

    it('o jogador só ganha o atalho até o quadro dele, sem nenhum dado da campanha', () => {
        expect(playerTrackerCommands().map(each => each.title)).toEqual(['Barras e status'])
    })
})

describe('ocultar tudo', () => {
    const players = ['ana', 'bia']
    const both = (): CampaignTrackers => syncTrackers(setup(), 'camp', players, {}, NOW).trackers
    const conceal = (trackers: CampaignTrackers, ids: string[], concealed: boolean): CampaignTrackers =>
        run(trackers, { type: 'setConcealed', charsheetIds: ids, concealed })

    it('some tudo para quem foi escolhido, inclusive o que for criado depois', () => {
        let trackers = conceal(both(), ['ana'], true)
        trackers = run(trackers, { type: 'saveBar', bar: { ...energy, id: 'nova', name: 'Nova' } })
        trackers = syncTrackers(trackers, 'camp', players, {}, NOW).trackers
        expect(visibleBars(trackers, 'ana')).toEqual([])
        expect(visibleBars(trackers, 'bia')).toHaveLength(3)
    })

    it('exibir devolve tudo, até o que estava oculto barra por barra', () => {
        let trackers = run(both(), { type: 'setHidden', barId: 'comida', charsheetIds: ['ana'], hidden: true })
        trackers = conceal(conceal(trackers, players, true), players, false)
        expect(trackers.concealed).toEqual([])
        expect(visibleBars(trackers, 'ana')).toHaveLength(2)
    })

    it('no Ctrl+K, um clique vale para todos; por jogador aparece o que faz sentido', () => {
        const sent: unknown[] = []
        const commandsFor = (trackers: CampaignTrackers) =>
            gmTrackerCommands({
                trackers,
                sheets: players.map(id => ({ id, name: id })),
                open: () => {},
                send: action => sent.push(action)
            })
        const before = commandsFor(both())
        before.find(each => each.id === 'gm:trackers:conceal-all')!.run!()
        before.find(each => each.id === 'gm:trackers:reveal-all')!.run!()
        expect(sent).toEqual([
            { type: 'setConcealed', charsheetIds: players, concealed: true },
            { type: 'setConcealed', charsheetIds: players, concealed: false }
        ])
        const ids = (trackers: CampaignTrackers) => commandsFor(trackers).map(each => each.id)
        expect(ids(both())).toContain('gm:trackers:conceal:ana')
        expect(ids(both())).not.toContain('gm:trackers:reveal:ana')
        const hidden = conceal(both(), ['ana'], true)
        expect(ids(hidden)).toContain('gm:trackers:reveal:ana')
        expect(ids(hidden)).not.toContain('gm:trackers:conceal:ana')
    })
})

describe('limite em porcentagem e cor livre', () => {
    const minute = { active: true, amount: 1, every: 1, unit: 'minute' }
    const build = (patch: object): CampaignTrackers => {
        let trackers = run(readTrackers(undefined), { type: 'saveStatus', status: { id: 'tenso', name: 'Tenso' } })
        trackers = run(trackers, { type: 'saveBar', bar: { id: 'e', name: 'Estresse', max: 10, decay: minute, ...patch } })
        return syncTrackers(trackers, 'camp', ['ana'], {}, NOW).trackers
    }
    const later = (trackers: CampaignTrackers, minutes: number): CampaignTrackers =>
        syncTrackers(run(trackers, { type: 'tick' }, NOW + minutes * MINUTE), 'camp', ['ana'], {}, NOW + minutes * MINUTE).trackers

    it('liga abaixo da porcentagem do máximo, também com limite quebrado (25% de 10)', () => {
        for (const [percent, last] of [[50, 5], [25, 7]] as const) {
            const trackers = build({ rules: [{ below: percent, percent: true, statusId: 'tenso' }] })
            expect([percent, later(trackers, last).active]).toEqual([percent, {}])
            expect([percent, later(trackers, last + 1).active]).toEqual([percent, { ana: ['tenso'] }])
        }
    })

    it('recusa porcentagem fora de 1 a 100', () => {
        for (const below of [0, 101]) {
            const bar = { name: 'x', max: 10, decay: minute, rules: [{ below, percent: true, statusId: 'tenso' }] }
            expect(applyTrackerAction(build({}), { type: 'saveBar', bar }, NOW, () => 'x')).toEqual(expect.any(String))
        }
    })

    it('guarda a cor escolhida; nome antigo vira a cor dele e lixo vira a padrão', () => {
        expect(build({ color: '#AB12cd' }).bars[0]!.color).toBe('#ab12cd')
        expect(barColor('success')).toMatch(/^#[0-9a-f]{6}$/i)
        expect(barColor('success')).not.toBe(DEFAULT_BAR_COLOR)
        for (const bad of ['red', 'url(x)', '#fff', undefined, 'constructor']) expect(barColor(bad)).toBe(DEFAULT_BAR_COLOR)
    })
})

describe('numa barra vale só o limite mais baixo atingido; entre barras os status se somam', () => {
    const still = { active: false, amount: 1, every: 1, unit: 'minute' }
    const hungry = [
        { below: 50, statusId: 'fome' },
        { below: 30, percent: true, statusId: 'faminto' }
    ]
    const build = (): CampaignTrackers => {
        let trackers = readTrackers(undefined)
        for (const [id, maxLp] of [['fome', 2], ['faminto', 5], ['hipoxemia', 1]] as const) {
            trackers = run(trackers, { type: 'saveStatus', status: { id, name: id, penalties: { stats: { maxLp } } } })
        }
        for (const bar of [
            { id: 'saciedade', name: 'Saciedade', max: 100, decay: still, rules: hungry },
            { id: 'o2', name: 'Oxigênio', max: 100, decay: still, rules: [{ below: 20, statusId: 'hipoxemia' }] }
        ]) {
            trackers = run(trackers, { type: 'saveBar', bar })
        }
        return syncTrackers(trackers, 'camp', ['ana'], {}, NOW).trackers
    }
    let ficha: any = { stats: { lp: 20, maxLp: 20 } }
    const move = (trackers: CampaignTrackers, barId: string, delta: number): CampaignTrackers => {
        const next = run(trackers, { type: 'adjustValue', barId, charsheetId: 'ana', delta })
        const synced = syncTrackers(next, 'camp', ['ana'], { ana: ficha }, NOW)
        ficha = apply(ficha, synced.sheetFields['ana'] ?? {})
        return synced.trackers
    }
    const active = (trackers: CampaignTrackers): string[] => [...(trackers.active['ana'] ?? [])].sort()

    it('Faminto substitui Fome e, subindo de novo, Fome volta; Hipoxemia, de outra barra, soma', () => {
        let trackers = move(build(), 'saciedade', -60)
        expect(active(trackers)).toEqual(['fome'])
        trackers = move(trackers, 'o2', -90)
        expect(active(trackers)).toEqual(['fome', 'hipoxemia'])
        expect(ficha.stats.maxLp).toBe(17)
        trackers = move(trackers, 'saciedade', -15)
        expect(active(trackers)).toEqual(['faminto', 'hipoxemia'])
        // a penalidade de Fome sai: valem só a de Faminto e a de Hipoxemia
        expect(ficha.stats.maxLp).toBe(14)
        expect(newHarmfulStatuses({ ana: ['fome', 'hipoxemia'] }, trackers).map(each => each.status.id)).toEqual(['faminto'])
        trackers = move(trackers, 'saciedade', 15)
        expect(active(trackers)).toEqual(['fome', 'hipoxemia'])
        expect(ficha.stats.maxLp).toBe(17)
    })

    it('o status que o mestre deu à mão fica, mesmo com um limite mais baixo atingido', () => {
        const manual = run(build(), { type: 'setStatus', charsheetId: 'ana', statusId: 'fome', on: true })
        expect(active(move(manual, 'saciedade', -75))).toEqual(['faminto', 'fome'])
    })
})

