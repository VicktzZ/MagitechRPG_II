'use client'

import { ArrowBack, Close, Search } from '@mui/icons-material'
import {
    Box,
    Button,
    Checkbox,
    Dialog,
    IconButton,
    InputBase,
    ListItemText,
    MenuItem,
    TextField,
    Typography,
    useMediaQuery,
    type Theme
} from '@mui/material'
import useAutocomplete from '@mui/material/useAutocomplete'
import { Fragment, useState, type HTMLAttributes, type ReactElement } from 'react'
import { DEFAULT_CATEGORIES, rankCommands } from './rankCommands'
import type { SearchCommand } from './types'

interface SearchDialogProps {
    open: boolean
    commands: SearchCommand[]
    /** Há um comando escolhido: o foco não volta para onde estava, quem decide é o comando */
    hasChosen: boolean
    onClose: () => void
    onChoose: (command: SearchCommand) => void
    onExited: () => void
    /** Ids escolhidos há pouco, para o grupo "Recentes" */
    recent?: readonly string[]
    /** Comandos que nascem do que foi digitado (rolagem livre) */
    fromQuery?: (query: string) => SearchCommand[]
}

const CATEGORIES_KEY = 'campaign-search-categories'

/** A seleção guardada neste navegador; sem nada guardado (ou ilegível), vale o padrão */
function readCategories(): string[] {
    try {
        const saved: unknown = JSON.parse(window.localStorage.getItem(CATEGORIES_KEY) ?? 'null')
        if (Array.isArray(saved)) return saved.filter((each): each is string => typeof each === 'string')
    } catch {
        // sem armazenamento: segue o padrão
    }
    return [ ...DEFAULT_CATEGORIES ]
}

function saveCategories(categories: string[]): void {
    try {
        window.localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories))
    } catch {
        // sem armazenamento: a seleção vale só até fechar
    }
}

function SearchList({
    commands,
    onClose,
    onChoose,
    recent,
    fromQuery
}: Pick<SearchDialogProps, 'commands' | 'onClose' | 'onChoose' | 'recent' | 'fromQuery'>): ReactElement {
    const [ query, setQuery ] = useState('')
    const [ categories, setCategories ] = useState(readCategories)
    // As categorias que existem agora, para a caixa de seleção; "Recentes" não é categoria, vem sempre
    const available = [ ...new Set(commands.map(each => each.group)) ]
    // Segundo passo (e os seguintes): uma pilha; vazia = a lista principal
    const [ steps, setSteps ] = useState<Array<{ title: string; commands: SearchCommand[] }>>([])
    const step = steps[steps.length - 1]
    const results = step
        ? rankCommands(step.commands, query, { all: true, limit: 100 })
        : [
            ...(fromQuery?.(query) ?? []),
            // com a busca vazia a lista segue a seleção e cabe mais itens
            ...rankCommands(commands, query, { recent, categories, ...(query.trim() ? {} : { limit: 300 }) })
        ]

    const back = (): void => {
        setSteps(current => current.slice(0, -1))
        setQuery('')
    }

    const { getRootProps, getInputProps, getListboxProps, getOptionProps } = useAutocomplete<SearchCommand>({
        id: 'campaign-search',
        open: true,
        options: results,
        filterOptions: options => options,
        getOptionDisabled: option => Boolean(option.disabled),
        getOptionLabel: option => option.title,
        isOptionEqualToValue: (option, value) => option.id === value.id,
        value: null,
        inputValue: query,
        onInputChange: (_, value, reason) => {
            if (reason !== 'reset') setQuery(value)
        },
        onChange: (_, option) => {
            if (!option) return
            if (!option.children) {
                onChoose(option)
                return
            }
            setSteps(current => [ ...current, { title: option.title, commands: option.children?.() ?? [] } ])
            setQuery('')
        },
        onClose: (_, reason) => {
            if (reason !== 'escape') return
            if (step) back()
            else onClose()
        },
        autoHighlight: true,
        disableCloseOnSelect: true,
        clearOnBlur: false
    })

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
            <Box
                {...getRootProps()}
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    px: 2,
                    py: 1,
                    borderBottom: '1px solid',
                    borderColor: 'divider'
                }}
            >
                <Search aria-hidden sx={{ color: 'text.secondary' }} />
                <InputBase
                    autoFocus
                    fullWidth
                    inputProps={{ ...getInputProps(), 'aria-label': 'Pesquisar na campanha' }}
                    onKeyDown={event => {
                        if (event.key === 'Backspace' && step && query === '') back()
                    }}
                    placeholder={step ? `Escolha em ${step.title}` : 'Pesquisar na campanha'}
                />
                <IconButton onClick={onClose} aria-label="Fechar a busca" sx={{ width: 44, height: 44 }}>
                    <Close />
                </IconButton>
            </Box>

            {/* Fora da raiz do autocomplete: dentro dela o Enter no botão escolheria o item destacado */}
            {step && (
                <Button
                    onClick={back}
                    // O foco continua no campo
                    onMouseDown={event => event.preventDefault()}
                    startIcon={<ArrowBack />}
                    color="secondary"
                    sx={{ alignSelf: 'flex-start', minHeight: 44, mx: 1, mt: 0.5, textTransform: 'none' }}
                >
                    Voltar
                </Button>
            )}

            {/* Também fora da raiz do autocomplete, para o Enter aqui não escolher um item da lista */}
            {!step && (
                <TextField
                    select
                    size="small"
                    value={categories}
                    onChange={event => {
                        const next = [ ...(event.target.value as unknown as string[]) ]
                        setCategories(next)
                        saveCategories(next)
                    }}
                    SelectProps={{
                        multiple: true,
                        displayEmpty: true,
                        renderValue: () => {
                            const checked = available.filter(each => categories.includes(each))
                            return `Categorias: ${checked.join(', ') || 'nenhuma'}`
                        },
                        // o menu abre por cima do diálogo da busca (1400)
                        MenuProps: { sx: { zIndex: 1500 }, PaperProps: { sx: { maxHeight: 360 } } }
                    }}
                    inputProps={{ 'aria-label': 'Categorias que aparecem na lista' }}
                    helperText="O que aparece com o campo vazio. Digitando, a busca vale em todas; o nome da categoria também acha."
                    sx={{ mx: 2, mt: 1.5 }}
                >
                    {available.map(category => (
                        <MenuItem key={category} value={category}>
                            <Checkbox size="small" checked={categories.includes(category)} />
                            <ListItemText primary={category} />
                        </MenuItem>
                    ))}
                </TextField>
            )}

            {results.length === 0 && (
                <Typography role="status" variant="body2" sx={{ color: 'text.secondary', p: 2 }}>
                    Nada encontrado.
                </Typography>
            )}
            <Box
                component="ul"
                {...getListboxProps()}
                sx={{ listStyle: 'none', m: 0, p: 1, overflowY: 'auto', flex: 1 }}
            >
                {results.map((command, index) => {
                    // O MUI devolve a `key` dentro das props; o React exige que ela venha fora do spread
                    const { key, ...props } = getOptionProps({
                        option: command,
                        index
                    }) as HTMLAttributes<HTMLLIElement> & {
                        key: string
                    }
                    return (
                        <Fragment key={command.id}>
                            {results[index - 1]?.group !== command.group && (
                                <Typography
                                    component="li"
                                    role="presentation"
                                    sx={{
                                        px: 1.5,
                                        pt: 1.5,
                                        pb: 0.5,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: 'text.secondary'
                                    }}
                                >
                                    {command.group}
                                </Typography>
                            )}
                            <Box
                                component="li"
                                key={key}
                                {...props}
                                sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 2,
                                    minHeight: 48,
                                    px: 1.5,
                                    borderRadius: 1,
                                    cursor: 'pointer',
                                    '&.Mui-focused, &.Mui-focusVisible': { bgcolor: 'action.selected' },
                                    '&[aria-disabled="true"]': { opacity: 0.5, cursor: 'default' }
                                }}
                            >
                                <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                                    {command.title}
                                </Typography>
                                {command.detail && (
                                    <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0 }}>
                                        {command.detail}
                                    </Typography>
                                )}
                            </Box>
                        </Fragment>
                    )
                })}
            </Box>
        </Box>
    )
}

/** A caixa da busca: tela cheia no celular, junto do topo no desktop. Setas, Enter e Esc vêm do `useAutocomplete` */
export default function SearchDialog({
    open,
    commands,
    hasChosen,
    onClose,
    onChoose,
    onExited,
    recent,
    fromQuery
}: SearchDialogProps): ReactElement {
    const mobile = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'))

    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullScreen={mobile}
            fullWidth
            maxWidth="sm"
            disableRestoreFocus={hasChosen}
            TransitionProps={{ onExited }}
            aria-label="Busca da campanha"
            // Acima das janelas, do dock e do chat
            sx={{ zIndex: 1400, '& .MuiDialog-container': { alignItems: mobile ? 'stretch' : 'flex-start' } }}
            PaperProps={{ sx: { mt: { sm: 10 }, maxHeight: { sm: '70vh' } } }}
        >
            <SearchList
                commands={commands}
                onClose={onClose}
                onChoose={onChoose}
                recent={recent}
                fromQuery={fromQuery}
            />
        </Dialog>
    )
}
