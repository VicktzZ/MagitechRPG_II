import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { hasValidMcpKey, isMcpEnabled, readMcpConfig } from '@utils/mcp/config'
import { createMcpServer } from '@utils/mcp/server'

export const dynamic = 'force-dynamic'

const headers = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }

/**
 * Endpoint MCP remoto (Streamable HTTP, sem sessão). A autenticação é a chave do MCP (`Authorization: Bearer`), nunca a sessão do navegador.
 * Desligado (404) enquanto `MCP_API_KEY` não existe. Ver `utils/mcp/config.ts` para as variáveis e `utils/mcp/server.ts` para as ferramentas.
 */
export async function POST(req: Request): Promise<Response> {
    const config = readMcpConfig()
    if (!isMcpEnabled(config)) return new Response('Not Found', { status: 404, headers })
    if (!hasValidMcpKey(req.headers, config)) {
        console.warn(JSON.stringify({ mcp: true, event: 'unauthorized' }))
        return Response.json({ error: 'Chave do MCP inválida' }, { status: 401, headers: { ...headers, 'WWW-Authenticate': 'Bearer' } })
    }

    // Uma instância por pedido: sem estado entre chamadas (serverless)
    const server = createMcpServer(config)
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    await server.connect(transport)
    try {
        return await transport.handleRequest(req)
    } finally {
        void server.close()
    }
}

// Sem sessão nem stream de servidor: GET e DELETE não se aplicam
export function GET(): Response {
    return new Response('Method Not Allowed', { status: 405, headers: { ...headers, Allow: 'POST' } })
}
export const DELETE = GET
