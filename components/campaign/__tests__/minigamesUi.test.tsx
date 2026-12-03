import { ThemeProvider } from '@mui/material'
import { applyMove, startMatch } from '@utils/minigames/liarsDice'
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import theme from '../../../themes/theme'
import LiarsDiceView from '../minigames/LiarsDiceView'
import SetupForm from '../minigames/SetupForm'

const render = (element: ReactElement): string =>
    renderToStaticMarkup(<ThemeProvider theme={theme}>{element}</ThemeProvider>)
const nothing = (): void => {}
const roll = () => 4
const match = startMatch(
    'm1',
    [
        { id: 'ana', name: 'Aria' },
        { id: 'bia', name: 'Borin' }
    ],
    roll
)
const bid = applyMove(match, 'ana', { type: 'bid', quantity: 3, face: 4 }, roll)

const view = (table: typeof match.table, userId: string, extra: { isGM?: boolean; dice?: number[] } = {}) =>
    render(
        <LiarsDiceView
            table={table}
            dice={extra.dice ?? match.hands[userId] ?? []}
            userId={userId}
            isGM={extra.isGM ?? false}
            busy={false}
            send={nothing}
            onNewMatch={nothing}
        />
    )

describe('mesa dos dados de blefe', () => {
    it('quem tem a vez vê os próprios dados e o formulário de lance', () => {
        const html = view(match.table, 'ana')
        expect(html).toContain('Dados de blefe: sua vez')
        expect(html).toContain('Seus dados')
        expect(html).toContain('Dar lance')
        expect(html).toContain('Sair da mesa')
        expect(html).not.toContain('Pular a vez')
    })

    it('fora da vez não há lance a dar, mas o lance aparece', () => {
        const html = view(bid.table, 'ana')
        expect(html).toContain('Lance de Aria')
        expect(html).not.toContain('Dar lance')
        expect(view(bid.table, 'bia')).toContain('Duvidar')
    })

    it('o mestre que não senta não vê dado de ninguém e tem os controles', () => {
        const html = view(match.table, 'gm', { isGM: true, dice: [] })
        expect(html).toContain('Você está assistindo')
        expect(html).not.toContain('Seus dados')
        expect(html).not.toContain('face 4')
        expect(html).toContain('Pular a vez')
        expect(html).toContain('Tirar Aria')
        expect(html).toContain('Encerrar mesa')
    })

    it('depois da dúvida as mãos são mostradas', () => {
        const after = applyMove(bid, 'bia', { type: 'challenge' }, roll)
        const html = view(after.table, 'gm', { isGM: true, dice: [] })
        expect(html).toContain('Borin duvidou de Aria')
        expect(html).toContain('face 4')
    })

    it('encerrada, diz o vencedor e o mestre abre outra', () => {
        const table = { ...match.table, status: 'finished' as const, winnerId: 'bia' }
        const html = view(table, 'gm', { isGM: true, dice: [] })
        expect(html).toContain('Borin venceu')
        expect(html).toContain('Nova partida')
        expect(html).not.toContain('Pular a vez')
    })

    it('o mestre escolhe quem senta', () => {
        const html = render(
            <SetupForm players={[{ userId: 'ana', name: 'Aria' }, { userId: 'bia', name: 'Borin' }]} gmId="gm" busy={false} onStart={nothing} />
        )
        expect(html).toContain('Aria')
        expect(html).toContain('Eu também jogo')
        expect(html).toContain('2 na mesa')
        expect(html).toContain('Começar')
    })
})
