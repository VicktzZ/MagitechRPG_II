import type { Creature } from '@models';
import { sanitizeCreatureDices } from '@utils/combat/creatureDice';
import { completeCreatureExpertises } from '@utils/combat/creatureExpertises';
import { sanitizeCreatureDefenses } from '@utils/combat/creatureSecrets';
import { summonTemplateBody, type SummonTemplate } from '@utils/combat/summonTemplates';
import { adminGetDoc, adminUpdateDocInTransaction } from './adminDocs';
import { saveCreatureDefenses } from './gmData';

/**
 * A criatura personalizada do modelo de invocação, para uma habilidade invocar sem o mestre criar nada antes: usa a que a campanha já tem (a criada aqui ou a do botão "Modelos de
 * invocação", pelo nome e pelo tipo "Invocado", com o que o mestre ajustou nela) e, se não há, cria uma de ID fixo.
 */

type CampaignDoc = { custom?: { creatures?: Creature[] } | null };

const findIn = (creatures: Creature[], id: string, name: string): Creature | undefined =>
    creatures.find(creature => creature.id === id) ?? creatures.find(creature => (creature as { type?: string }).type === 'Invocado' && creature.name === name);

export async function ensureSummonCreature(campaignId: string, template: SummonTemplate, userId: string): Promise<Creature> {
    const id = `invocado-${template.id}`;
    const current = (await adminGetDoc<CampaignDoc>('campaigns', campaignId))?.custom?.creatures ?? [];
    const existing = findIn(current, id, template.name);
    if (existing) return existing;

    const body = summonTemplateBody(template, current.map(creature => creature.name));
    const creature = {
        id,
        name: body['name'],
        description: body['description'],
        type: body['type'],
        imageUrl: '',
        level: body['level'],
        attributes: body['attributes'],
        stats: body['stats'],
        expertises: completeCreatureExpertises({}),
        skills: [],
        spells: [],
        dices: sanitizeCreatureDices(body['dices'])
    } as unknown as Creature;

    // O segredo ("só ataques mágicos o atingem") vai antes, no documento privado do mestre, como na rota de criaturas
    await saveCreatureDefenses(campaignId, id, sanitizeCreatureDefenses(body), userId);

    return await adminUpdateDocInTransaction<Creature, CampaignDoc>('campaigns', campaignId, data => {
        const creatures = data?.custom?.creatures ?? [];
        const found = findIn(creatures, id, template.name);
        return { fields: { 'custom.creatures': found ? creatures : [ ...creatures, creature ] }, result: found ?? creature };
    });
}
