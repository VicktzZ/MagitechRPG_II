import admin from 'firebase-admin';
import { initFirebaseAdmin } from '@utils/initializeFireOrm';
import { conflict, notFound } from '@utils/api/errors';
import type { Hands, LiarsDiceMatch, LiarsDiceTable } from '@utils/minigames/liarsDice';

/**
 * A mesa de minijogo da campanha (uma por vez): `campaigns/{campaignId}/minigames/current` é a mesa pública e
 * `.../current/hands/{userId}` é a mão de cada um, que as regras do Firestore só deixam o próprio usuário ler. Só o servidor
 * escreve (Admin SDK), e cada mudança é uma transação: lê a mesa e as mãos, aplica a regra do jogo e grava tudo junto.
 */

function minigamesOf(campaignId: string) {
    initFirebaseAdmin();
    return admin.firestore().collection('campaigns').doc(campaignId).collection('minigames');
}

const tableRef = (campaignId: string) => minigamesOf(campaignId).doc('current');
const handRef = (campaignId: string, userId: string) => tableRef(campaignId).collection('hands').doc(userId);

function writeMatch(transaction: admin.firestore.Transaction, campaignId: string, match: LiarsDiceMatch, previousSeats: readonly string[]): void {
    transaction.set(tableRef(campaignId), { ...match.table, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
    for (const userId of previousSeats) {
        if (!match.hands[userId]) transaction.delete(handRef(campaignId, userId));
    }
    for (const [ userId, dice ] of Object.entries(match.hands)) {
        transaction.set(handRef(campaignId, userId), { matchId: match.table.id, dice });
    }
}

const seatIds = (table: LiarsDiceTable | undefined): string[] => table?.seats.map(seat => seat.id) ?? [];

/** Abre uma mesa nova; com uma partida em andamento recusa (o mestre encerra antes) */
export async function openTable(campaignId: string, deal: () => LiarsDiceMatch): Promise<LiarsDiceTable> {
    const ref = tableRef(campaignId);
    return await admin.firestore().runTransaction(async (transaction) => {
        const current = (await transaction.get(ref)).data() as LiarsDiceTable | undefined;
        if (current?.status === 'playing') throw conflict('Já há uma partida em andamento. Feche a mesa antes de abrir outra');

        const match = deal();
        writeMatch(transaction, campaignId, match, seatIds(current));
        return match.table;
    });
}

/** Aplica `change` à mesa aberta, com as mãos lidas na mesma transação; devolve só a mesa pública */
export async function playTable(campaignId: string, change: (match: LiarsDiceMatch) => LiarsDiceMatch): Promise<LiarsDiceTable> {
    const ref = tableRef(campaignId);
    return await admin.firestore().runTransaction(async (transaction) => {
        const table = (await transaction.get(ref)).data() as LiarsDiceTable | undefined;
        if (!table) throw notFound('Não há mesa aberta');

        const playing = table.seats.filter(seat => seat.dice > 0).map(seat => seat.id);
        const snapshots = playing.length > 0 ? await transaction.getAll(...playing.map(id => handRef(campaignId, id))) : [];
        const hands: Hands = {};
        for (const snapshot of snapshots) {
            const dice = snapshot.data()?.['dice'] as number[] | undefined;
            if (dice) hands[snapshot.id] = dice;
        }

        const next = change({ table, hands });
        writeMatch(transaction, campaignId, next, playing);
        return next.table;
    });
}

/** Fecha a mesa, em andamento ou não */
export async function closeTable(campaignId: string): Promise<void> {
    const ref = tableRef(campaignId);
    await admin.firestore().runTransaction(async (transaction) => {
        const table = (await transaction.get(ref)).data() as LiarsDiceTable | undefined;
        for (const userId of seatIds(table)) transaction.delete(handRef(campaignId, userId));
        transaction.delete(ref);
    });
}

/** Apaga tudo dos minijogos da campanha (o Firestore não apaga subcoleções junto com o documento) */
export async function deleteMinigames(campaignId: string): Promise<void> {
    initFirebaseAdmin();
    await admin.firestore().recursiveDelete(minigamesOf(campaignId));
}
