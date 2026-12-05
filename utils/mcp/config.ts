import { createHash, timingSafeEqual } from 'crypto'

/**
 * Configuração e autenticação do endpoint MCP remoto (`/api/mcp`). Puro: só lê o `env` recebido.
 *
 * - `MCP_API_KEY` (≥ 32 caracteres) é a chave do MCP, **separada** da `INTERNAL_API_KEY`: revogar uma não derruba a outra.
 * - `MCP_API_KEY_PREVIOUS` aceita a chave antiga durante a rotação (troque a atual, deixe a antiga aqui, tire depois).
 * - `MCP_ALLOWED_CAMPAIGNS` (ids ou códigos separados por vírgula) é a lista de campanhas que a chave alcança. **Vazia = nenhuma**
 *   (falha fechada): a chave nunca age como mestre de campanha que não foi listada.
 * - `MCP_READ_ONLY=true` desliga todas as ferramentas que gravam, sem trocar a chave.
 * Sem `MCP_API_KEY` o endpoint responde 404 (como se não existisse).
 */

export const MIN_MCP_KEY_LENGTH = 32

export type McpEnv = Record<string, string | undefined>

export interface McpConfig {
    keys: string[]
    allowedCampaigns: string[]
    readOnly: boolean
}

const digest = (value: string): Uint8Array => new Uint8Array(createHash('sha256').update(value).digest())

export function readMcpConfig(env: McpEnv = process.env): McpConfig {
    const keys = [ env['MCP_API_KEY'], env['MCP_API_KEY_PREVIOUS'] ]
        .map(key => key?.trim() ?? '')
        .filter(key => key.length >= MIN_MCP_KEY_LENGTH)
    const allowedCampaigns = (env['MCP_ALLOWED_CAMPAIGNS'] ?? '')
        .split(',')
        .map(item => item.trim())
        .filter(Boolean)
    return { keys, allowedCampaigns, readOnly: env['MCP_READ_ONLY']?.trim().toLowerCase() === 'true' }
}

export const isMcpEnabled = (config: McpConfig): boolean => config.keys.length > 0

/** A chave vem em `Authorization: Bearer <chave>` (ou `x-api-key`). Compara os hashes em tempo constante, sem vazar o tamanho. */
export function extractMcpKey(headers: Pick<Headers, 'get'>): string | null {
    const bearer = /^Bearer\s+(.+)$/i.exec(headers.get('authorization') ?? '')
    return bearer?.[1]?.trim() || headers.get('x-api-key')?.trim() || null
}

export function hasValidMcpKey(headers: Pick<Headers, 'get'>, config: McpConfig): boolean {
    const provided = extractMcpKey(headers)
    if (!provided || config.keys.length === 0) return false
    const providedDigest = digest(provided)
    // Confere todas (sem parar na primeira) para o tempo não indicar qual chave bateu
    return config.keys.map(key => timingSafeEqual(providedDigest, digest(key))).some(Boolean)
}

/** A campanha (id ou código) está na lista? Compara sem caixa. Lista vazia nega tudo. */
export function isCampaignAllowed(config: McpConfig, campaign: { id: string; campaignCode?: string }): boolean {
    const allowed = new Set(config.allowedCampaigns.map(item => item.toLowerCase()))
    return allowed.has(campaign.id.toLowerCase()) || (!!campaign.campaignCode && allowed.has(campaign.campaignCode.toLowerCase()))
}
