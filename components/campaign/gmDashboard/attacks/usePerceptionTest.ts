'use client';

import { useCampaignContext } from '@contexts';
import type { Charsheet } from '@models/entities';
import { rollCreatureExpertise } from '@utils/combat/creatureRoll';
import { PERCEPTION_EXPERTISE } from '@utils/combat/awareness';
import { effectDice } from '@utils/combat/effectDice';
import { findBaseCreature } from '@utils/combatCreatureLookup';
import { planSheetRoll, rollSheetPlan, withNextTest } from '@utils/sheetRoll';
import { charsheetService } from '@services';
import { describeRoll } from './useAttackResolution';

export interface PerceptionResult {
    total: number;
    /** Como saiu a rolagem ("Percepção: [12, 7: 12] + 3 = 15") */
    text: string;
    /** O total alcançou a DT */
    passed: boolean;
}

/**
 * O teste de Percepção que o mestre rola pelo observador para notar um escondido. Rola no painel, sem mandar ao chat (o chat revelaria quem se esconde de quem).
 * Cada tipo de ficha segue a regra dele: o jogador, a do botão da perícia na ficha (`planSheetRoll`); a criatura, a regra da criatura (`⌊atributo/5⌋` d20).
 */
export function usePerceptionTest(): (observerId: string, dt: number) => Promise<PerceptionResult | null> {
    const { campaign, charsheets, rpgSystem } = useCampaignContext();

    return async (observerId, dt) => {
        const observer = campaign.session?.combat?.combatants?.find(candidate => candidate.id === observerId);
        if (!observer) return null;

        // Os efeitos do observador mexem no teste (Cegueira nível 3, Visão Verdadeira, Visão Aprimorada nível 2...)
        const effects = effectDice(observer.effects, 'perception', PERCEPTION_EXPERTISE);

        if (observer.type === 'creature') {
            const creature = findBaseCreature(observer.id, campaign.custom?.creatures ?? []);
            const result = rollCreatureExpertise(creature, PERCEPTION_EXPERTISE, undefined, effects);
            if (!result) return null;
            return {
                total: result.total,
                text: describeRoll(PERCEPTION_EXPERTISE, result.rolls, result.used, result.bonus, result.total, result.notes),
                passed: result.total >= dt
            };
        }

        const sheet = charsheets.find((candidate: Charsheet) => candidate.id === observer.id) ?? null;
        const base = planSheetRoll(sheet, PERCEPTION_EXPERTISE, rpgSystem, effects);
        if (!base) return null;
        const plan = withNextTest(base, await charsheetService.claimNextTest(sheet, PERCEPTION_EXPERTISE));
        const result = rollSheetPlan(plan);
        return {
            total: result.total,
            text: describeRoll(PERCEPTION_EXPERTISE, result.rolls, result.used, plan.bonus, result.total, plan.notes),
            passed: result.total >= dt
        };
    };
}
