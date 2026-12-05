import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { ZodRawShapeCompat } from '@modelcontextprotocol/sdk/server/zod-compat.js'
import { NextRequest } from 'next/server'
import { v4 as uuidv4 } from 'uuid'
import { z } from 'zod'
import { GET as getCharsheets } from '@app/api/campaign/[id]/fichas/route'
import { GET as getCreatures, POST as postCreature, PUT as putCreature } from '@app/api/campaign/[id]/custom/creatures/route'
import { POST as postItem } from '@app/api/campaign/[id]/custom/items/route'
import { GET as getPowers } from '@app/api/power/route'
import { GET as getSpells } from '@app/api/spell/route'
import { findCampaignByCodeOrId } from '@utils/helpers/findCampaignByCodeOrId'
import { MAX_CREATURE_DICES } from '@utils/combat/creatureDice'
import { isCampaignAllowed, type McpConfig } from './config'

/**
 * Servidor MCP remoto (`/api/mcp`). As ferramentas **reaproveitam os handlers das rotas** (mesma validação, mesmas regras de criatura e de item), chamando-os
 * com um pedido interno que leva a `INTERNAL_API_KEY`; a chave do MCP nunca vai às rotas. Por cima das rotas ficam as travas do MCP: só as campanhas da lista
 * (`MCP_ALLOWED_CAMPAIGNS`), nada que grave com `MCP_READ_ONLY=true`, e cada chamada vira uma linha de auditoria (sem o conteúdo, só ferramenta, campanha e resultado).
 * Fora do escopo de propósito: criar magias, poderes, fichas e campanhas, e apagar qualquer coisa.
 */

interface ToolResult { [key: string]: unknown; content: Array<{ type: 'text'; text: string }>; isError?: boolean }

const text = (value: unknown, isError = false): ToolResult => ({
    content: [ { type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) } ],
    ...(isError ? { isError: true } : {})
})

const MAX_CAMPAIGN_REF = 64

/** Pedido interno para o handler de uma rota: sem Origin nem cookie, só a chave interna */
function internalRequest(path: string, method: string, body?: unknown): NextRequest {
    return new NextRequest(new URL(path, 'http://internal.mcp'), {
        method,
        headers: { 'content-type': 'application/json', 'x-api-key': process.env.INTERNAL_API_KEY ?? '' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
    })
}

async function readResponse(res: Response): Promise<ToolResult> {
    const raw = await res.text()
    let body: unknown = raw
    try {
        body = raw ? JSON.parse(raw) : null
    } catch {
        /* texto puro */
    }
    return text(body, !res.ok)
}

const diceSchema = z.object({
    name: z.string().describe('Nome do dado (ex.: "Mordida"). Até 60 caracteres.'),
    description: z.string().optional().describe('O que o dado representa (ataque, cura...). Até 300 caracteres.'),
    dices: z
        .array(z.object({ quantity: z.number().int().min(1).max(99), faces: z.number().int().min(2).max(1000) }))
        .min(1)
        .max(6)
        .describe('Grupos de dados: [{ quantity: 2, faces: 6 }] = 2d6'),
    modifiers: z
        .array(
            z.object({
                bonus: z.number().int().min(-999).max(999).optional(),
                attribute: z.string().optional().describe('Soma o VALOR do atributo da criatura (ex.: "foc")'),
                expertise: z.string().optional().describe('Soma o valor da perícia da criatura')
            })
        )
        .max(6)
        .optional()
        .describe('Termos somados ao total; cada um é só um de bonus, attribute ou expertise')
})

const campaignRef = z.string().min(1).max(MAX_CAMPAIGN_REF).describe('ID ou código (8 caracteres) da campanha')

export function createMcpServer(config: McpConfig): McpServer {
    const server = new McpServer({ name: 'magitech-rpg', version: '2.0.0' })

    /** Registra uma ferramenta com as travas do MCP e a linha de auditoria */
    function tool<S extends z.ZodRawShape>(
        name: string,
        description: string,
        inputSchema: S,
        opts: { write: boolean },
        handler: (args: z.objectOutputType<S, z.ZodTypeAny>) => Promise<ToolResult>
    ): void {
        server.registerTool(name, { description, inputSchema: inputSchema as unknown as ZodRawShapeCompat }, async (raw: unknown) => {
            const args = raw as z.objectOutputType<S, z.ZodTypeAny>
            const started = Date.now()
            const campaign = typeof (raw as { campaignId?: unknown }).campaignId === 'string' ? (raw as { campaignId: string }).campaignId : undefined
            let result: ToolResult
            try {
                if (opts.write && config.readOnly) result = text('O MCP está em modo somente leitura (MCP_READ_ONLY).', true)
                else if (!process.env.INTERNAL_API_KEY) result = text('Servidor sem INTERNAL_API_KEY: o MCP não consegue chamar as rotas.', true)
                else result = await handler(args)
            } catch (error) {
                result = text(error instanceof Error ? error.message : 'Erro inesperado', true)
            }
            console.info(JSON.stringify({ mcp: true, tool: name, write: opts.write, campaign, ok: !result.isError, ms: Date.now() - started }))
            return result
        })
    }

    /** A campanha tem de existir e estar na lista; devolve o id real (as rotas aceitam id ou código) */
    async function allowedCampaign(ref: string) {
        const campaign = await findCampaignByCodeOrId(ref.trim())
        if (!campaign || !isCampaignAllowed(config, { id: campaign.id, campaignCode: campaign.campaignCode })) {
            // Mesma resposta para "não existe" e "não é permitida": não revela quais campanhas existem
            throw new Error('Campanha não encontrada ou não liberada para o MCP.')
        }
        return campaign
    }

    const creaturesPath = (id: string) => `/api/campaign/${encodeURIComponent(id)}/custom/creatures`
    const creatureCtx = (id: string) => ({ params: Promise.resolve({ id }) })

    tool('list_campaigns', 'Lista as campanhas liberadas para o MCP (id, código, título e modo).', {}, { write: false }, async () => {
        const found = await Promise.all(config.allowedCampaigns.map(async ref => await findCampaignByCodeOrId(ref).catch(() => null)))
        const campaigns = found
            .filter((c): c is NonNullable<typeof c> => !!c && isCampaignAllowed(config, { id: c.id, campaignCode: c.campaignCode }))
            .map(c => ({ id: c.id, code: c.campaignCode, title: c.title, mode: c.mode }))
        return text(campaigns)
    })

    tool('list_charsheets', 'Lista as fichas dos jogadores de uma campanha liberada (para calibrar criaturas e itens).', { campaignId: campaignRef }, { write: false }, async ({ campaignId }) => {
        const campaign = await allowedCampaign(campaignId)
        return await readResponse(await getCharsheets(internalRequest('/', 'GET'), { params: { id: campaign.id } }))
    })

    tool('list_creatures', 'Lista as criaturas customizadas de uma campanha liberada, com defesas e dados já juntados.', { campaignId: campaignRef }, { write: false }, async ({ campaignId }) => {
        const campaign = await allowedCampaign(campaignId)
        return await readResponse(await getCreatures(internalRequest(creaturesPath(campaign.id), 'GET'), creatureCtx(campaign.id)))
    })

    const catalogQuery = {
        search: z.string().max(100).optional().describe('Prefixo do nome'),
        filter: z.string().max(50).optional().describe('Elemento, ex.: FOGO'),
        limit: z.number().int().min(1).max(100).optional(),
        cursor: z.string().max(200).optional()
    }
    const toQuery = (params: Record<string, unknown>) => {
        const qs = new URLSearchParams()
        for (const [ key, value ] of Object.entries(params)) if (value !== undefined && value !== '') qs.set(key, String(value))
        return qs.toString() ? `?${qs.toString()}` : ''
    }
    tool('search_spells', 'Busca magias do catálogo (prefixo do nome e/ou elemento). Somente leitura.', catalogQuery, { write: false }, async params =>
        await readResponse(await getSpells(internalRequest(`/api/spell${toQuery(params)}`, 'GET')))
    )
    tool('search_powers', 'Busca habilidades/poderes do catálogo (prefixo do nome e/ou elemento). Somente leitura.', catalogQuery, { write: false }, async params =>
        await readResponse(await getPowers(internalRequest(`/api/power${toQuery(params)}`, 'GET')))
    )

    const damageModifierSchema = z.object({
        kind: z.enum([ 'resistance', 'vulnerability' ]),
        element: z.string().optional().describe('Elemento/tipo de dano ("Fogo", "Cortante") ou "Físico"; vazio = todo dano'),
        value: z.string().describe('"25%" (percentual) ou "3" (fixo)')
    })
    const creatureFields = {
        description: z.string().optional(),
        type: z.string().optional(),
        imageUrl: z.string().optional(),
        level: z.number().optional(),
        attributes: z.record(z.number()).optional(),
        stats: z.object({ lp: z.number().optional(), maxLp: z.number().optional(), mp: z.number().optional(), maxMp: z.number().optional(), ap: z.number().optional() }).optional(),
        expertises: z.record(z.any()).optional(),
        skills: z.array(z.any()).optional(),
        spells: z.array(z.any()).optional(),
        elementalMastery: z.string().optional().describe('Elemento da criatura. Segredo do mestre.'),
        weaknesses: z.array(z.string()).optional().describe('Fraquezas declaradas. Segredo do mestre.'),
        damageModifiers: z.array(damageModifierSchema).optional().describe('Resistências/vulnerabilidades. Segredo do mestre.'),
        dices: z.array(diceSchema).max(MAX_CREATURE_DICES).optional().describe('Dados customizados (ataques, curas, danos...). No update, SUBSTITUI a lista inteira; para só acrescentar use add_creature_dice.')
    }

    tool('create_creature', 'Cria uma criatura customizada numa campanha liberada (painel do mestre).', { campaignId: campaignRef, name: z.string().min(1), ...creatureFields }, { write: true }, async ({ campaignId, ...body }) => {
        const campaign = await allowedCampaign(campaignId)
        return await readResponse(await postCreature(internalRequest(creaturesPath(campaign.id), 'POST', body), creatureCtx(campaign.id)))
    })

    tool(
        'update_creature',
        'Atualiza campos de uma criatura customizada. Só os campos enviados mudam; o resto é mantido.',
        { campaignId: campaignRef, id: z.string().min(1).describe('id da criatura'), name: z.string().optional(), ...creatureFields },
        { write: true },
        async ({ campaignId, ...body }) => {
            const campaign = await allowedCampaign(campaignId)
            return await readResponse(await putCreature(internalRequest(creaturesPath(campaign.id), 'PUT', body), creatureCtx(campaign.id)))
        }
    )

    tool(
        'add_creature_dice',
        'Acrescenta dados customizados (ataque, cura, dano...) a uma criatura, mantendo os que ela já tem. Até 20 por criatura.',
        { campaignId: campaignRef, creatureId: z.string().min(1), dices: z.array(diceSchema).min(1).max(MAX_CREATURE_DICES) },
        { write: true },
        async ({ campaignId, creatureId, dices }) => {
            const campaign = await allowedCampaign(campaignId)
            const listed = await getCreatures(internalRequest(creaturesPath(campaign.id), 'GET'), creatureCtx(campaign.id))
            if (!listed.ok) return await readResponse(listed)
            const payload = (await listed.json()) as { creatures?: Array<{ id: string; dices?: unknown[] }> } | Array<{ id: string; dices?: unknown[] }>
            const creatures = Array.isArray(payload) ? payload : payload.creatures ?? []
            const creature = creatures.find(c => c.id === creatureId)
            if (!creature) return text('Criatura não encontrada.', true)
            const current = Array.isArray(creature.dices) ? creature.dices : []
            if (current.length + dices.length > MAX_CREATURE_DICES) {
                return text(`Limite de ${MAX_CREATURE_DICES} dados por criatura: ela tem ${current.length} e o pedido soma ${dices.length}.`, true)
            }
            const added = dices.map(dice => ({ ...dice, id: `mcp-${uuidv4()}` }))
            return await readResponse(await putCreature(internalRequest(creaturesPath(campaign.id), 'PUT', { id: creatureId, dices: [ ...current, ...added ] }), creatureCtx(campaign.id)))
        }
    )

    tool(
        'create_campaign_item',
        'Cria um item customizado no catálogo da campanha (arma, armadura ou item). `item` segue os modelos do jogo: nome, descrição, raridade ("Comum", "Incomum", "Raro", "Épico", "Lendário"), peso, quantidade; arma também tem kind, categ, range, hit, ammo, bonus e effect { value, critValue, critChance, effectType }; item comum tem kind e effects[].',
        { campaignId: campaignRef, type: z.enum([ 'weapon', 'armor', 'item' ]), item: z.record(z.any()) },
        { write: true },
        async ({ campaignId, type, item }) => {
            const campaign = await allowedCampaign(campaignId)
            return await readResponse(await postItem(internalRequest(`/api/campaign/${encodeURIComponent(campaign.id)}/custom/items`, 'POST', { type, item }), { params: { id: campaign.id } }))
        }
    )

    return server
}
