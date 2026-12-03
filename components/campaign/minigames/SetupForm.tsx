'use client'

import { Button, Checkbox, FormControlLabel, FormGroup, Stack, TextField, Typography } from '@mui/material'
import { DEFAULT_GM_SEAT_NAME, MAX_GM_SEAT_NAME, type MinigameAction } from '@utils/minigames/actions'
import { MAX_SEATS, MIN_SEATS } from '@utils/minigames/liarsDice'
import { useState, type ReactElement } from 'react'

interface SetupFormProps {
    players: Array<{ userId: string; name: string }>
    gmId: string
    busy: boolean
    onStart: (action: MinigameAction) => void
}

/** O mestre escolhe quem senta à mesa dos dados de blefe */
export default function SetupForm({ players, gmId, busy, onStart }: SetupFormProps): ReactElement {
    // guarda quem ficou de fora: quem entra na lista com o formulário aberto já vem marcado
    const [out, setOut] = useState<string[]>([])
    const [gmSits, setGmSits] = useState(false)
    const [gmName, setGmName] = useState(DEFAULT_GM_SEAT_NAME)
    const seats = [
        ...players.filter(player => !out.includes(player.userId)).map(player => player.userId),
        ...(gmSits ? [gmId] : [])
    ]
    const valid = seats.length >= MIN_SEATS && seats.length <= MAX_SEATS

    return (
        <Stack spacing={1.5}>
            <Typography color="text.secondary">
                Dados de blefe: cada um rola os seus dados escondidos, dá um lance sobre a mesa inteira ou duvida do anterior.
            </Typography>
            <FormGroup>
                {players.map(player => (
                    <FormControlLabel
                        key={player.userId}
                        label={player.name}
                        control={
                            <Checkbox
                                checked={!out.includes(player.userId)}
                                onChange={(_, checked) => {
                                    setOut(current =>
                                        checked ? current.filter(id => id !== player.userId) : [...current, player.userId]
                                    )
                                }}
                            />
                        }
                    />
                ))}
                <FormControlLabel
                    label="Eu também jogo"
                    control={
                        <Checkbox
                            checked={gmSits}
                            onChange={(_, checked) => {
                                setGmSits(checked)
                            }}
                        />
                    }
                />
            </FormGroup>
            {gmSits && (
                <TextField
                    label="Seu nome à mesa"
                    value={gmName}
                    inputProps={{ maxLength: MAX_GM_SEAT_NAME }}
                    onChange={event => {
                        setGmName(event.target.value)
                    }}
                />
            )}
            <Stack direction="row" flexWrap="wrap" alignItems="center" justifyContent="space-between" gap={1}>
                <Typography role="status" color={valid ? 'text.secondary' : 'warning.light'}>
                    {`${seats.length} na mesa (de ${MIN_SEATS} a ${MAX_SEATS})`}
                </Typography>
                <Button
                    variant="contained"
                    disabled={busy || !valid}
                    onClick={() => {
                        onStart({ type: 'start', seats, gmName })
                    }}
                >
                    Começar
                </Button>
            </Stack>
        </Stack>
    )
}
