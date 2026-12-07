'use client';

import {
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    FormControlLabel,
    Stack,
    Switch,
    Typography
} from '@mui/material';
import { enqueueSnackbar } from 'notistack';
import { useEffect, useState, type ReactElement } from 'react';
import { useCampaignContext } from '@contexts';
import { campaignService } from '@services';
import { canConsumeCustomBars, lockedCustomBarIds, nextLockedCustomBarIds } from '@utils/customBarsConsumption';

interface CustomBarsDialogProps {
    open: boolean;
    onClose: () => void;
}

/**
 * O mestre liga e desliga o consumo das barras personalizadas por personagem (ou de todos).
 * Desativado: a barra e o valor continuam à vista, mas os botões de gastar ficam travados.
 * Grava só `customBarsLocked` (PATCH por caminho de campo); os jogadores recebem pelo listener da campanha.
 */
export default function CustomBarsDialog({ open, onClose }: CustomBarsDialogProps): ReactElement {
    const { campaign, charsheets } = useCampaignContext();
    const [ enabled, setEnabled ] = useState<Set<string>>(new Set());
    const [ saving, setSaving ] = useState(false);

    // Cada abertura parte do que está gravado
    useEffect(() => {
        if (!open) return;
        setEnabled(new Set(charsheets.filter(sheet => canConsumeCustomBars(campaign, sheet.id)).map(sheet => sheet.id)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ open ]);

    const toggle = (id: string): void => {
        setEnabled(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleSave = async (): Promise<void> => {
        setSaving(true);
        try {
            const locked = nextLockedCustomBarIds(
                lockedCustomBarIds(campaign),
                charsheets.map(sheet => sheet.id),
                enabled
            );
            await campaignService.updateFields(campaign.id, { customBarsLocked: locked });
            enqueueSnackbar('Consumo das barras personalizadas atualizado.', { variant: 'success' });
            onClose();
        } catch {
            enqueueSnackbar('Não foi possível salvar. Tente de novo.', { variant: 'error' });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="xs" fullWidth>
            <DialogTitle>Barras personalizadas: consumo</DialogTitle>
            <DialogContent>
                <DialogContentText sx={{ mb: 2 }}>
                    Desativado: a barra e o valor continuam à vista, mas o personagem não gasta nem recupera pelos botões.
                </DialogContentText>
                <Box display="flex" gap={1} mb={1}>
                    <Button size="small" color="secondary" onClick={() => { setEnabled(new Set(charsheets.map(sheet => sheet.id))); }}>
                        Todos
                    </Button>
                    <Button size="small" color="secondary" onClick={() => { setEnabled(new Set()); }}>
                        Ninguém
                    </Button>
                </Box>
                {charsheets.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">Nenhum personagem na campanha.</Typography>
                ) : (
                    <Stack>
                        {charsheets.map(sheet => (
                            <FormControlLabel
                                key={sheet.id}
                                control={<Switch checked={enabled.has(sheet.id)} onChange={() => { toggle(sheet.id); }} />}
                                label={`${sheet.name || 'Sem nome'}: ${enabled.has(sheet.id) ? 'consumo ativo' : 'consumo desativado'}`}
                            />
                        ))}
                    </Stack>
                )}
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} disabled={saving} color="secondary">Cancelar</Button>
                <Button onClick={() => { void handleSave(); }} disabled={saving} variant="contained">Salvar</Button>
            </DialogActions>
        </Dialog>
    );
}
