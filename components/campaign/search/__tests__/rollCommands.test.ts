import { creatureDiceCommands, gmExpertiseCommand } from '../gmRollCommands'
import { rankCommands } from '../rankCommands'
import { diceCommands, expertiseCommands } from '../rollCommands'

const dice = (extra = {}) => ({
    id: 'd1',
    name: 'Mordida',
    dices: [ { quantity: 2, faces: 6 } ],
    modifiers: [],
    createdAt: '',
    ...extra
})

describe('perícias do jogador', () => {
    it('oferece rolar primeiro e ver na ficha depois, sem aparecer com a busca vazia', () => {
        const done: string[] = []
        const [ command ] = expertiseCommands([ { label: 'Atletismo', detail: '+2' } ], {
            roll: index => done.push(`rolar ${index}`),
            view: label => done.push(`ver ${label}`)
        })

        expect(command.run).toBeUndefined()
        const steps = command.children?.() ?? []
        expect(steps.map(each => each.title)).toEqual([ 'Rolar', 'Ver na ficha' ])
        steps.forEach(each => each.run?.())
        expect(done).toEqual([ 'rolar 0', 'ver Atletismo' ])
        expect(rankCommands([ command ], '')).toEqual([])
    })

    it('no segundo passo a busca vazia mostra tudo', () => {
        const [ command ] = expertiseCommands([ { label: 'Atletismo' } ], { roll: () => 0, view: () => 0 })
        expect(rankCommands(command.children?.() ?? [], '', { all: true })).toHaveLength(2)
    })
})

describe('dados do jogador', () => {
    const calls: string[] = []
    const actions = { roll: () => calls.push('rolar'), view: () => calls.push('ver') }

    it('sem efeito rola no primeiro Enter', () => {
        calls.length = 0
        diceCommands([ dice() ], actions)[0].run?.()
        expect(calls).toEqual([ 'rolar' ])
    })

    it('que altera a ficha pede o segundo passo, dizendo o efeito', () => {
        calls.length = 0
        const [ command ] = diceCommands(
            [ dice({ effects: [ { operation: 'decrease', type: 'constant', target: 'mp', value: 3 } ] }) ],
            actions
        )
        expect(command.run).toBeUndefined()
        expect(command.children?.()[0].title).toBe('Rolar: -3 MP')
        expect(calls).toEqual([])
    })

    it('com efeito variável só leva até o dado', () => {
        calls.length = 0
        diceCommands(
            [ dice({ effects: [ { operation: 'increase', type: 'variable', target: 'lp' } ] }) ],
            actions
        )[0].run?.()
        expect(calls).toEqual([ 'ver' ])
    })
})

describe('rolagens do mestre', () => {
    it('rola a perícia pelo jogador no segundo passo, só as que dá para rolar', () => {
        const rolled: string[] = []
        const command = gmExpertiseCommand({
            sheetId: 's1',
            name: 'Aria',
            expertises: [ 'Magia', 'Atletismo', 'Quebrada' ],
            describe: expertise => (expertise === 'Quebrada' ? null : '2d20+1'),
            roll: expertise => rolled.push(expertise)
        })
        const steps = command.children?.() ?? []
        expect(steps.map(each => each.title)).toEqual([ 'Atletismo', 'Magia' ])
        steps[0].run?.()
        expect(rolled).toEqual([ 'Atletismo' ])
    })

    it('lista os dados de cada criatura', () => {
        const rolled: string[] = []
        const commands = creatureDiceCommands(
            [
                { id: 'c1', name: 'Orc', dices: [ { ...dice(), description: '' } ] },
                { id: 'c2', name: 'Rato' }
            ],
            (creature, each) => rolled.push(`${creature.name} ${each.name}`)
        )
        expect(commands.map(each => [ each.title, each.detail ])).toEqual([ [ 'Orc: Mordida', '2d6' ] ])
        commands[0].run?.()
        expect(rolled).toEqual([ 'Orc Mordida' ])
    })
})
