import { ThemeProvider } from '@mui/material'
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readTrackers } from '@utils/trackers'
import theme from '../../../themes/theme'
import { BarForm, StatusForm } from '../trackers/TrackerForms'
import TrackerPanel from '../trackers/TrackerPanel'

const bar = {
    id: 'comida',
    name: 'Comida',
    max: 100,
    color: 'success' as const,
    decay: { active: true, amount: 5, every: 1, unit: 'minute' as const, since: null },
    rules: [{ below: 50, statusId: 'fome' }],
    values: { ana: 40 }
}
const status = {
    id: 'fome',
    name: 'Com fome',
    description: '',
    penalties: { stats: { maxLp: 10 }, expertises: { Luta: 2 }, bars: {} }
}
const trackers = { bars: [bar], statuses: [status], applied: {}, active: { ana: ['fome'] }, concealed: [] as string[] }

jest.mock('@contexts', () => ({ useCampaignContext: () => ({ campaign: { id: 'c1', trackers } }) }))
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: jest.fn() }) }))

const render = (element: ReactElement): string =>
    renderToStaticMarkup(<ThemeProvider theme={theme}>{element}</ThemeProvider>)
const nothing = (): void => {}

describe('telas das barras e status', () => {
    it('o jogador vê a barra e o status automático; o mestre ganha os controles', () => {
        const player = render(<TrackerPanel charsheetId="ana" />)
        expect(player).toContain('Comida: 40 de 100')
        expect(player).toContain('Com fome (automático)')
        expect(player).not.toContain('Tirar 1 de Comida')
        expect(render(<TrackerPanel charsheetId="ana" editable />)).toContain('Tirar 1 de Comida')
    })

    it('com tudo oculto o jogador não vê nada, nem o status; o mestre vê e pode exibir', () => {
        trackers.concealed.push('ana')
        expect(render(<TrackerPanel charsheetId="ana" />)).toBe('')
        expect(render(<TrackerPanel charsheetId="ana" viewer="gm" />)).toContain('ocultos deste jogador')
        expect(render(<TrackerPanel charsheetId="ana" editable />)).toContain('Exibir tudo')
        trackers.concealed.length = 0
    })

    it('os formulários abrem para criar e para editar', () => {
        expect(render(<BarForm bar={null} statuses={[]} onSave={nothing} onCancel={nothing} />)).toContain('Nova barra')
        expect(render(<BarForm bar={bar} statuses={[status]} onSave={nothing} onCancel={nothing} />)).toContain(
            'Editar Comida'
        )
        const form = render(
            <StatusForm
                status={status}
                trackers={readTrackers(trackers)}
                expertiseNames={['Luta', 'Magia']}
                onSave={nothing}
                onCancel={nothing}
            />
        )
        expect(form).toContain('Editar Com fome')
        expect(form).toContain('Reduzir perícia')
    })
})
