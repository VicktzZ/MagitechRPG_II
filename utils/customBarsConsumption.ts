/**
 * Consumo das barras personalizadas (`customResources` da ficha) por campanha. O mestre desativa para personagens
 * escolhidos: a barra e o valor continuam à vista, só os botões de gastar/recuperar ficam travados.
 * Guardado em `Campaign.customBarsLocked`: ids das fichas com o consumo DESATIVADO (sem o campo, todos consomem).
 */

interface LockCampaign {
    customBarsLocked?: unknown;
}

/** Ids travados; lixo no campo vale lista vazia */
export function lockedCustomBarIds(campaign: LockCampaign | null | undefined): string[] {
    const raw = campaign?.customBarsLocked;
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string' && id !== '') : [];
}

/** A ficha pode consumir as barras personalizadas nesta campanha? */
export function canConsumeCustomBars(campaign: LockCampaign | null | undefined, charsheetId: string | null | undefined): boolean {
    if (!charsheetId) return true;
    return !lockedCustomBarIds(campaign).includes(charsheetId);
}

/**
 * Nova lista de travados depois de o mestre salvar o modal. `enabledIds` = fichas com consumo ativo;
 * quem não está em `allIds` (saiu da campanha) mantém o estado que tinha.
 */
export function nextLockedCustomBarIds(
    current: readonly string[],
    allIds: readonly string[],
    enabledIds: ReadonlySet<string>
): string[] {
    const kept = current.filter(id => !allIds.includes(id));
    const locked = allIds.filter(id => !enabledIds.has(id));
    return [ ...kept, ...locked ];
}
