import { hasValidMcpKey, isCampaignAllowed, isMcpEnabled, readMcpConfig } from '../config'

const KEY = 'k'.repeat(40)
const OLD = 'o'.repeat(40)
const headers = (init: Record<string, string>) => new Headers(init)

describe('readMcpConfig', () => {
    it('sem chave o MCP fica desligado', () => {
        expect(isMcpEnabled(readMcpConfig({}))).toBe(false)
    })
    it('descarta chave curta demais', () => {
        expect(readMcpConfig({ MCP_API_KEY: 'curta' }).keys).toEqual([])
    })
    it('lê chave atual, anterior, campanhas e só leitura', () => {
        const config = readMcpConfig({
            MCP_API_KEY: KEY,
            MCP_API_KEY_PREVIOUS: OLD,
            MCP_ALLOWED_CAMPAIGNS: ' abc , DEF12345 ,',
            MCP_READ_ONLY: 'TRUE'
        })
        expect(config).toEqual({ keys: [ KEY, OLD ], allowedCampaigns: [ 'abc', 'DEF12345' ], readOnly: true })
    })
})

describe('hasValidMcpKey', () => {
    const config = readMcpConfig({ MCP_API_KEY: KEY, MCP_API_KEY_PREVIOUS: OLD })
    it('aceita Bearer e x-api-key, da atual e da anterior', () => {
        expect(hasValidMcpKey(headers({ authorization: `Bearer ${KEY}` }), config)).toBe(true)
        expect(hasValidMcpKey(headers({ 'x-api-key': OLD }), config)).toBe(true)
    })
    it('recusa chave errada, vazia, ausente ou de outro tamanho', () => {
        expect(hasValidMcpKey(headers({ authorization: `Bearer ${'x'.repeat(40)}` }), config)).toBe(false)
        expect(hasValidMcpKey(headers({ authorization: 'Bearer ' }), config)).toBe(false)
        expect(hasValidMcpKey(headers({}), config)).toBe(false)
        expect(hasValidMcpKey(headers({ authorization: `Bearer ${KEY}x` }), config)).toBe(false)
    })
    it('sem chave configurada nada passa', () => {
        expect(hasValidMcpKey(headers({ authorization: `Bearer ${KEY}` }), readMcpConfig({}))).toBe(false)
    })
})

describe('isCampaignAllowed', () => {
    const campaign = { id: 'AbC123', campaignCode: 'ZZ99XX11' }
    it('lista vazia nega tudo', () => {
        expect(isCampaignAllowed(readMcpConfig({ MCP_API_KEY: KEY }), campaign)).toBe(false)
    })
    it('aceita por id ou por código, sem caixa', () => {
        expect(isCampaignAllowed(readMcpConfig({ MCP_ALLOWED_CAMPAIGNS: 'abc123' }), campaign)).toBe(true)
        expect(isCampaignAllowed(readMcpConfig({ MCP_ALLOWED_CAMPAIGNS: 'zz99xx11' }), campaign)).toBe(true)
        expect(isCampaignAllowed(readMcpConfig({ MCP_ALLOWED_CAMPAIGNS: 'outra' }), campaign)).toBe(false)
    })
})
