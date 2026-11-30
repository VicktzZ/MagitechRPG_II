'use client';

import { useCampaignContext } from '@contexts';
import type { Combatant, Creature, Expertise } from '@models';
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { campaignService } from '@services';
import type { MpLimitView } from '@utils/combat/combatPanel';
import type { ActionSlot } from '@utils/combat/engine/actionBudget';
import { combatantSide, oppositeSide, SIDE_LABEL } from '@utils/combat/sides';
import { errorMessage } from '@utils/errors';
import { useSnackbar } from 'notistack';
import { useCallback, useState, type ReactNode } from 'react';
import { useGrantActions } from '../actions/useGrantActions';
import { useQuickEffect } from '../actions/useQuickEffect';
import { useSetMpSpent } from '../actions/useSetMpSpent';
import { useToggleCombatAction } from '../actions/useToggleCombatAction';
import { useCreatureExpertiseRoll } from '../dashboard/useCreatureExpertiseRoll';
import { useGMWindowActions } from '../windows/GMWindowProvider';
import type { DamageHealKind } from './useDamageHealDialog';

export interface CombatantActions {
    applyEffect: (combatant: Combatant) => void;
    /** Dano ou cura narrados neste combatente (abre o diálogo com ele como alvo) */
    damageHeal: (type: DamageHealKind, combatant: Combatant) => void;
    removeEffect: (combatantId: string, appliedEffectId: string) => Promise<void>;
    setMpSpent: (combatant: Combatant, mp: MpLimitView) => void;
    resetMpLimit: (combatantId: string) => Promise<void>;
    releaseMpLimit: (combatantId: string, enabled: boolean) => Promise<void>;
    toggleAction: (combatantId: string, slot: ActionSlot, available: boolean) => Promise<void>;
    /** Abre o diálogo para dar ou tirar ações (Padrão, Bônus, Movimento) do combatente */
    grantActions: (combatant: Combatant) => void;
    openWindow: (combatant: Combatant) => void;
    /** Tira o combatente do combate, depois de confirmar */
    removeCombatant: (combatant: Combatant) => void;
    /** Sobe (-1) ou desce (1) o combatente na ordem de iniciativa */
    moveCombatant: (combatant: Combatant, offset: -1 | 1) => Promise<void>;
    /** Troca o lado do combatente (aliado ↔ inimigo): auras, curas em grupo e áreas usam o lado */
    toggleSide: (combatant: Combatant) => Promise<void>;
    /** Põe um jogador (ID do usuário) no controle da criatura, ou devolve ao mestre com `null` (invocado) */
    setController: (combatant: Combatant, controllerId: string | null, controllerName?: string) => Promise<void>;
    /** A rolagem de perícia da criatura (a regra da criatura, não a da ficha) */
    rollCreatureExpertise: (name: string, expertise: Expertise, creature: Creature, combatant: Combatant) => Promise<void>;
    /** Esperando o servidor ao gastar ou devolver uma ação */
    togglingAction: boolean;
    /** Os diálogos que as ações abrem: quem usa precisa renderizá-los uma vez só (não uma por linha) */
    dialogs: ReactNode;
}

/**
 * As ações do mestre sobre um combatente (efeito, limite de MP, ações da rodada e dar ações, janela, rolagem da criatura), numa instância só para a lista inteira: os diálogos
 * (`dialogs`) são um só e as linhas apenas chamam, em vez de cada uma montar o seu.
 */
export function useCombatantActions(onDamageHeal: (type: DamageHealKind, targetId: string) => void): CombatantActions {
    const { campaign } = useCampaignContext();
    const { enqueueSnackbar } = useSnackbar();
    const { openWindow } = useGMWindowActions();
    const { openEffectFor, effectDialog } = useQuickEffect(campaign.id);
    const { openSetMpSpent, setMpSpentDialog } = useSetMpSpent(campaign.id);
    const { toggleAction, busy: togglingAction } = useToggleCombatAction(campaign.id);
    const { openGrantActions, grantActionsDialog } = useGrantActions(campaign.id);
    // Sem criatura em turno: a rolagem sempre diz de qual criatura é
    const rollExpertise = useCreatureExpertiseRoll(null);

    const campaignId = campaign.id;
    const [ removing, setRemoving ] = useState<Combatant | null>(null);

    const confirmRemove = useCallback(async (): Promise<void> => {
        if (!removing) return;
        setRemoving(null);
        try {
            await campaignService.removeCombatant(campaignId, removing.id);
            enqueueSnackbar(`${removing.name} saiu do combate`, { variant: 'success' });
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao tirar do combate'), { variant: 'error' });
        }
    }, [ campaignId, enqueueSnackbar, removing ]);

    const moveCombatant = useCallback(async (combatant: Combatant, offset: -1 | 1): Promise<void> => {
        try {
            await campaignService.moveCombatant(campaignId, combatant.id, offset);
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao mudar a ordem'), { variant: 'error' });
        }
    }, [ campaignId, enqueueSnackbar ]);

    const removeDialog = (
        <Dialog open={Boolean(removing)} onClose={() => { setRemoving(null); }}>
            <DialogTitle>Tirar {removing?.name} do combate?</DialogTitle>
            <DialogContent>
                <DialogContentText>Os efeitos e os ataques pendentes dele saem junto. Dá para voltar atrás pelo Histórico.</DialogContentText>
            </DialogContent>
            <DialogActions>
                <Button onClick={() => { setRemoving(null); }}>Cancelar</Button>
                <Button color="error" variant="contained" onClick={() => { void confirmRemove(); }}>Tirar do combate</Button>
            </DialogActions>
        </Dialog>
    );

    const removeEffect = useCallback(async (combatantId: string, appliedEffectId: string): Promise<void> => {
        try {
            await campaignService.removeCombatEffect(campaignId, { targetId: combatantId, appliedEffectId });
            enqueueSnackbar('Efeito removido', { variant: 'success' });
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao remover efeito'), { variant: 'error' });
        }
    }, [ campaignId, enqueueSnackbar ]);

    const resetMpLimit = useCallback(async (combatantId: string): Promise<void> => {
        try {
            await campaignService.resetMpLimit(campaignId, { combatantId });
            enqueueSnackbar('Limite de MP resetado', { variant: 'success' });
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao resetar o limite de MP'), { variant: 'error' });
        }
    }, [ campaignId, enqueueSnackbar ]);

    const releaseMpLimit = useCallback(async (combatantId: string, enabled: boolean): Promise<void> => {
        try {
            await campaignService.setCombatMpLimitOverride(campaignId, { combatantId, enabled });
            enqueueSnackbar(enabled ? 'Limite de MP liberado até a rodada virar' : 'Limite de MP restabelecido', { variant: 'success' });
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao atualizar o limite de MP'), { variant: 'error' });
        }
    }, [ campaignId, enqueueSnackbar ]);

    const toggleSide = useCallback(async (combatant: Combatant): Promise<void> => {
        const side = oppositeSide(combatantSide(combatant));
        try {
            await campaignService.setSide(campaignId, { combatantIds: [ combatant.id ], side });
            enqueueSnackbar(`${combatant.name} agora é ${SIDE_LABEL[side].toLowerCase()}`, { variant: 'success' });
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao mudar o lado'), { variant: 'error' });
        }
    }, [ campaignId, enqueueSnackbar ]);

    const setController = useCallback(async (combatant: Combatant, controllerId: string | null, controllerName?: string): Promise<void> => {
        try {
            await campaignService.setController(campaignId, { combatantId: combatant.id, controllerId });
            enqueueSnackbar(controllerId ? `${combatant.name} agora é controlado por ${controllerName ?? 'um jogador'}` : `${combatant.name} voltou a ser do mestre`, { variant: 'success' });
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao mudar quem controla'), { variant: 'error' });
        }
    }, [ campaignId, enqueueSnackbar ]);

    return {
        applyEffect: (combatant) => { openEffectFor({ id: combatant.id, name: combatant.name }); },
        damageHeal: (type, combatant) => { onDamageHeal(type, combatant.id); },
        removeEffect,
        setMpSpent: (combatant, mp) => { openSetMpSpent({ id: combatant.id, name: combatant.name, spent: mp.spent, limit: mp.limit }); },
        resetMpLimit,
        releaseMpLimit,
        toggleAction,
        grantActions: openGrantActions,
        // Jogador em combate abre a janela de combatente (id da ficha); criatura, a do combatente dela
        openWindow: (combatant) => { openWindow('combatant', combatant.id); },
        removeCombatant: setRemoving,
        moveCombatant,
        toggleSide,
        setController,
        rollCreatureExpertise: async (name, expertise, creature, combatant) => { await rollExpertise(name, expertise, creature, combatant); },
        togglingAction,
        dialogs: <>{effectDialog}{setMpSpentDialog}{grantActionsDialog}{removeDialog}</>
    };
}
