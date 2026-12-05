import { handleRouteError, readJsonBody, requireCharsheetAccess, requireUser } from '@utils/api';
import { badRequest, notFound } from '@utils/api/errors';
import { adminUpdateDocInTransaction } from '@utils/firestore/adminDocs';
import { parseReductionRequest, planReductions, type TempReductions } from '@utils/tempReductions';

/**
 * POST /api/charsheet/[id]/reductions — body: { maxLp?: 10, maxMp?: 0, maxAp?: 2, expertises?: { Luta: 2 } }
 *
 * Buffs e debuffs de máximos e perícias (`utils/tempReductions.ts`). Cada número é o total que deve ficar tirado
 * (negativo soma; 0 desfaz). Lê e grava numa transação. Dono da ficha e mestre de uma campanha onde ela joga (ou administrador).
 */
export async function POST(req: Request, { params }: { params: { id: string } }): Promise<Response> {
    try {
        const user = await requireUser();
        const { charsheet } = await requireCharsheetAccess(params.id, user, 'write');
        const wanted = parseReductionRequest(await readJsonBody(req));
        if (!wanted) throw badRequest('Ajuste inválido: use inteiros de -9999 a 9999');

        const reductions = await adminUpdateDocInTransaction<TempReductions, Record<string, unknown>>('charsheets', charsheet.id, data => {
            if (!data) throw notFound('Ficha não encontrada');
            const plan = planReductions(data, wanted);
            return { fields: plan.fields, result: plan.reductions };
        });

        return Response.json({ message: 'SUCCESS', reductions });
    } catch (error) {
        return handleRouteError(error, 'Erro ao aplicar o buff ou debuff');
    }
}
