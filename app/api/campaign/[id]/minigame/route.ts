import { randomInt, randomUUID } from 'crypto';
import { forbidden, handleRouteError, readJsonBody, requireCampaignMember, requireUser } from '@utils/api';
import { adminGetDoc } from '@utils/firestore/adminDocs';
import { closeTable, openTable, playTable } from '@utils/firestore/minigames';
import { assertSeatIds, newMatch, parseMinigameAction, runAction } from '@utils/minigames/actions';

const d6 = () => randomInt(1, 7);
const pick = (n: number) => randomInt(n);

/** O nome de quem senta: o do personagem na campanha */
async function seatName(charsheetId: string | undefined): Promise<string> {
    const sheet = charsheetId ? await adminGetDoc<{ name?: string }>('charsheets', charsheetId) : null;
    return sheet?.name || 'Jogador';
}

/**
 * POST /api/campaign/[id]/minigame — a mesa de minijogo da campanha (`utils/minigames/`).
 *
 * `start` e `close` são do mestre; `skip` também (conferido em `runAction`). `move` é de quem tem a vez e `leave` de quem sai.
 * A resposta traz só a mesa pública: cada um lê a própria mão direto do Firestore.
 */
export async function POST(req: Request, { params }: { params: { id: string } }): Promise<Response> {
    try {
        const user = await requireUser();
        const { campaign, isGM } = await requireCampaignMember(params.id, user);
        const action = parseMinigameAction(await readJsonBody(req));

        if ((action.type === 'start' || action.type === 'close') && !isGM) throw forbidden('Só o mestre abre e fecha a mesa');
        if (action.type === 'close') {
            await closeTable(campaign.id);
            return Response.json({ success: true, table: null });
        }
        if (campaign.status === 'finished') throw forbidden('Campanha finalizada');

        if (action.type === 'start') {
            assertSeatIds(action.seats, campaign, user.id);
            const seats = await Promise.all(action.seats.map(async id => ({
                id,
                name: id === user.id ? action.gmName : await seatName(campaign.players?.find(player => player.userId === id)?.charsheetId)
            })));
            const table = await openTable(campaign.id, () => newMatch(action.game, randomUUID(), seats, d6, pick));
            return Response.json({ success: true, table });
        }

        const table = await playTable(campaign.id, match => runAction(match, action, { userId: user.id, isGM }, d6));
        return Response.json({ success: true, table });
    } catch (error) {
        return handleRouteError(error, 'Erro no minijogo');
    }
}
