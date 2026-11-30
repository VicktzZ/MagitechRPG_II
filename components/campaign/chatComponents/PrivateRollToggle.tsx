'use client';

import { memo } from 'react';
import { Box, FormControlLabel, Switch, Typography } from '@mui/material';
import { Lock } from '@mui/icons-material';
import { color } from '@themes/tokens';

interface PrivateRollToggleProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
}

/** Chave do mestre: ligada, toda rolagem dele sai privada. Fica junto do campo de texto para o estado estar sempre à vista */
function PrivateRollToggle({ checked, onChange }: PrivateRollToggleProps) {
    return (
        <Box
            sx={{
                px: 2,
                py: 0.5,
                borderTop: '1px solid',
                borderColor: checked ? color.amberLine : 'divider',
                bgcolor: checked ? color.amberSubtle : 'background.paper'
            }}
        >
            <FormControlLabel
                control={<Switch size="small" checked={checked} onChange={(_, value) => onChange(value)} />}
                label={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, ml: 0.5 }}>
                        {checked && <Lock sx={{ fontSize: '1rem' }} />}
                        <Typography variant="body2" sx={{ fontWeight: checked ? 600 : 400 }}>
                            Rolar em privado
                        </Typography>
                    </Box>
                }
            />
            {checked && (
                <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
                    Só o mestre vê as rolagens. Texto comum e iniciativa continuam públicos.
                </Typography>
            )}
        </Box>
    );
}

export default memo(PrivateRollToggle);
