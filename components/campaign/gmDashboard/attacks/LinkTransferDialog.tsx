'use client';

import { useCampaignContext } from '@contexts';
import type { Combatant } from '@models';
import {
    Button,
    Checkbox,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    FormGroup,
    MenuItem,
    TextField,
    Typography
} from '@mui/material';
import { campaignService } from '@services';
import type { LinkMode } from '@utils/combat/linkTransfer';
import { STATE_LABEL, type CombatState } from '@utils/combat/passives';
import { errorMessage } from '@utils/errors';
import { useSnackbar } from 'notistack';
import { useState, type ReactElement } from 'react';

const MODE_LABEL: Record<LinkMode, string> = { transfer: 'Transferir LP', spread: 'Propagar metade do dano', state: 'Passar um estado do Monge' };

const passableStates = (combatant: Combatant | undefined): CombatState[] =>
    (combatant?.effects ?? []).flatMap(applied => (applied.state && applied.state !== 'harmonia' ? [ applied.state ] : []));

/** "Vínculos" (mestre): o app não propaga nada sozinho; aqui o mestre transfere LP, propaga o dano de um vinculado ou passa um estado do Monge */
export default function LinkTransferDialog({ open, onClose, combatants }: { open: boolean; onClose: () => void; combatants: readonly Combatant[] }): ReactElement {
    const { campaign } = useCampaignContext();
    const { enqueueSnackbar } = useSnackbar();
    const [ mode, setMode ] = useState<LinkMode>('transfer');
    const [ sourceId, setSourceId ] = useState('');
    const [ targetIds, setTargetIds ] = useState<string[]>([]);
    const [ amount, setAmount ] = useState('');
    const [ state, setState ] = useState('');
    const [ busy, setBusy ] = useState(false);

    const sources = mode === 'state' ? combatants.filter(combatant => passableStates(combatant).length > 0) : combatants;
    const source = sources.find(combatant => combatant.id === sourceId);
    const states = passableStates(source);
    const targets = combatants.filter(combatant => mode === 'spread' || combatant.id !== source?.id);
    const chosen = targetIds.filter(id => targets.some(combatant => combatant.id === id));
    const valid = chosen.length > 0
        && (mode === 'spread' || Boolean(source))
        && (mode === 'state' ? states.includes(state as CombatState) && chosen.length === 1 : amount.trim() !== '');

    const reset = (): void => { setSourceId(''); setTargetIds([]); setAmount(''); setState(''); };

    const submit = async (): Promise<void> => {
        setBusy(true);
        try {
            const result = await campaignService.linkTransfer(campaign.id, {
                mode,
                combatantIds: chosen,
                ...(mode === 'spread' ? {} : { combatantId: source?.id }),
                ...(mode === 'state' ? { state } : { amount: amount.trim() })
            });
            (result.warnings ?? []).forEach(warning => { enqueueSnackbar(warning, { variant: 'warning' }); });
            onClose();
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao aplicar o vínculo'), { variant: 'error' });
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth TransitionProps={{ onExited: reset }}>
            <DialogTitle>Vínculos</DialogTitle>
            <DialogContent>
                <TextField select size="small" fullWidth label="O que fazer" value={mode} onChange={(event) => { setMode(event.target.value as LinkMode); reset(); }} sx={{ mb: 1.5, mt: 0.5 }}>
                    {(Object.keys(MODE_LABEL) as LinkMode[]).map(option => <MenuItem key={option} value={option}>{MODE_LABEL[option]}</MenuItem>)}
                </TextField>
                {mode !== 'spread' && (
                    <TextField select size="small" fullWidth label="De quem" value={source ? sourceId : ''} onChange={(event) => { setSourceId(event.target.value); setState(''); }} sx={{ mb: 1.5 }}>
                        {sources.length === 0 && <MenuItem disabled value="">Ninguém está em Calma, Fúria ou Divino</MenuItem>}
                        {sources.map(candidate => <MenuItem key={candidate.id} value={candidate.id}>{candidate.name}</MenuItem>)}
                    </TextField>
                )}
                {mode === 'state' ? (
                    <TextField select size="small" fullWidth label="Estado" value={states.includes(state as CombatState) ? state : ''} onChange={(event) => { setState(event.target.value); }} sx={{ mb: 1.5 }}>
                        {states.map(option => <MenuItem key={option} value={option}>{STATE_LABEL[option]}</MenuItem>)}
                    </TextField>
                ) : (
                    <TextField
                        size="small"
                        fullWidth
                        label={mode === 'spread' ? 'Dano que o vinculado sofreu' : 'LP para cada um'}
                        helperText="Número ou dado: 25, 1d6, 2d10+5"
                        value={amount}
                        onChange={(event) => { setAmount(event.target.value); }}
                        sx={{ mb: 1.5 }}
                    />
                )}
                <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>{mode === 'spread' ? 'Os outros vinculados' : 'Para quem'}</Typography>
                <FormGroup>
                    {targets.map(candidate => (
                        <FormControlLabel
                            key={candidate.id}
                            control={<Checkbox size="small" checked={chosen.includes(candidate.id)} onChange={(event) => { setTargetIds(event.target.checked ? [ ...chosen, candidate.id ] : chosen.filter(id => id !== candidate.id)); }} />}
                            label={candidate.name}
                        />
                    ))}
                </FormGroup>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
                <Button onClick={onClose} disabled={busy} color="inherit" sx={{ textTransform: 'none' }}>Cancelar</Button>
                <Button onClick={() => { void submit(); }} disabled={busy || !valid} variant="contained" sx={{ textTransform: 'none' }}>Aplicar</Button>
            </DialogActions>
        </Dialog>
    );
}
