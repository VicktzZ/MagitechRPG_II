/** A rota dos minijogos: quem pode abrir e fechar a mesa, quem senta, e que a resposta nunca leva a mão de ninguém */
import { POST } from '../route'

const mockMember = jest.fn()
const mockOpen = jest.fn()
const mockPlay = jest.fn()
const mockClose = jest.fn()

jest.mock('@utils/api', () => ({
    ...jest.requireActual('../../../../../../utils/api/errors'),
    requireUser: async () => ({ id: 'gm', name: 'Mestre' }),
    requireCampaignMember: async () => mockMember(),
    readJsonBody: async (req: Request) => await req.json()
}))
jest.mock('@utils/firestore/adminDocs', () => ({
    adminGetDoc: async (_: string, id: string) => (id === 'sheet-ana' ? { id, name: 'Aria' } : null)
}))
jest.mock('@utils/firestore/minigames', () => ({
    openTable: (...args: unknown[]) => mockOpen(...args),
    playTable: (...args: unknown[]) => mockPlay(...args),
    closeTable: (...args: unknown[]) => mockClose(...args)
}))

const campaign = {
    id: 'c1',
    status: 'active',
    players: [
        { userId: 'ana', charsheetId: 'sheet-ana' },
        { userId: 'bia', charsheetId: '' }
    ]
}

const send = async (body: unknown, { isGM = true, status = 'active' } = {}) => {
    mockMember.mockReturnValue({ campaign: { ...campaign, status }, isGM })
    const request = new Request('http://localhost', { method: 'POST', body: JSON.stringify(body) })
    const response = await POST(request, { params: { id: 'c1' } })
    return { status: response.status, body: await response.json() }
}

describe('POST /api/campaign/[id]/minigame', () => {
    beforeEach(() => {
        jest.clearAllMocks()
        // o banco de verdade tem teste no emulador; aqui a mesa é montada pela própria função que a rota passa
        mockOpen.mockImplementation(async (_: string, deal: () => { table: unknown }) => deal().table)
        mockPlay.mockResolvedValue({ id: 'm1', version: 2 })
    })

    it('o mestre abre a mesa com os nomes das fichas e o próprio apelido', async () => {
        const response = await send({ type: 'start', seats: ['ana', 'bia', 'gm'], gmName: 'Velho Tom' })
        expect(response.status).toBe(200)
        expect(response.body.table.seats.map((seat: { name: string }) => seat.name)).toEqual(['Aria', 'Jogador', 'Velho Tom'])
        expect(JSON.stringify(response.body)).not.toContain('hands')
    })

    it('abre uma mesa de dominó, sem peça de ninguém na resposta', async () => {
        const response = await send({ type: 'start', game: 'domino', seats: ['ana', 'bia'] })
        expect(response.status).toBe(200)
        expect(response.body.table).toMatchObject({ game: 'domino', board: [], boneyard: 14 })
        expect(JSON.stringify(response.body)).not.toMatch(/hands|\d-\d"/)
    })

    it('abre um vinte e um com um jogador só, sem baralho na resposta', async () => {
        const response = await send({ type: 'start', game: 'blackjack', seats: ['ana'] })
        expect(response.status).toBe(200)
        expect(response.body.table).toMatchObject({ game: 'blackjack' })
        expect(JSON.stringify(response.body)).not.toMatch(/deck|hole/)
    })

    it.each([{ type: 'start', seats: ['ana', 'bia'] }, { type: 'close' }])('jogador não faz %j', async body => {
        expect((await send(body, { isGM: false })).status).toBe(403)
        expect(mockOpen).not.toHaveBeenCalled()
        expect(mockClose).not.toHaveBeenCalled()
    })

    it('não senta quem é de fora da campanha', async () => {
        expect((await send({ type: 'start', seats: ['ana', 'zeca'] })).status).toBe(400)
        expect(mockOpen).not.toHaveBeenCalled()
    })

    it('jogada vai para a mesa e volta só a parte pública', async () => {
        const response = await send({ type: 'move', matchId: 'm1', version: 1, move: { type: 'challenge' } }, { isGM: false })
        expect(response).toEqual({ status: 200, body: { success: true, table: { id: 'm1', version: 2 } } })
    })

    it('campanha finalizada só deixa fechar a mesa', async () => {
        expect((await send({ type: 'start', seats: ['ana', 'bia'] }, { status: 'finished' })).status).toBe(403)
        expect((await send({ type: 'leave' }, { status: 'finished' })).status).toBe(403)
        expect((await send({ type: 'close' }, { status: 'finished' })).status).toBe(200)
        expect(mockClose).toHaveBeenCalledWith('c1')
        expect(mockPlay).not.toHaveBeenCalled()
    })

    it('pedido sem pé nem cabeça é 400', async () => {
        expect((await send({ type: 'win' })).status).toBe(400)
    })
})
