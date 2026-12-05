'use client';

import { d20Pool } from '@utils/d20Rule';
import { 
    Box, 
    Grid, 
    Typography, 
    useMediaQuery, 
    useTheme, 
    Paper,
    Chip,
    Tooltip,
    ButtonBase,
    alpha
} from '@mui/material';
import { useState, type ReactElement, useCallback } from 'react';
import DiceRollModal from '@components/misc/DiceRollModal';
import { useFormContext } from 'react-hook-form';
import { Casino, Edit, TrendingUp } from '@mui/icons-material';
import type { Attributes, Expertise as ExpertiseType, Expertises } from '@models';
import type { Charsheet } from '@models/entities';
import { color as colorToken } from '@themes/tokens';
import { classColor } from '@constants';
import { sheetExpertisePenalty } from '@utils/combat/sheetOverweight';
import { charsheetService } from '@services';

/** "+3", "+0" e "-2": o sinal vem do número (valor negativo de traço negativo não vira "+-2") */
const signedValue = (value: number): string => (value < 0 ? String(value) : `+${value}`);

interface ExpertiseProps {
    name: keyof Expertises | string;
    expertise: ExpertiseType;
    diceQuantity: number;
    disabled: boolean;
    edit?: {
        isEditing: boolean;
        value: number;
    };
    onClick?: (value: number) => void;
    customLabel?: string;
    maxValue?: number;
    /** Rótulo legível do atributo vinculado (sistemas customizados: abreviação em vez da key) */
    attributeLabel?: string;
    /** Influência do atributo vinculado calculada pelo sistema customizado */
    customInfluence?: { extraDice: number; bonus: number };
}

export default function Expertise({
    name,
    expertise,
    disabled,
    edit,
    onClick,
    customLabel,
    maxValue = 15,
    attributeLabel,
    customInfluence
}: ExpertiseProps): ReactElement {
    const theme = useTheme();
    const matches = useMediaQuery(theme.breakpoints.down('md'));
    const [ open, setOpen ] = useState<boolean>(false);
    /** Buff ou debuff que o mestre deixou para o próximo teste, pego ao abrir esta rolagem */
    const [ nextBonus, setNextBonus ] = useState(0);
    const { getValues } = useFormContext<Charsheet>();

    const determinateColor = useCallback((): string => {
        if (expertise.value < 0) {
            return colorToken.danger // Valores negativos em vermelho
        } else if (expertise.value < 2) {
            return colorToken.inkMuted
        } else if (expertise.value < 5) {
            return colorToken.success
        } else if (expertise.value < 7) {
            return colorToken.cyan
        } else if (expertise.value < 9) {
            return classColor.Bruxo
        } else {
            return colorToken.amber
        }
    }, [ expertise.value ]);

    const getProficiencyLevel = useCallback((): string => {
        if (expertise.value < 2) return 'Destreinado'
        if (expertise.value < 5) return 'Treinado'
        if (expertise.value < 7) return 'Competente'
        if (expertise.value < 9) return 'Experiente'
        return 'Especialista'
    }, [ expertise.value ]);

    const handleClick = useCallback((): void => {
        if (!edit?.isEditing) {
            // A página da ficha pode estar velha: pergunta sempre ao servidor (ficha em criação não tem id e não pede nada)
            void charsheetService.claimNextTest(getValues(), String(name), true).then(amount => { setNextBonus(amount); setOpen(true); });
        } else if (onClick) {
            const newValue = expertise.value + edit.value;
            // Permite incrementar pontos em perícias negativas e respeita os limites máximos
            if (edit.value > 0 && expertise.value < 0) {
                onClick(newValue);
            } else if (getValues().id ? newValue >= 0 && newValue <= maxValue : newValue >= 0 && newValue <= Math.min(maxValue, 3)) {
                onClick(newValue);
            }
        }
    }, [ edit, expertise.value, onClick, getValues, name ]);

    const getEditPreview = useCallback((): number => {
        if (!edit?.isEditing) return expertise.value;
        const newValue = expertise.value + edit.value;
        return Math.max(0, Math.min(maxValue, newValue));
    }, [ edit, expertise.value ]);

    const isEditing = edit?.isEditing ?? false;
    const previewValue = getEditPreview();
    const color = determinateColor();
    const proficiencyLevel = getProficiencyLevel();
    const attr: keyof Attributes = expertise.defaultAttribute;
    const attrModifier = customInfluence ? 0 : (getValues().mods?.attributes?.[attr] || 0);

    // Determinar se é vantagem, desvantagem ou normal
    // Sistemas customizados: influência configurada no atributo (vantagem/soma)
    const isAdvantage = customInfluence ? customInfluence.extraDice > 0 : attrModifier > 0;
    const isDisadvantage = customInfluence ? false : attrModifier < 0;

    // Quantidade de dados:
    // - Custom: 1 + dados extras da influência do atributo
    // - Magitech (regra única de d20, `utils/d20Rule.ts`): -1: Desvantagem (2 dados, vale o menor), 0: Normal (1 dado), +N: Vantagem (N+1 dados)
    const diceQuantity = customInfluence
        ? 1 + customInfluence.extraDice
        : d20Pool(attrModifier).dice;

    // Sobrepeso (condição do inventário): −1 no modificador para cada kg acima da capacidade, nas perícias de DES e VIG. Não vale no sistema customizado.
    const overweightPenalty = customInfluence ? 0 : sheetExpertisePenalty(getValues(), expertise.defaultAttribute);

    return (
        <>
            <Grid
                item
                xs={6}
                sm={4}
                md={3}
                lg={2}
                key={name}
            >
                <Tooltip 
                    title={
                        <Box>
                            <Typography variant="subtitle2" fontWeight="bold">
                                {customLabel || (typeof name === 'string' ? name : String(name))}
                            </Typography>
                            <Typography variant="body2">
                                Nível: {proficiencyLevel}
                            </Typography>
                            <Typography variant="body2">
                                Valor: {expertise.value}
                            </Typography>
                            <Typography variant="body2">
                                Atributo: {attributeLabel ?? expertise.defaultAttribute?.toUpperCase() ?? 'Nenhum'}
                            </Typography>
                            {customInfluence && customInfluence.bonus > 0 && (
                                <Typography variant="body2" color="success.main">
                                    Bônus do atributo: +{customInfluence.bonus}
                                </Typography>
                            )}
                            {overweightPenalty < 0 && (
                                <Typography variant="body2" color="warning.main">
                                    Sobrepeso: {overweightPenalty} no modificador
                                </Typography>
                            )}
                            {customInfluence && customInfluence.extraDice > 0 && (
                                <Typography variant="body2" color="info.main">
                                    Vantagem: {1 + customInfluence.extraDice} dados
                                </Typography>
                            )}
                            {isEditing && (
                                <Typography variant="body2" color="warning.main">
                                    Novo valor: {previewValue}
                                </Typography>
                            )}
                            <Typography variant="caption" color="text.secondary" mt={1}>
                                {isEditing ? 'Clique para aplicar' : 'Clique para rolar dados'}
                            </Typography>
                        </Box>
                    }
                    placement="top"
                    arrow
                >
                    <ButtonBase
                        onClick={handleClick}
                        disabled={disabled}
                        sx={{
                            width: '100%',
                            height: matches ? '140px' : '180px',
                            borderRadius: 2
                        }}
                    >
                        <Paper
                            elevation={0}
                            sx={{
                                width: '100%',
                                height: '100%',
                                p: matches ? 1.5 : 2,
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                border: `2px solid ${isEditing ? theme.palette.warning.main : alpha(color, 0.3)}`,
                                borderRadius: 2,
                                bgcolor: isEditing 
                                    ? alpha(theme.palette.warning.main, 0.05)
                                    : alpha(color, 0.05),
                                position: 'relative',
                                overflow: 'hidden',
                                transition: 'border-color 120ms',
                                ...(!isEditing && { '&:hover': { borderColor: colorToken.borderStrong } }),
                                '&::before': {
                                    content: '""',
                                    position: 'absolute',
                                    top: 0,
                                    left: 0,
                                    right: 0,
                                    height: '4px',
                                    bgcolor: color
                                }
                            }}
                        >
                            {/* Ícone de edição */}
                            {isEditing && (
                                <Box
                                    sx={{
                                        position: 'absolute',
                                        top: 10,
                                        right: 10,
                                        zIndex: 1
                                    }}
                                >
                                    <Edit
                                        sx={{
                                            fontSize: '1.2rem',
                                            color: theme.palette.warning.main
                                        }}
                                    />
                                </Box>
                            )}

                            {/* Valor da perícia */}
                            <Box 
                                display='flex' 
                                alignItems='center' 
                                justifyContent='center'
                                sx={{
                                    minHeight: matches ? '45px' : '50px',
                                    width: '100%',
                                    mt: 1
                                }}
                            >
                                <Box 
                                    display='flex' 
                                    alignItems='center' 
                                    gap={0.5}
                                    sx={{
                                        fontSize: matches ? '1.8rem' : '2.2rem',
                                        fontWeight: 'bold',
                                        color
                                    }}
                                >
                                    <Typography 
                                        fontSize='inherit' 
                                        fontFamily='D20'
                                        aria-hidden='true'
                                        sx={{ 
                                            transform: 'rotate(-15deg)',
                                            display: 'inline-block',
                                            marginRight: '6px'
                                        }}
                                    >
                                        -
                                    </Typography>
                                    <Typography fontSize='inherit' fontWeight='inherit'>
                                        {signedValue(isEditing ? previewValue : expertise.value)}
                                    </Typography>
                                </Box>
                            </Box>

                            {/* Nome da perícia */}
                            <Box sx={{ 
                                width: '100%', 
                                textAlign: 'center',
                                px: 1,
                                py: 1
                            }}>
                                <Typography 
                                    variant={matches ? 'body2' : 'body1'}
                                    fontWeight='bold'
                                    color={color}
                                    sx={{
                                        lineHeight: 1.3,
                                        display: '-webkit-box',
                                        WebkitLineClamp: 2,
                                        WebkitBoxOrient: 'vertical',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        wordBreak: 'break-word',
                                        minHeight: matches ? '32px' : '40px'
                                    }}
                                >
                                    {customLabel || (typeof name === 'string' ? name : String(name))}
                                </Typography>
                            </Box>

                            {/* Chip de nível */}
                            <Box sx={{ width: '100%', px: 1, pb: 1 }}>
                                <Chip
                                    label={proficiencyLevel}
                                    size="small"
                                    icon={
                                        expertise.value >= 7 ? <TrendingUp sx={{ fontSize: '1rem' }} /> : 
                                            expertise.value >= 2 ? <Casino sx={{ fontSize: '1rem' }} /> : undefined
                                    }
                                    sx={{
                                        width: '100%',
                                        height: matches ? '22px' : '24px',
                                        fontSize: matches ? '0.65rem' : '0.75rem',
                                        fontWeight: 'bold',
                                        backgroundColor: alpha(color, 0.2),
                                        color,
                                        border: `1px solid ${alpha(color, 0.3)}`,
                                        '& .MuiChip-icon': {
                                            color,
                                            marginLeft: '4px'
                                        }
                                    }}
                                />
                            </Box>

                            {/* Indicador de mudança de valor */}
                            {isEditing && edit?.value !== 0 && (
                                <Box
                                    sx={{
                                        position: 'absolute',
                                        bottom: 6,
                                        right: 6,
                                        bgcolor: (edit?.value ?? 0) > 0 ? 'success.main' : 'error.main',
                                        color: (edit?.value ?? 0) > 0 ? 'success.contrastText' : 'error.contrastText',
                                        borderRadius: '50%',
                                        width: '24px',
                                        height: '24px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '0.8rem',
                                        fontWeight: 'bold',
                                        boxShadow: theme.shadows[2]
                                    }}
                                >
                                    {(edit?.value ?? 0) > 0 ? '+' : ''}{edit?.value ?? 0}
                                </Box>
                            )}
                        </Paper>
                    </ButtonBase>
                </Tooltip>
            </Grid>

            {/* Modal de rolagem de dados */}
            {open && (
                <DiceRollModal
                    open={open}
                    onClose={() => setOpen(false)}
                    bonus={[
                        expertise.value,
                        ...(customInfluence && customInfluence.bonus > 0 ? [ customInfluence.bonus ] : []),
                        ...(overweightPenalty < 0 ? [ overweightPenalty ] : []),
                        ...(nextBonus ? [ nextBonus ] : [])
                    ]}
                    isDisadvantage={isDisadvantage}
                    isAdvantage={isAdvantage}
                    visibleBaseAttribute
                    visibleDices
                    roll={{
                        name: customLabel ?? name,
                        dice: 20,
                        attribute: (attributeLabel ?? expertise.defaultAttribute) as any,
                        quantity: diceQuantity
                    }}
                />
            )}
        </>
    )
}