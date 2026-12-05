'use client';

import type { CharsheetDTO } from '@models/dtos';
import DeleteIcon from '@mui/icons-material/Delete';
import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, TextField, Typography } from '@mui/material';
import { charsheetService } from '@services';
import { errorMessage } from '@utils/errors';
import { readNextTest } from '@utils/nextTest';
import { readReductions, REDUCIBLE_STATS, type ReducibleStat, type TempReductions } from '@utils/tempReductions';
import { enqueueSnackbar } from 'notistack';
import { useState, type ReactElement } from 'react';

/** O campo mostra o modificador (+ soma, − tira); a ficha guarda quanto está tirado, o sinal oposto. Vazio vale 0 */
const toAmount = (text: string): number => 0 - Math.min(9999, Math.max(-9999, Math.trunc(Number(text) || 0)));
const toText = (amount: number | undefined): string => (amount ? String(-amount) : '');

/** Os campos do modo "Próximo teste": o sinal é o que o mestre vê (e o que a ficha guarda) */
const toBonus = (text: string): number => Math.min(9999, Math.max(-9999, Math.trunc(Number(text) || 0)));

/**
 * O mestre aplica buffs e debuffs numa ficha. Os campos mostram o modificador **total** de cada coisa (+ aumenta, − reduz); zerar desfaz.
 * Monte só enquanto estiver aberto, para os campos partirem do que a ficha tem agora.
 */
export default function TempReductionsDialog({ charsheet, onClose }: { charsheet: Required<CharsheetDTO>; onClose: () => void }): ReactElement {
    const [ current ] = useState(() => readReductions(charsheet));
    const [ stats, setStats ] = useState<Record<ReducibleStat, string>>(() => ({
        maxLp: toText(current.maxLp), maxMp: toText(current.maxMp), maxAp: toText(current.maxAp)
    }));
    const [ expertises, setExpertises ] = useState<Record<string, string>>(() =>
        Object.fromEntries(Object.entries(current.expertises ?? {}).map(([ name, amount ]) => [ name, toText(amount) ]))
    );
    const [ saving, setSaving ] = useState(false);
    const [ waiting ] = useState(() => readNextTest(charsheet));
    const [ nextOnly, setNextOnly ] = useState(false);
    const [ nextAll, setNextAll ] = useState(() => String(waiting.all ?? ''));
    const [ nextExpertises, setNextExpertises ] = useState<Record<string, string>>(() =>
        Object.fromEntries(Object.entries(waiting.expertises ?? {}).map(([ name, amount ]) => [ name, String(amount) ]))
    );

    const shownExpertises = nextOnly ? nextExpertises : expertises;
    const setShownExpertises = nextOnly ? setNextExpertises : setExpertises;

    const available = Object.keys(charsheet.expertises ?? {}).filter(name => !(name in shownExpertises)).sort((a, b) => a.localeCompare(b, 'pt-BR'));

    const send = async (request: () => Promise<unknown>, message: string): Promise<void> => {
        setSaving(true);
        try {
            await request();
            enqueueSnackbar(message, { variant: 'success' });
            onClose();
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao aplicar o buff ou debuff'), { variant: 'error' });
            setSaving(false);
        }
    };

    /** Todas as perícias que estavam ou estão na lista; a que saiu da lista vai com 0 (devolve) */
    const expertiseRequest = (amountOf: (name: string) => number): Record<string, number> => {
        const names = new Set([ ...Object.keys(current.expertises ?? {}), ...Object.keys(expertises) ]);
        return Object.fromEntries([ ...names ].map(name => [ name, amountOf(name) ]));
    };

    const apply = async (): Promise<void> => {
        if (nextOnly) {
            const nextTest = { all: toBonus(nextAll), expertises: Object.fromEntries(Object.entries(nextExpertises).map(([ name, text ]) => [ name, toBonus(text) ])) };
            await send(async () => await charsheetService.setNextTest(charsheet.id, nextTest), `Próximo teste de ${charsheet.name} atualizado`);
            return;
        }
        const wanted: TempReductions = {
            maxLp: toAmount(stats.maxLp),
            maxMp: toAmount(stats.maxMp),
            maxAp: toAmount(stats.maxAp),
            expertises: expertiseRequest(name => toAmount(expertises[name] ?? ''))
        };
        await send(async () => await charsheetService.setReductions(charsheet.id, wanted), `Buffs e debuffs de ${charsheet.name} atualizados`);
    };

    const restoreAll = async (): Promise<void> => {
        await send(async () => {
            await charsheetService.setNextTest(charsheet.id, {});
            await charsheetService.setReductions(charsheet.id, { maxLp: 0, maxMp: 0, maxAp: 0, expertises: expertiseRequest(() => 0) });
        }, `Buffs e debuffs de ${charsheet.name} removidos`);
    };

    return (
        <Dialog open onClose={onClose} fullWidth maxWidth="xs">
            <DialogTitle>Buff ou Debuff: {charsheet.name}</DialogTitle>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Typography variant="body2" color="text.secondary">
                    {nextOnly
                        ? 'Positivo é buff (+5), negativo é debuff (-5). Soma só no próximo teste que o jogador rolar (de qualquer um ou da perícia) e some.'
                        : 'Digite o modificador total: positivo é buff (+5), negativo é debuff (-5). Vale até você zerar o campo. Aumentar o máximo não cura LP nem MP.'}
                </Typography>

                <FormControlLabel
                    control={<Checkbox checked={nextOnly} onChange={(event) => { setNextOnly(event.target.checked); }} />}
                    label="Próximo teste"
                />

                {nextOnly && (
                    <TextField
                        size="small"
                        type="number"
                        label="Qualquer teste"
                        inputProps={{ min: -9999, max: 9999 }}
                        value={nextAll}
                        onChange={(event) => { setNextAll(event.target.value); }}
                    />
                )}

                {!nextOnly && <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1, pt: 0.5 }}>
                    {REDUCIBLE_STATS.map(({ key, label }) => (
                        <TextField
                            key={key}
                            size="small"
                            type="number"
                            label={label}
                            inputProps={{ min: -9999, max: 9999 }}
                            value={stats[key]}
                            onChange={(event) => { const { value } = event.target; setStats(previous => ({ ...previous, [key]: value })); }}
                        />
                    ))}
                </Box>}

                {Object.entries(shownExpertises).map(([ name, amount ]) => (
                    <Box key={name} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <TextField
                            size="small"
                            type="number"
                            fullWidth
                            label={name}
                            inputProps={{ min: -9999, max: 9999 }}
                            value={amount}
                            onChange={(event) => { const { value } = event.target; setShownExpertises(previous => ({ ...previous, [name]: value })); }}
                        />
                        <IconButton
                            size="small"
                            aria-label={`Tirar o ajuste de ${name}`}
                            onClick={() => { setShownExpertises(previous => Object.fromEntries(Object.entries(previous).filter(([ other ]) => other !== name))); }}
                        >
                            <DeleteIcon fontSize="small" />
                        </IconButton>
                    </Box>
                ))}

                <TextField
                    select
                    size="small"
                    label="Ajustar uma perícia"
                    value=""
                    onChange={(event) => { const name = event.target.value; setShownExpertises(previous => ({ ...previous, [name]: '' })); }}
                >
                    {available.map(name => <MenuItem key={name} value={name}>{name}</MenuItem>)}
                </TextField>
            </DialogContent>
            <DialogActions>
                <Button color="warning" disabled={saving} onClick={() => { void restoreAll(); }} sx={{ mr: 'auto' }}>Desfazer tudo</Button>
                <Button onClick={onClose}>Cancelar</Button>
                <Button variant="contained" disabled={saving} onClick={() => { void apply(); }}>Aplicar</Button>
            </DialogActions>
        </Dialog>
    );
}
