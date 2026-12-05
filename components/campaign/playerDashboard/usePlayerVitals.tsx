'use client';

import { useCampaignContext, useCampaignCurrentCharsheetContext } from '@contexts';
import { useCharsheetSystem } from '@hooks/useCharsheetSystem';
import { Favorite, Shield, WaterDrop } from '@mui/icons-material';
import { color as tokenColor } from '@themes/tokens';
import { enqueueSnackbar } from 'notistack';
import { useCallback, useMemo, type ReactNode } from 'react';
import type { Stats } from '@models';
import { campaignService } from '@services';
import { asRequestError } from '@utils/errors';
import { combatantEffects } from '@utils/combat/effectDice';
import { effectiveMaxVital, vitalCeiling } from '@utils/combat/effectStats';
import { collectModifiers } from '@utils/combat/engine/modifiers';

export type VitalKey = 'lp' | 'mp' | 'ap';

export interface Vital {
    key: VitalKey;
    /** Nome completo, ex.: "Pontos de Vida (LP)" (ou o nome que o sistema customizado dá) */
    label: string;
    /** Sigla curta, para a barra compacta */
    shortLabel: string;
    current: number;
    max: number;
    color: string;
    icon: ReactNode;
}

/**
 * Pontos vitais (vida, mana, armadura) da ficha que está na campanha, respeitando os sistemas
 * customizados que desligam ou renomeiam algum deles, e a função que os altera.
 * Usado pelo cabeçalho do jogador e pela barra fixa que aparece quando ele rola a página.
 */
export function usePlayerVitals() {
    const { charsheet, updateCharsheet } = useCampaignCurrentCharsheetContext();
    const { campaign } = useCampaignContext();
    const { system: customSystem } = useCharsheetSystem(charsheet?.systemId);
    const stats = charsheet.stats;
    // Efeitos de combate aplicados a este personagem (só com o combate ativo): mudam o máximo de LP e MP e a margem de Sobrecura e Sobremana
    const combat = campaign?.session?.combat;
    const effects = useMemo(() => combatantEffects(combat, charsheet?.id), [ combat, charsheet?.id ]);
    const modifiers = useMemo(() => collectModifiers(effects), [ effects ]);
    const inCombat = Boolean(combat?.isActive && combat.combatants?.some(combatant => combatant.id === charsheet?.id));

    const vitals = useMemo((): Vital[] => {
        const hasLP = !customSystem || (customSystem.pointsConfig?.hasLP ?? customSystem.initialFields?.life?.enabled ?? true);
        const hasMP = !customSystem || (customSystem.pointsConfig?.hasMP ?? customSystem.initialFields?.mana?.enabled ?? true);
        const hasAP = !customSystem || (customSystem.pointsConfig?.hasAP ?? customSystem.initialFields?.armor?.enabled ?? true);
        const lpName = customSystem?.pointsConfig?.lpName || customSystem?.initialFields?.life?.label || 'Vida';
        const mpName = customSystem?.pointsConfig?.mpName || customSystem?.initialFields?.mana?.label || 'Mana';
        const apName = customSystem?.pointsConfig?.apName || customSystem?.initialFields?.armor?.label || 'Armadura';

        const list: Vital[] = [];
        if (hasLP) {
            list.push({
                key: 'lp',
                label: customSystem ? lpName : 'Pontos de Vida (LP)',
                shortLabel: 'LP',
                current: stats.lp,
                max: effectiveMaxVital(stats.maxLp, modifiers, 'lp'),
                color: tokenColor.lp,
                icon: <Favorite fontSize="inherit" />
            });
        }
        if (hasMP) {
            list.push({
                key: 'mp',
                label: customSystem ? mpName : 'Pontos de Mana (MP)',
                shortLabel: 'MP',
                current: stats.mp,
                max: effectiveMaxVital(stats.maxMp, modifiers, 'mp'),
                color: tokenColor.mp,
                icon: <WaterDrop fontSize="inherit" />
            });
        }
        if (hasAP) {
            list.push({
                key: 'ap',
                label: customSystem ? apName : 'Pontos de Armadura (AP)',
                shortLabel: 'AP',
                current: stats.ap,
                max: stats.maxAp,
                color: tokenColor.ap,
                icon: <Shield fontSize="inherit" />
            });
        }
        return list;
    }, [ customSystem, modifiers, stats.lp, stats.maxLp, stats.mp, stats.maxMp, stats.ap, stats.maxAp ]);

    const update = useCallback(async (stat: VitalKey, delta: number): Promise<void> => {
        const maxKey = `max${stat.charAt(0).toUpperCase() + stat.slice(1)}` as keyof Stats;
        // Em combate, a cura de LP e MP sobe até o teto de agora (Fragilidade baixa o máximo; Sobrecura e Sobremana deixam passar dele) e nunca reduz o que já está
        // acima dele; fora do combate, onde os efeitos não existem, vale o limite de sempre (o dobro do máximo)
        const ceiling = inCombat && (stat === 'lp' || stat === 'mp')
            ? Math.max(stats[stat], vitalCeiling(stats[maxKey], modifiers, stat))
            : Math.max(stats[stat], stats[maxKey] * 2);
        const next = Math.max(0, Math.min(stats[stat] + delta, ceiling));

        try {
            // MP que o jogador desce à mão em combate também é MP gasto: conta no limite de MP por turno, como uma conjuração. O servidor
            // é quem decide (409 se passar do limite, que o mestre pode liberar); subir o MP não devolve limite
            const spent = stat === 'mp' && inCombat ? stats.mp - next : 0;
            if (spent > 0 && campaign?.id && charsheet?.id) {
                await campaignService.spendCombatMp(campaign.id, { combatantId: charsheet.id, value: spent });
            }
            // Atualiza só o campo alterado: gravar o objeto `stats` inteiro sobrescrevia
            // alterações simultâneas do mestre (ex: dano aplicado no LP enquanto o jogador gasta MP)
            await updateCharsheet({ [`stats.${stat}`]: next } as any);
        } catch (error) {
            const { response } = asRequestError(error);
            if (response?.status === 409 && response.data?.code === 'MP_LIMIT_EXCEEDED') {
                enqueueSnackbar(
                    `${response.data.error ?? 'Limite de MP por turno excedido'} O MP não foi alterado; peça ao mestre para liberar o limite.`,
                    { variant: 'warning' }
                );
                return;
            }
            console.error('Erro ao atualizar os pontos da ficha:', error);
            enqueueSnackbar('Não foi possível atualizar a ficha. Tente de novo.', { variant: 'error' });
        }
    }, [ stats, inCombat, modifiers, updateCharsheet, campaign?.id, charsheet?.id ]);

    return { charsheet, customSystem, vitals, update };
}
