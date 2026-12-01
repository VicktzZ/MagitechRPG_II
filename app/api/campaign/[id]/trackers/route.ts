import { handleRouteError, readJsonBody, requireCampaignGM, requireCampaignMember, requireUser } from '@utils/api'
import { badRequest } from '@utils/api/errors'
import { updateTrackers } from '@utils/firestore/trackers'
import type { TrackerAction } from '@utils/trackers'

const ACTIONS = ['saveBar', 'deleteBar', 'saveStatus', 'deleteStatus', 'adjustValue', 'setStatus', 'setHidden', 'setConcealed', 'tick']

/**
 * POST /api/campaign/[id]/trackers — barras e status da campanha (`utils/trackers.ts`).
 *
 * `tick` só acerta o tempo que passou (o servidor faz a conta; qualquer membro pode pedir). Todo o resto é do mestre.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
    try {
        const { id } = await params
        const user = await requireUser()
        const body = await readJsonBody<Record<string, unknown>>(request)
        if (!ACTIONS.includes(String(body['type']))) throw badRequest('Ação inválida')
        const action = body as unknown as TrackerAction

        const { campaign } =
            action.type === 'tick' ? await requireCampaignMember(id, user) : await requireCampaignGM(id, user)
        const trackers = await updateTrackers(campaign.id, action.type === 'tick' ? { type: 'tick' } : action)

        return Response.json({ success: true, trackers })
    } catch (error) {
        return handleRouteError(error, 'Erro nas barras e status')
    }
}
