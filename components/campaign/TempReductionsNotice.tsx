import { Box, Chip, Typography } from '@mui/material';
import { describeReductions, readReductions } from '@utils/tempReductions';
import type { ReactElement } from 'react';

/** As reduções temporárias da ficha, um marcador por coisa reduzida; sem nenhuma não desenha nada */
export default function TempReductionsNotice({ charsheet }: { charsheet: unknown }): ReactElement | null {
    const lines = describeReductions(readReductions(charsheet));
    if (lines.length === 0) return null;

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }} data-testid="temp-reductions">
            <Typography sx={{ fontSize: 12, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                Reduções temporárias
            </Typography>
            {lines.map(line => <Chip key={line} size="small" variant="outlined" color="error" label={line} />)}
        </Box>
    );
}
