'use client';

import { useCampaignContext, useCampaignCurrentCharsheetContext } from '@contexts';
import { canConsumeCustomBars } from '@utils/customBarsConsumption';
import { color as tokenColor } from '@themes/tokens'
import { Add, Remove } from '@mui/icons-material';
import {
    alpha,
    Box,
    Chip,
    getContrastRatio,
    IconButton,
    LinearProgress,
    TextField,
    Tooltip,
    Typography
} from '@mui/material';
import { useEffect, useState, type ReactElement } from 'react';
import type { CustomResource, RPGSystem } from '@models/entities';
import { getActiveResolvedThreshold, resolveThresholds } from '@utils/resourceThresholds';

/** Texto legível sobre uma cor de faixa escolhida pelo mestre: o que contrasta mais, tinta clara ou escura */
function textOn(background: string): string {
    return getContrastRatio(background, tokenColor.ink) >= getContrastRatio(background, tokenColor.canvas)
        ? tokenColor.ink
        : tokenColor.canvas;
}

export default function CampaignCustomResources(): ReactElement | null {
    const { charsheet, updateCharsheet } = useCampaignCurrentCharsheetContext();
    const { campaign } = useCampaignContext();
    const [ resourceDefs, setResourceDefs ] = useState<CustomResource[]>([]);
    // O mestre pode desativar o consumo (por personagem): valor e barra seguem à vista, os controles travam
    const canConsume = canConsumeCustomBars(campaign, charsheet?.id);

    useEffect(() => {
        if (!charsheet?.systemId) return;
        fetch(`/api/rpg-system/${charsheet.systemId}`)
            .then(async res => await res.json())
            .then((data: RPGSystem) => {
                if (data.customResources && data.customResources.length > 0) {
                    setResourceDefs(data.customResources);
                    const current: Record<string, number> = { ...(charsheet.customResources ?? {}) };
                    let changed = false;
                    data.customResources.forEach(r => {
                        if (current[r.key] === undefined) {
                            current[r.key] = r.defaultValue ?? r.max;
                            changed = true;
                        }
                    });
                    if (changed) updateCharsheet({ customResources: current });
                }
            })
            .catch(err => console.error('Erro ao carregar recursos do sistema:', err));
    }, [ charsheet?.systemId ]);

    const personalMaxOf = (def: CustomResource): number =>
        (charsheet?.customResourceMaxes )?.[def.key] ?? def.max;

    const handleChange = (key: string, rawValue: number, def: CustomResource) => {
        if (!canConsume) return;
        const maxVal = personalMaxOf(def);
        const clamped = Math.max(def.min, Math.min(maxVal, isNaN(rawValue) ? def.min : rawValue));
        const updated: Record<string, number> = { ...(charsheet?.customResources ?? {}), [key]: clamped };
        updateCharsheet({ customResources: updated });
    };

    if (!charsheet?.systemId || resourceDefs.length === 0) return null;

    const resources: Record<string, number> = charsheet.customResources ?? {};

    return (
        <Box>
            {!canConsume && (
                <Typography variant="body2" color="text.secondary" mb={1.5}>
                    O mestre desativou o consumo das barras personalizadas: o valor aparece, mas não dá para gastar nem recuperar.
                </Typography>
            )}
            <Box display="flex" flexDirection="column" gap={2.5}>
                {resourceDefs.map(def => {
                    const personalMax = personalMaxOf(def);
                    const value = resources[def.key] ?? def.defaultValue ?? personalMax;
                    const range = personalMax - def.min;
                    const pct = range > 0 ? ((value - def.min) / range) * 100 : 0;
                    const resolvedThresholds = resolveThresholds(def, personalMax);
                    const activeThreshold = getActiveResolvedThreshold(def, value, personalMax);
                    const barColor = activeThreshold?.color ?? def.color ?? tokenColor.amber;

                    return (
                        <Box key={def.key}>
                            {/* Header row */}
                            <Box
                                display="flex"
                                justifyContent="space-between"
                                alignItems="center"
                                flexWrap="wrap"
                                gap={1}
                                mb={1}
                            >
                                <Box display="flex" alignItems="center" gap={1}>
                                    <Typography fontWeight="bold" variant="subtitle1">
                                        {def.name}
                                    </Typography>
                                    {def.abbreviation && (
                                        <Chip
                                            label={def.abbreviation}
                                            size="small"
                                            variant="outlined"
                                            sx={{
                                                fontSize: '0.75rem',
                                                height: 20,
                                                borderColor: barColor,
                                                color: barColor
                                            }}
                                        />
                                    )}
                                    {activeThreshold && (
                                        <Chip
                                            label={activeThreshold.label}
                                            size="small"
                                            sx={{
                                                bgcolor: activeThreshold.color,
                                                color: textOn(activeThreshold.color),
                                                fontWeight: 'bold',
                                                fontSize: '0.75rem',
                                                height: 20
                                            }}
                                        />
                                    )}
                                </Box>

                                {/* ± controls */}
                                <Box display="flex" alignItems="center" gap={0.5}>
                                    <IconButton
                                        size="small"
                                        disabled={!canConsume}
                                        aria-label={`Diminuir ${def.name}`}
                                        onClick={() => handleChange(def.key, value - 1, def)}
                                        sx={{ width: 28, height: 28 }}
                                    >
                                        <Remove fontSize="small" />
                                    </IconButton>
                                    <TextField
                                        size="small"
                                        type="number"
                                        disabled={!canConsume}
                                        value={value}
                                        onChange={e => handleChange(def.key, parseInt(e.target.value), def)}
                                        inputProps={{
                                            min: def.min,
                                            max: personalMax,
                                            style: { textAlign: 'center', padding: '4px 0', width: '52px' }
                                        }}
                                        sx={{ '& .MuiOutlinedInput-root': { borderRadius: 1 } }}
                                    />
                                    <Typography variant="body2" color="text.secondary">
                                        / {personalMax}{def.type === 'percentage' ? '%' : ''}
                                    </Typography>
                                    <IconButton
                                        size="small"
                                        disabled={!canConsume}
                                        aria-label={`Aumentar ${def.name}`}
                                        onClick={() => handleChange(def.key, value + 1, def)}
                                        sx={{ width: 28, height: 28 }}
                                    >
                                        <Add fontSize="small" />
                                    </IconButton>
                                </Box>
                            </Box>

                            {/* Progress bar with threshold tick marks */}
                            <Box position="relative">
                                <LinearProgress
                                    variant="determinate"
                                    value={Math.max(0, Math.min(100, pct))}
                                    sx={{
                                        height: 14,
                                        borderRadius: 7,
                                        bgcolor: 'action.disabledBackground',
                                        '& .MuiLinearProgress-bar': {
                                            bgcolor: barColor,
                                            borderRadius: 7,
                                            transition: 'width 0.3s ease, background-color 0.3s ease'
                                        }
                                    }}
                                />
                                {resolvedThresholds.map(t => {
                                    const tPct = range > 0 ? ((t.value - def.min) / range) * 100 : 0;
                                    return (
                                        <Tooltip key={`${t.label}-${t.value}`} title={`${t.label}: ${t.value}`} arrow>
                                            <Box
                                                position="absolute"
                                                top={0}
                                                left={`${tPct}%`}
                                                sx={{
                                                    width: 3,
                                                    height: 14,
                                                    bgcolor: alpha(t.color, 0.9),
                                                    transform: 'translateX(-50%)',
                                                    cursor: 'help',
                                                    borderRadius: 1,
                                                    zIndex: 1
                                                }}
                                            />
                                        </Tooltip>
                                    );
                                })}
                            </Box>

                            {/* Threshold value labels below bar */}
                            {resolvedThresholds.length > 0 && (
                                <Box position="relative" height={18} mt={0.5}>
                                    {resolvedThresholds.map(t => {
                                        const tPct = range > 0 ? ((t.value - def.min) / range) * 100 : 0;
                                        return (
                                            <Typography
                                                key={`${t.label}-${t.value}`}
                                                variant="caption"
                                                position="absolute"
                                                left={`${tPct}%`}
                                                sx={{
                                                    transform: 'translateX(-50%)',
                                                    color: t.color,
                                                    fontWeight: activeThreshold?.value === t.value ? 'bold' : 'normal',
                                                    fontSize: '0.75rem',
                                                    lineHeight: 1,
                                                    whiteSpace: 'nowrap',
                                                    userSelect: 'none'
                                                }}
                                            >
                                                {t.value}
                                            </Typography>
                                        );
                                    })}
                                </Box>
                            )}
                        </Box>
                    );
                })}
            </Box>
        </Box>
    );
}
