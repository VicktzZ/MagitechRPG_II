/** @jest-environment node */
import { POST, GET } from '@app/api/mcp/route'

jest.mock('@app/api/campaign/[id]/fichas/route', () => ({ GET: jest.fn() }))
jest.mock('@app/api/campaign/[id]/custom/creatures/route', () => ({ GET: jest.fn(), POST: jest.fn(), PUT: jest.fn() }))
jest.mock('@app/api/campaign/[id]/custom/items/route', () => ({ POST: jest.fn() }))
jest.mock('@app/api/power/route', () => ({ GET: jest.fn() }))
jest.mock('@app/api/spell/route', () => ({ GET: jest.fn() }))
jest.mock('@utils/helpers/findCampaignByCodeOrId', () => ({ findCampaignByCodeOrId: jest.fn() }))

const KEY = 'k'.repeat(40)
const rpc = (headers: Record<string, string>, body: unknown) =>
    new Request('http://localhost/api/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
        body: JSON.stringify(body)
    })

describe('/api/mcp', () => {
    const env = process.env
    afterEach(() => { process.env = env })

    it('responde 404 sem MCP_API_KEY', async () => {
        process.env = { ...env, MCP_API_KEY: '' }
        expect((await POST(rpc({}, {}))).status).toBe(404)
    })
    it('responde 401 com chave errada ou ausente', async () => {
        process.env = { ...env, MCP_API_KEY: KEY }
        expect((await POST(rpc({}, {}))).status).toBe(401)
        expect((await POST(rpc({ authorization: 'Bearer errada' }, {}))).status).toBe(401)
    })
    it('GET não se aplica', () => {
        expect(GET().status).toBe(405)
    })
    it('lista só as ferramentas liberadas, sem magia, poder, ficha nem exclusão', async () => {
        process.env = { ...env, MCP_API_KEY: KEY }
        const res = await POST(rpc({ authorization: `Bearer ${KEY}` }, { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }))
        expect(res.status).toBe(200)
        const names = ((await res.json()) as { result: { tools: Array<{ name: string }> } }).result.tools.map(t => t.name).sort()
        expect(names).toEqual([ 'add_creature_dice', 'create_campaign_item', 'create_creature', 'list_campaigns', 'list_charsheets', 'list_creatures', 'search_powers', 'search_spells', 'update_creature' ])
    })
    it('campanha fora da lista é recusada e nada grava', async () => {
        process.env = { ...env, MCP_API_KEY: KEY, MCP_ALLOWED_CAMPAIGNS: 'liberada', INTERNAL_API_KEY: 'i'.repeat(40) }
        const { findCampaignByCodeOrId } = jest.requireMock('@utils/helpers/findCampaignByCodeOrId')
        findCampaignByCodeOrId.mockResolvedValue({ id: 'outra', campaignCode: 'ZZZZZZZZ' })
        const res = await POST(rpc({ authorization: `Bearer ${KEY}` }, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'create_campaign_item', arguments: { campaignId: 'outra', type: 'item', item: {} } } }))
        const result = ((await res.json()) as { result: { isError: boolean; content: Array<{ text: string }> } }).result
        expect(result.isError).toBe(true)
        expect(result.content[0]?.text).toMatch(/não liberada/)
        expect(jest.requireMock('@app/api/campaign/[id]/custom/items/route').POST).not.toHaveBeenCalled()
    })
    it('modo somente leitura bloqueia as que gravam', async () => {
        process.env = { ...env, MCP_API_KEY: KEY, MCP_READ_ONLY: 'true', INTERNAL_API_KEY: 'i'.repeat(40) }
        const res = await POST(rpc({ authorization: `Bearer ${KEY}` }, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'create_creature', arguments: { campaignId: 'x', name: 'Orc' } } }))
        const result = ((await res.json()) as { result: { isError: boolean; content: Array<{ text: string }> } }).result
        expect(result.isError).toBe(true)
        expect(result.content[0]?.text).toMatch(/somente leitura/)
    })
})
