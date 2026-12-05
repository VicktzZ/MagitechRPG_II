import { handleRouteError, readJsonBody, requireCharsheetAccess, requireUser } from '@utils/api';
import { badRequest, notFound } from '@utils/api/errors';
import { adminUpdateDocInTransaction } from '@utils/firestore/adminDocs';
import { parseNextTest, readNextTest, takeNextTest } from '@utils/nextTest';
import { parseReductionRequest, planReductions, type TempReductions } from '@utils/tempReductions';

/**
 * POST /api/charsheet/[id]/reductions — body: { maxLp?: 10, maxMp?: 0, maxAp?: 2, expertises?: { Luta: 2 } }
 *
 * Buffs e debuffs de máximos e perícias (`utils/tempReductions.ts`). Cada número é o total que deve ficar tirado
 * (negativo soma; 0 desfaz). Lê e grava numa transação. Dono da ficha e mestre de uma campanha onde ela joga (ou administrador).
 *
 * Próximo teste (`utils/nextTest.ts`): `{ nextTest: { all?, expertises? } }` define o que espera o próximo teste; `{ consume: "Luta" }`
 * é a rolagem pegando o bônus (devolve `amount` e apaga o que usou).
 */
export async function POST(req: Request, { params }: { params: { id: string } }): Promise<Response> {
    try {
        const user = await requireUser();
        const { charsheet } = await requireCharsheetAccess(params.id, user, 'write');
        const body = await readJsonBody<Record<string, unknown> | null>(req);

        if (typeof body?.['consume'] === 'string') {
            const expertise = body['consume'];
            const amount = await adminUpdateDocInTransaction<number, Record<string, unknown>>('charsheets', charsheet.id, data => {
                if (!data) throw notFound('Ficha não encontrada');
                const taken = takeNextTest(data, expertise);
                const changed = JSON.stringify(taken.rest) !== JSON.stringify(readNextTest(data));
                return { fields: changed ? { nextTest: taken.rest } : {}, result: taken.amount };
            });
            return Response.json({ message: 'SUCCESS', amount });
        }

        if (body?.['nextTest'] !== undefined) {
            const nextTest = parseNextTest(body['nextTest']);
            if (!nextTest) throw badRequest('Ajuste inválido: use inteiros de -9999 a 9999');
            await adminUpdateDocInTransaction<null, Record<string, unknown>>('charsheets', charsheet.id, data => {
                if (!data) throw notFound('Ficha não encontrada');
                return { fields: { nextTest }, result: null };
            });
            return Response.json({ message: 'SUCCESS', nextTest });
        }

        const wanted = parseReductionRequest(body);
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
