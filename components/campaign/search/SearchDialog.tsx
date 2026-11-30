'use client'

import { ArrowBack, Close, Search } from '@mui/icons-material'
import { Box, Button, Dialog, IconButton, InputBase, Typography, useMediaQuery, type Theme } from '@mui/material'
import useAutocomplete from '@mui/material/useAutocomplete'
import { Fragment, useState, type HTMLAttributes, type ReactElement } from 'react'
import { rankCommands } from './rankCommands'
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

function SearchList({
    commands,
    onClose,
    onChoose,
    recent,
    fromQuery
}: Pick<SearchDialogProps, 'commands' | 'onClose' | 'onChoose' | 'recent' | 'fromQuery'>): ReactElement {
    const [ query, setQuery ] = useState('')
    // Segundo passo (e os seguintes): uma pilha; vazia = a lista principal
    const [ steps, setSteps ] = useState<Array<{ title: string; commands: SearchCommand[] }>>([])
    const step = steps[steps.length - 1]
    const results = step
        ? rankCommands(step.commands, query, { all: true, limit: 100 })
        : [ ...(fromQuery?.(query) ?? []), ...rankCommands(commands, query, { recent }) ]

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
