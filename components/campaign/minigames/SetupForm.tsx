'use client'

import { Button, Checkbox, FormControlLabel, FormGroup, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { DEFAULT_GM_SEAT_NAME, GAMES, MAX_GM_SEAT_NAME, type GameId, type MinigameAction } from '@utils/minigames/actions'
import { useState, type ReactElement } from 'react'

interface SetupFormProps {
    players: Array<{ userId: string; name: string }>
    gmId: string
    busy: boolean
    onStart: (action: MinigameAction) => void
    /** O jogo que já vem escolhido: o da última mesa */
    initialGame?: GameId
}

/** O mestre escolhe o jogo e quem senta à mesa */
export default function SetupForm({ players, gmId, busy, onStart, initialGame = 'liarsDice' }: SetupFormProps): ReactElement {
    const [game, setGame] = useState<GameId>(initialGame)
    // guarda quem ficou de fora: quem entra na lista com o formulário aberto já vem marcado
    const [out, setOut] = useState<string[]>([])
    const [gmSits, setGmSits] = useState(false)
    const [gmName, setGmName] = useState(DEFAULT_GM_SEAT_NAME)
    const seats = [
        ...players.filter(player => !out.includes(player.userId)).map(player => player.userId),
        ...(gmSits ? [gmId] : [])
    ]
    const { min, max, about } = GAMES[game]
    const valid = seats.length >= min && seats.length <= max

    return (
        <Stack spacing={1.5}>
            <ToggleButtonGroup
                exclusive
                size="small"
                aria-label="Jogo"
                value={game}
                onChange={(_, value: GameId | null) => {
                    if (value) setGame(value)
                }}
            >
                {(Object.keys(GAMES) as GameId[]).map(id => (
                    <ToggleButton key={id} value={id} sx={{ minHeight: 44 }}>
                        {GAMES[id].name}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
            <Typography color="text.secondary">{about}</Typography>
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
                    {`${seats.length} na mesa (${min === max ? `precisa de ${min}` : `de ${min} a ${max}`})`}
                </Typography>
                <Button
                    variant="contained"
                    disabled={busy || !valid}
                    onClick={() => {
                        onStart({ type: 'start', game, seats, gmName })
                    }}
                >
                    Começar
                </Button>
            </Stack>
        </Stack>
    )
}
