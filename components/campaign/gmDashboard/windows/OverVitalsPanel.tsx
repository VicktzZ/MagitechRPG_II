'use client';

import { Box, Button, TextField, Typography } from '@mui/material';
import { MAX_VITAL_DELTA, OVER_VITAL_LABEL, type VitalDeltas, type VitalKey } from '@utils/vitals';
import { useState, type ReactElement } from 'react';
import type { VitalRow } from './VitalsPanel';

interface OverVitalsPanelProps {
    charsheetName: string;
    /** As mesmas barras do painel de pontos vitais: dizem o que há acima do máximo agora */
    rows: VitalRow[];
    /** Define quanto cada ponto vital fica acima do máximo (0 tira) */
    onSet: (over: VitalDeltas) => void;
}

/**
 * Sobrecura, Sobremana e Sobrescudo: o mestre escreve quanto o ponto vital fica acima do máximo e define. Só o campo mexido é enviado;
 * os outros seguem mostrando o que a ficha tem agora.
 */
export default function OverVitalsPanel({ charsheetName, rows, onSet }: OverVitalsPanelProps): ReactElement {
    const [ drafts, setDrafts ] = useState<Partial<Record<VitalKey, string>>>({});

    const typed = Object.entries(drafts) as Array<[ VitalKey, string ]>;
    const canApply = typed.length > 0 && typed.every(([ , text ]) => /^\d+$/.test(text) && Number(text) <= MAX_VITAL_DELTA);

    const apply = (): void => {
        if (!canApply) return;
        onSet(Object.fromEntries(typed.map(([ key, text ]) => [ key, Number(text) ])) as VitalDeltas);
        setDrafts({});
    };

    return (
        <Box component="form" onSubmit={event => { event.preventDefault(); apply(); }}>
            <Typography component="h3" sx={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
                Temporários
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                Pontos acima do máximo (quem está ferido é completado antes). 0 tira.
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))', gap: 1 }}>
                {rows.map(row => (
                    <TextField
                        key={row.key}
                        size="small"
                        label={OVER_VITAL_LABEL[row.key]}
                        value={drafts[row.key] ?? String(Math.max(0, row.value - row.max))}
                        onChange={event => { const { value } = event.target; setDrafts(previous => ({ ...previous, [row.key]: value })); }}
                        inputProps={{ inputMode: 'numeric', maxLength: 4, 'aria-label': `${OVER_VITAL_LABEL[row.key]} de ${charsheetName}` }}
                    />
                ))}
            </Box>
            <Button type="submit" size="small" variant="outlined" disabled={!canApply} sx={{ mt: 1 }}>
                Definir
            </Button>
        </Box>
    );
}
