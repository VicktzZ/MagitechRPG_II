import { Box, Chip, Typography } from '@mui/material';
import { describeNextTest, readNextTest } from '@utils/nextTest';
import { describeReductions, readReductions } from '@utils/tempReductions';
import type { ReactElement } from 'react';

/** Os buffs e debuffs da ficha, um marcador por coisa mexida (verde soma, vermelho tira); sem nenhum não desenha nada */
export default function TempReductionsNotice({ charsheet }: { charsheet: unknown }): ReactElement | null {
    const lines = [
        ...describeReductions(readReductions(charsheet)),
        ...describeNextTest(readNextTest(charsheet)).map(line => `Próximo teste: ${line}`)
    ];
    if (lines.length === 0) return null;

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }} data-testid="temp-reductions">
            <Typography sx={{ fontSize: 12, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                Buffs e debuffs
            </Typography>
            {lines.map(line => <Chip key={line} size="small" variant="outlined" color={line.includes(' +') ? 'success' : 'error'} label={line} />)}
        </Box>
    );
}
