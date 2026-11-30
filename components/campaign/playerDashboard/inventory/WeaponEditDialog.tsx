'use client'

import { fitsItem, validateAccessories, WEAPON_ACCESSORIES } from '@utils/accessories'
import { SWITCH_ELEMENTS } from '@utils/accessories/shopStock'
import DeleteIcon from '@mui/icons-material/Delete'
import {
    Autocomplete,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    MenuItem,
    TextField,
    Typography
} from '@mui/material'
import { font } from '@themes/tokens'
import {
    accessoriesOf,
    baseStatsOf,
    catalogMod,
    composeWeapon,
    isDamageTerm,
    type AccessoryMod,
    type WeaponBaseStats
} from '@utils/weaponEdit'
import { useState, type ReactElement } from 'react'

interface WeaponEditDialogProps {
    weapon: Record<string, any>
    onClose: () => void
    onSave: (next: Record<string, any>) => Promise<void>
}

/** Editar a arma e os acessórios dela. Os campos de cima são os valores originais; a prévia mostra a arma com os acessórios */
export default function WeaponEditDialog({ weapon, onClose, onSave }: WeaponEditDialogProps): ReactElement {
    const [name, setName] = useState<string>(String(weapon['name'] ?? ''))
    const [base, setBase] = useState<WeaponBaseStats>(() => baseStatsOf(weapon))
    const [mods, setMods] = useState<AccessoryMod[]>(() => accessoriesOf(weapon))
    const [saving, setSaving] = useState(false)

    // a arma original (sem o que os acessórios trocaram) decide onde cada um cabe
    const original: Record<string, any> = { ...weapon, ...base.traits }
    const options = WEAPON_ACCESSORIES.filter(def => fitsItem('weapon', def, original)).map(def => def.name)
    const slotError = validateAccessories(
        'weapon',
        mods.filter(mod => mod.auto).map(mod => mod.name),
        original
    )

    const next = composeWeapon({ ...weapon, name: name.trim() }, base, mods)
    const invalid =
        !name.trim() || Boolean(slotError) || mods.some(mod => !mod.name.trim() || !isDamageTerm(mod.damage ?? ''))
    /** Nome do catálogo liga as regras dele; outro nome continua manual */
    const renameMod = (index: number, value: string): void => {
        setMods(current =>
            current.map((mod, position) => {
                if (position !== index || mod.name === value) return mod
                const fromCatalog = catalogMod(original, value, mod.element ?? SWITCH_ELEMENTS[0])
                if (fromCatalog) return fromCatalog
                return mod.auto ? { name: value } : { ...mod, name: value }
            })
        )
    }
    const patchBase = (change: Partial<WeaponBaseStats>): void => {
        setBase(current => ({ ...current, ...change }))
    }
    const patchMod = (index: number, change: Partial<AccessoryMod>): void => {
        setMods(current => current.map((mod, position) => (position === index ? { ...mod, ...change } : mod)))
    }

    const text = (
        label: string,
        value: string,
        onChange: (value: string) => void,
        extra: object = {}
    ): ReactElement => (
        <TextField
            size="small"
            label={label}
            value={value}
            onChange={event => {
                onChange(event.target.value)
            }}
            {...extra}
        />
    )
    const amount = (
        label: string,
        value: number | undefined,
        onChange: (value: number) => void,
        extra: object = {}
    ): ReactElement => (
        <TextField
            size="small"
            type="number"
            label={label}
            value={value ?? ''}
            onChange={event => {
                onChange(Number(event.target.value) || 0)
            }}
            {...extra}
        />
    )
    const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 1.5 }

    return (
        <Dialog open onClose={onClose} fullWidth maxWidth="sm">
            <DialogTitle>Editar arma</DialogTitle>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Box sx={{ ...grid, pt: 1 }}>
                    {text('Nome', name, setName)}
                    {text('Dano', base.damage, damage => {
                        patchBase({ damage })
                    })}
                    {text('Dano crítico', base.critDamage, critDamage => {
                        patchBase({ critDamage })
                    })}
                    {amount(
                        'Margem de crítico',
                        base.critMargin,
                        critMargin => {
                            patchBase({ critMargin })
                        },
                        { inputProps: { min: 2, max: 20 } }
                    )}
                    {amount('Bônus no acerto', base.hitBonus, hitBonus => {
                        patchBase({ hitBonus })
                    })}
                    {amount(
                        'Peso (kg)',
                        base.weight,
                        weight => {
                            patchBase({ weight })
                        },
                        { inputProps: { min: 0, step: 0.1 } }
                    )}
                </Box>
                {text(
                    'Descrição',
                    base.description,
                    description => {
                        patchBase({ description })
                    },
                    { multiline: true, minRows: 2 }
                )}

                <Typography variant="subtitle2">Acessórios</Typography>
                {mods.map((mod, index) => (
                    <Box
                        key={index}
                        sx={{
                            border: '1px solid',
                            borderColor: 'divider',
                            borderRadius: 2,
                            p: 1.5,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 1.5
                        }}
                    >
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                            <Autocomplete
                                freeSolo
                                size="small"
                                sx={{ flex: 1 }}
                                options={options}
                                inputValue={mod.name}
                                onInputChange={(_, value) => {
                                    renameMod(index, value)
                                }}
                                renderInput={params => <TextField {...params} label="Acessório" />}
                            />
                            <IconButton
                                size="small"
                                aria-label={`Tirar o acessório ${mod.name}`}
                                onClick={() => {
                                    setMods(current => current.filter((_, position) => position !== index))
                                }}
                            >
                                <DeleteIcon fontSize="small" />
                            </IconButton>
                        </Box>
                        {mod.auto && (
                            <Typography variant="body2" color="text.secondary">
                                {mod.note}
                            </Typography>
                        )}
                        {mod.auto && mod.element && (
                            <TextField
                                select
                                size="small"
                                label="Elemento"
                                value={mod.element}
                                onChange={event => {
                                    patchMod(index, { element: event.target.value })
                                }}
                            >
                                {SWITCH_ELEMENTS.map(element => (
                                    <MenuItem key={element} value={element}>
                                        {element}
                                    </MenuItem>
                                ))}
                            </TextField>
                        )}
                        {!mod.auto && <Box sx={grid}>
                            {text(
                                'Dano a mais',
                                mod.damage ?? '',
                                damage => {
                                    patchMod(index, { damage })
                                },
                                { placeholder: '2 ou 1d4', error: !isDamageTerm(mod.damage ?? '') }
                            )}
                            {amount('Acerto a mais', mod.hit, hit => {
                                patchMod(index, { hit })
                            })}
                            {amount(
                                'Reduz a margem em',
                                mod.critMargin,
                                critMargin => {
                                    patchMod(index, { critMargin })
                                },
                                { inputProps: { min: 0, max: 18 } }
                            )}
                            {amount(
                                'Peso (kg)',
                                mod.weight,
                                weight => {
                                    patchMod(index, { weight })
                                },
                                { inputProps: { step: 0.1 } }
                            )}
                        </Box>}
                        {!mod.auto &&
                            text('O que mais ele faz', mod.note ?? '', note => {
                                patchMod(index, { note })
                            })}
                    </Box>
                ))}
                <Button
                    variant="outlined"
                    onClick={() => {
                        setMods(current => [...current, { name: '' }])
                    }}
                >
                    Adicionar acessório
                </Button>
                {slotError && (
                    <Typography role="alert" variant="body2" color="error.light">
                        {slotError}
                    </Typography>
                )}

                <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'background.raised' }} data-testid="weapon-preview">
                    <Typography variant="subtitle2">Como a arma fica</Typography>
                    <Typography sx={{ fontFamily: font.mono, fontSize: 13 }}>
                        Dano {next['effect'].value || '-'} · Crítico {next['effect'].critValue || '-'} (d20 ≥{' '}
                        {next['effect'].critChance}) · Acerto {next['hitBonus'] >= 0 ? '+' : ''}
                        {next['hitBonus']} · {next['weight']} kg
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>
                        {next['description']}
                    </Typography>
                </Box>
            </DialogContent>
            <DialogActions>
                <Button color="secondary" onClick={onClose}>
                    Cancelar
                </Button>
                <Button
                    variant="contained"
                    disabled={invalid || saving}
                    onClick={() => {
                        setSaving(true)
                        void onSave(next).finally(() => {
                            setSaving(false)
                        })
                    }}
                >
                    Salvar
                </Button>
            </DialogActions>
        </Dialog>
    )
}
