'use client';

import { useStatusToasts, useTrackerTicker } from '@hooks/useTrackers';
import { campaignCurrentCharsheetContext, useCampaignContext } from '@contexts';
import { useCompleteCharsheet } from '@hooks/useCompleteCharsheet';
import { Backdrop, Box, CircularProgress, Stack } from '@mui/material';
import { sessionService } from '@services';
import { enqueueSnackbar } from 'notistack';
import { useSession } from 'next-auth/react';
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { CampaignGMDashboard, CampaignHeader, CampaignNotes, CampaignPlayerDashboard, SessionChat } from '.';
import type { CharsheetDTO } from '@models/dtos';
import GMActions from './gmDashboard/GMActions';
import GMWindowLayer from './gmDashboard/windows/GMWindowLayer';
import { GMWindowProvider } from './gmDashboard/windows/GMWindowProvider';
import { creatureWindowTargets } from './gmDashboard/windows/windowTargets';
import { resolveViewerCharsheetId } from '@utils/campaignViewer';
import PartyBar from './gmDashboard/windows/PartyBar';
import { PARTY_BAR_GAP } from './gmDashboard/windows/layout';
import CampaignFinishedBanner from './CampaignFinishedBanner';
import CampaignWidgetPanel from './widget/CampaignWidgetPanel';
import CombatStatus from './CombatStatus';
import DevViewSwitcher from './DevViewSwitcher';
import FloatingDock from './FloatingDock';
import { MinigameDockCard, MinigamesProvider } from './minigames/Minigames';
import SearchButton from './search/SearchButton';
import { SearchProvider } from './search/SearchProvider';
import { GmSearchSource } from './search/SearchSources';

const DEV_MODE = process.env.NEXT_PUBLIC_NODE_ENV === 'development';

export default function CampaignComponent(): ReactElement {
    const { isUserGM, campaign, charsheets, selectedCharsheetId } = useCampaignContext();
    const { campaignCode } = campaign;
    const { data: session } = useSession();
    const userId = session?.user?.id ?? '';

    // A ficha de quem está vendo vem da própria campanha (campaign.players); um localStorage global
    // misturava a ficha de campanhas abertas em abas diferentes. Quem entra pela primeira vez ainda não está
    // em players: vale a ficha que escolheu no modal de entrada (ver resolveViewerCharsheetId)
    const charsheetId = resolveViewerCharsheetId({ players: campaign.players, userId, selectedCharsheetId, charsheets });

    // MODO DEV: permite ao mestre pré-visualizar a campanha como jogador,
    // usando uma ficha da própria conta anexada como jogador de teste.
    const [ devPreviewCharsheetId, setDevPreviewCharsheetId ] = useState<string | null>(() => {
        if (!DEV_MODE || !isUserGM || typeof window === 'undefined') return null;
        return sessionStorage.getItem(`devPreview:${campaign.id}`);
    });

    const handleDevPreviewChange = (id: string | null) => {
        setDevPreviewCharsheetId(id);
        if (typeof window === 'undefined') return;
        if (id) sessionStorage.setItem(`devPreview:${campaign.id}`, id);
        else sessionStorage.removeItem(`devPreview:${campaign.id}`);
    };

    const effectiveIsUserGM = isUserGM && !devPreviewCharsheetId;
    const effectiveCharsheetId = devPreviewCharsheetId || charsheetId;

    const { data: charsheet, loading } = useCompleteCharsheet({ charsheetId: effectiveCharsheetId });

    // Barras que caem com o tempo: quem está com a campanha aberta pede o acerto quando vence
    useTrackerTicker(campaign, isUserGM);
    useStatusToasts(campaign, { isGM: effectiveIsUserGM, charsheetId: effectiveCharsheetId }, charsheets);

    // Presença: entra na sessão ao abrir a campanha e sai ao deixá-la (trocar de tela ou fechar a aba).
    // Os dados mais novos vêm por ref para que mudar de ficha ou o mestre alternar a visão não reconecte.
    const presenceRef = useRef({ isUserGM, charsheetId, alreadyInSession: campaign.session?.users?.includes(userId) ?? false });
    presenceRef.current = { ...presenceRef.current, isUserGM, charsheetId };

    useEffect(() => {
        if (!campaignCode || !userId) return;

        sessionService.connect({
            campaignCode,
            userId,
            isGM: presenceRef.current.isUserGM,
            charsheetId: presenceRef.current.charsheetId
        }).then(() => {
            if (!presenceRef.current.alreadyInSession) enqueueSnackbar('Você entrou na campanha!', { variant: 'success' });
        }).catch(() => {
            enqueueSnackbar('Não foi possível registrar sua entrada na sessão. Os outros podem não ver você online.', { variant: 'warning' });
        });

        // Fechar a aba não roda o cleanup do React: keepalive deixa o aviso de saída terminar mesmo assim
        const leaveOnPageHide = () => {
            void fetch('/api/session/disconnect', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ campaignCode }),
                keepalive: true
            }).catch(() => undefined);
        };
        window.addEventListener('pagehide', leaveOnPageHide);

        return () => {
            window.removeEventListener('pagehide', leaveOnPageHide);
            sessionService.disconnect({ campaignCode, userId }).catch(() => undefined);
        };
    }, [ campaignCode, userId ]);

    const form = useForm<CharsheetDTO>({
        defaultValues: charsheet!,
        values: charsheet!
    });

    // Criaturas e combatentes que podem ter janela do mestre (as janelas dos que saíram são fechadas)
    const windowTargets = useMemo(() => creatureWindowTargets(campaign), [ campaign ]);

    // Objeto memoizado — inline ({{ charsheet }}) criava um valor novo a cada
    // render e re-renderizava todos os consumidores do contexto da ficha atual.
    const currentCharsheetValue = useMemo(() => ({ charsheet: charsheet! }), [ charsheet ]);

    // Uma coluna só: faixa da campanha, avisos, ações do mestre, notas e o painel de quem está vendo.
    // O chat e o dock (combate e widgets) ficam fixos na borda e não entram no fluxo.
    const main = (
        <Stack spacing={2} sx={{ width: '100%', minWidth: 0, flex: 1 }}>
            <CampaignHeader />
            <CampaignFinishedBanner />
            {DEV_MODE && isUserGM && (
                <DevViewSwitcher
                    campaignId={campaign.id}
                    userId={userId}
                    activeCharsheetId={devPreviewCharsheetId}
                    onChange={handleDevPreviewChange}
                />
            )}
            {effectiveIsUserGM && <GMActions />}
            <CampaignNotes />
            {effectiveIsUserGM ? (
                <CampaignGMDashboard />
            ) : (
                <CampaignPlayerDashboard />
            )}
        </Stack>
    );

    // Mestre: a barra do grupo fica ao lado da coluna e as janelas abertas por ela flutuam sobre a página
    const body = effectiveIsUserGM ? (
        <GMWindowProvider
            campaignId={campaign.id}
            charsheetIds={charsheets.map(sheet => sheet.id)}
            creatureIds={windowTargets.creatureIds}
            combatantIds={windowTargets.combatantIds}
        >
            <GmSearchSource />
            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: `${PARTY_BAR_GAP}px` }}>
                <PartyBar />
                {main}
            </Box>
            <GMWindowLayer />
        </GMWindowProvider>
    ) : main;

    const content = (
        <SearchProvider>
            <MinigamesProvider isGM={effectiveIsUserGM} userId={userId}>
                {body}
                <SessionChat />
                <FloatingDock>
                    {/* Primeiro filho do dock (coluna invertida): fica embaixo, sempre à vista */}
                    <SearchButton />
                    <MinigameDockCard />
                    {/* O mestre tem o painel de combate no dashboard (ordem, passar turno, dano e cura): o card do canto é do jogador */}
                    {!effectiveIsUserGM && (
                        <CombatStatus
                            campaignId={campaign.id}
                            combat={campaign.session?.combat ?? null}
                            userCharsheetId={charsheetId || undefined}
                        />
                    )}
                    {/* Widgets da campanha: visíveis a todos, empilhados com o combate */}
                    <CampaignWidgetPanel />
                </FloatingDock>
            </MinigamesProvider>
        </SearchProvider>
    );

    if (effectiveIsUserGM) {
        return content;
    }

    if (loading) {
        return (
            <Backdrop open={true}>
                <CircularProgress />
            </Backdrop>
        );
    }

    return (
        <FormProvider {...form}>
            <campaignCurrentCharsheetContext.Provider value={currentCharsheetValue}>
                {content}
            </campaignCurrentCharsheetContext.Provider>
        </FormProvider>
    );
}