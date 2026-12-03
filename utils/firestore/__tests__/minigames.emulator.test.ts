/**
 * A mesa de minijogo no Firestore (utils/firestore/minigames.ts): mesa pública, mãos separadas, transação e limpeza, contra o
 * emulador. Só roda com o emulador ligado; sem ele os testes são ignorados (ver gmNotes.emulator.test.ts).
 */
/* eslint-disable @typescript-eslint/dot-notation -- noPropertyAccessFromIndexSignature (tsconfig.test) exige colchetes em process.env */
import { generateKeyPairSync } from 'crypto'
import admin from 'firebase-admin'
import type * as Minigames from '../minigames'
import { runAction } from '../../minigames/actions'
import { dealBlackjack, type BlackjackMatch } from '../../minigames/blackjack'
import { startDomino, type DominoMatch } from '../../minigames/domino'
import { startMatch, type LiarsDiceMatch } from '../../minigames/liarsDice'
import { initFirebaseAdmin } from '../../initializeFireOrm'

const hasEmulator = Boolean(process.env['FIRESTORE_EMULATOR_HOST'])
const describeEmulator = hasEmulator ? describe : describe.skip

if (hasEmulator) {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })
    process.env['NEXT_PUBLIC_FIREBASE_PROJECT_ID'] = 'demo-magitech'
    process.env['FIREBASE_CLIENT_EMAIL'] = 'emulator@demo-magitech.iam.gserviceaccount.com'
    process.env['FIREBASE_PRIVATE_KEY'] = privateKey
}

const roll = () => 4
const seats = (...ids: string[]) => ids.map(id => ({ id, name: id }))
const deal = (matchId: string, ...ids: string[]) => () => startMatch(matchId, seats(...ids), roll)

describeEmulator('mesa de minijogo', () => {
    let minigames: typeof Minigames
    let db: admin.firestore.Firestore
    let n = 0
    let campaignId: string

    const tableDoc = () => db.collection('campaigns').doc(campaignId).collection('minigames').doc('current')
    const handIds = async () => (await tableDoc().collection('hands').get()).docs.map(doc => doc.id).sort()
    const hand = async (userId: string) => (await tableDoc().collection('hands').doc(userId).get()).data()
    const bidBy = (userId: string, version: number) => (match: LiarsDiceMatch) =>
        runAction(match, { type: 'move', matchId: match.table.id, version, move: { type: 'bid', quantity: 1, face: 4 } }, { userId, isGM: false }, roll)

    beforeAll(() => {
        initFirebaseAdmin()
        minigames = jest.requireActual('../minigames')
        db = admin.firestore()
    })

    beforeEach(() => { campaignId = `mini-${Date.now()}-${n++}` })

    it('abre a mesa sem dados no documento público e uma mão por jogador', async () => {
        await minigames.openTable(campaignId, deal('m1', 'ana', 'bia'))

        const table = (await tableDoc().get()).data()
        expect(table).toMatchObject({ id: 'm1', status: 'playing', turnId: 'ana' })
        expect(table).not.toHaveProperty('hands')
        expect(await handIds()).toEqual(['ana', 'bia'])
        expect(await hand('ana')).toEqual({ matchId: 'm1', dice: [4, 4, 4, 4, 4] })
    })

    it('não abre por cima de uma partida em andamento', async () => {
        await minigames.openTable(campaignId, deal('m1', 'ana', 'bia'))
        await expect(minigames.openTable(campaignId, deal('m2', 'ana', 'caio'))).rejects.toMatchObject({ status: 409 })
        expect(await handIds()).toEqual(['ana', 'bia'])
    })

    it('joga: grava a mesa nova e, na dúvida, as mãos da rodada seguinte', async () => {
        await minigames.openTable(campaignId, deal('m1', 'ana', 'bia'))
        const afterBid = await minigames.playTable(campaignId, bidBy('ana', 1))
        expect(afterBid).toMatchObject({ version: 2, turnId: 'bia' })

        const afterChallenge = await minigames.playTable<LiarsDiceMatch>(campaignId, match =>
            runAction(match, { type: 'move', matchId: 'm1', version: 2, move: { type: 'challenge' } }, { userId: 'bia', isGM: false }, roll)
        )
        expect(afterChallenge.reveal).toMatchObject({ loserId: 'bia', count: 10 })
        expect((await hand('bia'))?.['dice']).toHaveLength(4)
        expect((await tableDoc().get()).data()?.['reveal']).toMatchObject({ hands: { ana: [4, 4, 4, 4, 4] } })
    })

    it('duas jogadas na mesma versão: só uma entra', async () => {
        await minigames.openTable(campaignId, deal('m1', 'ana', 'bia'))
        const results = await Promise.allSettled([
            minigames.playTable(campaignId, bidBy('ana', 1)),
            minigames.playTable(campaignId, bidBy('ana', 1))
        ])
        expect(results.map(result => result.status).sort()).toEqual(['fulfilled', 'rejected'])
        expect((await tableDoc().get()).data()?.['version']).toBe(2)
        // o emulador leva alguns segundos para desfazer a disputa pela trava do documento: o prazo padrão (5 s) falhava de vez em quando
    }, 30_000)

    it('quem sai perde a mão; encerrada a partida não sobra mão, e outra pode ser aberta', async () => {
        await minigames.openTable(campaignId, deal('m1', 'ana', 'bia', 'caio'))
        await minigames.playTable(campaignId, match => runAction(match, { type: 'leave' }, { userId: 'ana', isGM: false }, roll))
        expect(await handIds()).toEqual(['bia', 'caio'])

        const finished = await minigames.playTable(campaignId, match => runAction(match, { type: 'leave' }, { userId: 'bia', isGM: false }, roll))
        expect(finished).toMatchObject({ status: 'finished', winnerId: 'caio' })
        expect(await handIds()).toEqual([])

        await minigames.openTable(campaignId, deal('m2', 'ana', 'bia'))
        expect(await handIds()).toEqual(['ana', 'bia'])
    })

    it('dominó: monte guardado à parte, jogada gravada e limpeza ao fechar', async () => {
        const secret = async () => await tableDoc().collection('secret').doc('state').get()
        await minigames.openTable(campaignId, () => startDomino('d1', seats('ana', 'bia'), size => size - 1))

        expect((await tableDoc().get()).data()).toMatchObject({ game: 'domino', boneyard: 14 })
        expect((await secret()).data()?.['boneyard']).toHaveLength(14)
        expect((await hand('ana'))?.['tiles']).toHaveLength(7)

        const { turnId } = (await tableDoc().get()).data() as { turnId: string }
        const mine = (await hand(turnId))?.['tiles'] as string[]
        const after = await minigames.playTable<DominoMatch>(campaignId, match =>
            runAction(match, { type: 'move', matchId: 'd1', version: 1, move: { type: 'play', tile: mine[0]!, side: 'right' } }, { userId: turnId, isGM: false }, roll)
        )
        expect(after.board).toEqual([mine[0]])
        expect((await hand(turnId))?.['tiles']).toHaveLength(6)
        expect((await secret()).data()?.['boneyard']).toHaveLength(14)

        await minigames.closeTable(campaignId)
        expect((await secret()).exists).toBe(false)
        expect(await handIds()).toEqual([])
    })

    it('vinte e um: baralho e carta fechada só no segredo, que some no fim', async () => {
        const secret = async () => await tableDoc().collection('secret').doc('state').get()
        await minigames.openTable(campaignId, () => dealBlackjack('v1', seats('ana'), ['5H', '6H', '9D', 'KC', '2C', '3C']))
        expect((await tableDoc().get()).data()).toMatchObject({ game: 'blackjack', dealer: ['9D'] })
        expect((await secret()).data()).toEqual({ matchId: 'v1', hole: 'KC', deck: ['2C', '3C'] })
        expect(await handIds()).toEqual([])

        const after = await minigames.playTable<BlackjackMatch>(campaignId, match =>
            runAction(match, { type: 'move', matchId: 'v1', version: 1, move: { type: 'stand' } }, { userId: 'ana', isGM: false }, roll)
        )
        expect(after).toMatchObject({ status: 'finished', dealer: ['9D', 'KC'] })
        expect((await secret()).exists).toBe(false)
    })

    it('jogar sem mesa é 404', async () => {
        await expect(minigames.playTable(campaignId, match => match)).rejects.toMatchObject({ status: 404 })
    })

    it('fechar apaga mesa e mãos; fechar de novo não é erro', async () => {
        await minigames.openTable(campaignId, deal('m1', 'ana', 'bia'))
        await minigames.closeTable(campaignId)
        expect((await tableDoc().get()).exists).toBe(false)
        expect(await handIds()).toEqual([])
        await expect(minigames.closeTable(campaignId)).resolves.toBeUndefined()
    })

    it('excluir a campanha apaga tudo dos minijogos', async () => {
        await minigames.openTable(campaignId, deal('m1', 'ana', 'bia'))
        await minigames.deleteMinigames(campaignId)
        expect((await tableDoc().get()).exists).toBe(false)
        expect(await handIds()).toEqual([])
    })
})
