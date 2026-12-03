import admin from 'firebase-admin';
import { initFirebaseAdmin } from '@utils/initializeFireOrm';
import { conflict, notFound } from '@utils/api/errors';
import type { MinigameMatch, MinigameTable } from '@utils/minigames/actions';

/**
 * A mesa de minijogo da campanha (uma por vez): `campaigns/{campaignId}/minigames/current` é a mesa pública,
 * `.../current/hands/{userId}` é a mão de cada um, que as regras do Firestore só deixam o próprio usuário ler, e
 * `.../current/secret/state` é o que ninguém lê (o monte do dominó, o baralho do vinte e um). Só o servidor escreve (Admin SDK),
 * e cada mudança é uma transação: lê a mesa, as mãos e o segredo, aplica a regra do jogo e grava tudo junto.
 *
 * Numa partida (`MinigameMatch`), tudo o que não é `table` nem `hands` é segredo.
 */

function minigamesOf(campaignId: string) {
    initFirebaseAdmin();
    return admin.firestore().collection('campaigns').doc(campaignId).collection('minigames');
}

const tableRef = (campaignId: string) => minigamesOf(campaignId).doc('current');
const handRef = (campaignId: string, userId: string) => tableRef(campaignId).collection('hands').doc(userId);
const secretRef = (campaignId: string) => tableRef(campaignId).collection('secret').doc('state');

/** O campo da mão no documento de cada jogador */
const handField = (table: MinigameTable): 'tiles' | 'dice' => (table.game === 'domino' ? 'tiles' : 'dice');

const seatIds = (table: MinigameTable | undefined): string[] => table?.seats.map(seat => seat.id) ?? [];

/** Quem ainda tem mão: no dominó, quem não saiu; nos dados, quem ainda tem dado; nos outros jogos, ninguém */
function handIds(table: MinigameTable): string[] {
    if (table.game === 'domino') return table.seats.filter(seat => !seat.out).map(seat => seat.id);
    if (table.game === 'liarsDice') return table.seats.filter(seat => seat.dice > 0).map(seat => seat.id);
    return [];
}

function writeMatch(transaction: admin.firestore.Transaction, campaignId: string, match: MinigameMatch, previousSeats: readonly string[]): void {
    const { table, hands, ...secret } = match;
    transaction.set(tableRef(campaignId), { ...table, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    for (const userId of previousSeats) {
        if (!hands[userId]) transaction.delete(handRef(campaignId, userId));
    }
    for (const [ userId, hand ] of Object.entries(hands)) {
        transaction.set(handRef(campaignId, userId), { matchId: table.id, [handField(table)]: hand });
    }
    if (table.status === 'playing' && Object.keys(secret).length > 0) {
        transaction.set(secretRef(campaignId), { ...secret, matchId: table.id });
    } else {
        transaction.delete(secretRef(campaignId));
    }
}

/** Abre uma mesa nova; com uma partida em andamento recusa (o mestre encerra antes) */
export async function openTable<M extends MinigameMatch>(campaignId: string, deal: () => M): Promise<M['table']> {
    const ref = tableRef(campaignId);
    return await admin.firestore().runTransaction(async (transaction) => {
        const current = (await transaction.get(ref)).data() as MinigameTable | undefined;
        if (current?.status === 'playing') throw conflict('Já há uma partida em andamento. Feche a mesa antes de abrir outra');

        const match = deal();
        writeMatch(transaction, campaignId, match, seatIds(current));
        return match.table;
    });
}

/** Aplica `change` à mesa aberta, com as mãos e o segredo lidos na mesma transação; devolve só a mesa pública */
export async function playTable<M extends MinigameMatch = MinigameMatch>(campaignId: string, change: (match: M) => M): Promise<M['table']> {
    const ref = tableRef(campaignId);
    return await admin.firestore().runTransaction(async (transaction) => {
        const table = (await transaction.get(ref)).data() as MinigameTable | undefined;
        if (!table) throw notFound('Não há mesa aberta');

        const playing = handIds(table);
        const snapshots = playing.length > 0 ? await transaction.getAll(...playing.map(id => handRef(campaignId, id))) : [];
        const hands: Record<string, unknown> = {};
        for (const snapshot of snapshots) {
            const hand: unknown = snapshot.data()?.[handField(table)];
            if (hand) hands[snapshot.id] = hand;
        }
        const secret = (await transaction.get(secretRef(campaignId))).data() ?? {};
        const match = { ...secret, table, hands };

        const next = change(match as unknown as M);
        writeMatch(transaction, campaignId, next, playing);
        return next.table;
    });
}

/** Fecha a mesa, em andamento ou não */
export async function closeTable(campaignId: string): Promise<void> {
    const ref = tableRef(campaignId);
    await admin.firestore().runTransaction(async (transaction) => {
        const table = (await transaction.get(ref)).data() as MinigameTable | undefined;
        for (const userId of seatIds(table)) transaction.delete(handRef(campaignId, userId));
        transaction.delete(secretRef(campaignId));
        transaction.delete(ref);
    });
}

/** Apaga tudo dos minijogos da campanha (o Firestore não apaga subcoleções junto com o documento) */
export async function deleteMinigames(campaignId: string): Promise<void> {
    initFirebaseAdmin();
    await admin.firestore().recursiveDelete(minigamesOf(campaignId));
}
