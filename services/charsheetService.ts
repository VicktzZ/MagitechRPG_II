import type { DbCharsheet } from '@models';
import type { VitalDeltas } from '@utils/vitals';
import type { TempReductions } from '@utils/tempReductions';
import { readNextTest, type NextTest } from '@utils/nextTest';
import { Service } from '@utils/apiRequest';

class CharsheetService extends Service<DbCharsheet, 'userId'> {
    // override async create<T>(data: Partial<T>, config?: any) { return (await this.post({ body: data, ...config })).data }
    // override async updateById<T>(data: Partial<T>, config?: any) { return (await this.put({ body: data, ...config })).data }
    async updateStatus(id: string, status: any[]) { return (await this.put({ param: id, body: { status } })).data }
    async increaseLevel(charsheetId: string, level: number) { return (await this.post({ param: `${charsheetId}/update/level`, body: { level } })).data }
    async decreaseLevel(charsheetId: string, level: number) { return (await this.post({ param: `${charsheetId}/update/level`, body: { level } })).data }

    /**
     * Atualização parcial pela API ({ "inventory.money": 10, ... }). Usada pelo mestre
     * ao editar fichas de jogadores — só o dono escreve direto no Firestore.
     */
    async updateFields(charsheetId: string, fields: Record<string, unknown>) { return (await this.patch({ param: `${charsheetId}/fields`, body: { fields } })).data }

    /**
     * Soma variações a LP, MP e AP ({ lp: -5 } tira 5 de vida), de 0 até o máximo, numa transação no servidor:
     * várias variações seguidas, ou junto de uma mudança do jogador, não se perdem.
     */
    /** `campaignId`: em qual campanha a ficha está em combate, para o servidor usar os efeitos dela (Fragilidade, Sobrecura) no teto da cura */
    async adjustStats(charsheetId: string, deltas: VitalDeltas, campaignId?: string) {
        return (await this.post({ param: `${charsheetId}/stats`, body: campaignId ? { ...deltas, campaignId } : deltas })).data
    }

    /** Sobrecura (lp), Sobremana (mp) e Sobrescudo (ap): quanto cada um fica acima do máximo; 0 tira */
    async setOverVitals(charsheetId: string, over: VitalDeltas, campaignId?: string) {
        return (await this.post({ param: `${charsheetId}/stats`, body: campaignId ? { over, campaignId } : { over } })).data
    }

    /** Buffs e debuffs de máximos e perícias: cada número é o total a ficar tirado (negativo soma; 0 devolve), ver `utils/tempReductions.ts` */
    async setReductions(charsheetId: string, reductions: TempReductions) {
        return (await this.post({ param: `${charsheetId}/reductions`, body: reductions })).data
    }

    /** O buff ou debuff que espera o próximo teste (substitui o que houver; vazio apaga), ver `utils/nextTest.ts` */
    async setNextTest(charsheetId: string, nextTest: NextTest) {
        return (await this.post({ param: `${charsheetId}/reductions`, body: { nextTest } })).data
    }

    /**
     * A rolagem pega o bônus do próximo teste (o servidor devolve e apaga). Chame só quando for rolar de fato. Sem nada esperando na ficha
     * recebida não faz pedido; `always` é para ficha que pode estar velha (a página da ficha). Falha não impede a rolagem: vale 0.
     */
    async claimNextTest(sheet: { id?: string } | null | undefined, expertise: string, always = false): Promise<number> {
        if (!sheet?.id) return 0
        const waiting = readNextTest(sheet)
        if (!always && !waiting.all && !waiting.expertises?.[expertise]) return 0
        try {
            return Number((await this.post({ param: `${sheet.id}/reductions`, body: { consume: expertise } })).data?.amount) || 0
        } catch (error) {
            console.error('Erro ao pegar o bônus do próximo teste:', error)
            return 0
        }
    }

    /** Alguma campanha onde a ficha joga liberou a visualização de todos os estágios das magias? (ver `utils/spellReveal.ts`) */
    async getSpellStagesRevealed(charsheetId: string) { return (await this.get({ param: `${charsheetId}/reveal-spell-stages` })).data as { revealed: boolean } }
}

export const charsheetService = new CharsheetService('/charsheet')
