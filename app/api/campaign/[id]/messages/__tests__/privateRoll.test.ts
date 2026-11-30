/** A rota do chat com rolagem privada: só o mestre pode, e a privada não passa pelo Pusher (canal dos membros) */
import { POST } from '../route'

const mockMember = jest.fn()
const mockAppend = jest.fn()
const mockPusher = jest.fn()

jest.mock('@enums', () => ({ PusherEvent: { NEW_MESSAGE: 'new-message' } }))
jest.mock('@models', () => jest.requireActual('../../../../../../models/Message'))
jest.mock('@utils/pusher', () => ({ triggerPusher: (...args: unknown[]) => mockPusher(...args) }))
jest.mock('@utils/firestore/campaignMessages', () => ({
    appendCampaignMessage: (...args: unknown[]) => mockAppend(...args),
    listCampaignMessages: jest.fn()
}))
jest.mock('@utils/api', () => ({
    requireUser: async () => ({ id: 'u1', name: 'Ana' }),
    requireCampaignMember: async () => mockMember(),
    readJsonBody: async (req: Request) => await req.json(),
    assertMaxLength: () => {},
    isValidId: () => true,
    handleRouteError: (error: unknown) => { throw error },
    TEXT_LIMITS: {}
}))

const campaign = { id: 'c1', campaignCode: 'ABCD', status: 'active' }

const send = async (isGM: boolean, body: Record<string, unknown>) => {
    mockMember.mockReturnValue({ campaign, isGM })
    const request = new Request('http://localhost', {
        method: 'POST',
        body: JSON.stringify({ id: 'm1', text: '1d20: [17] = 17', type: 'roll', timestamp: '2026-01-01T10:00:00.000Z', by: { id: 'u1', name: 'Ana', image: '' }, ...body })
    })
    return await POST(request, { params: { id: 'c1' } })
}

describe('POST /api/campaign/[id]/messages com rolagem privada', () => {
    beforeEach(() => { jest.clearAllMocks() })

    it('jogador que pede privado leva 403 e nada é gravado nem avisado', async () => {
        expect((await send(false, { isPrivate: true })).status).toBe(403)
        expect(mockAppend).not.toHaveBeenCalled()
        expect(mockPusher).not.toHaveBeenCalled()
    })

    it('do mestre: grava marcada como privada e não passa pelo Pusher', async () => {
        expect((await send(true, { isPrivate: true })).status).toBe(200)
        expect(mockAppend).toHaveBeenCalledWith('c1', expect.objectContaining({ isPrivate: true }))
        expect(mockPusher).not.toHaveBeenCalled()
    })

    it('"isPrivate" que não é booleano é recusado, nunca vira pública', async () => {
        expect((await send(true, { isPrivate: 'sim' })).status).toBe(400)
        expect(mockAppend).not.toHaveBeenCalled()
    })

    it('sem a marca continua como antes: pública e avisada', async () => {
        expect((await send(false, {})).status).toBe(200)
        expect(mockAppend.mock.calls[0][1]).not.toHaveProperty('isPrivate', true)
        expect(mockPusher).toHaveBeenCalledTimes(1)
    })
})
