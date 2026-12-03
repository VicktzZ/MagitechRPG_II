'use client'

import { Button, Checkbox, FormControlLabel, FormGroup, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { DEFAULT_GM_SEAT_NAME, GAMES, MAX_GM_SEAT_NAME, type GameId, type MinigameAction } from '@utils/minigames/actions'
import { isPoolSize, POOL_MAX_SEATS } from '@utils/minigames/pool'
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
    const [partner, setPartner] = useState('')
    const picked = [
        ...players.filter(player => !out.includes(player.userId)).map(player => player.userId),
        ...(gmSits ? [gmId] : [])
    ]
    const { min, max, about } = GAMES[game]
    const pool = game === 'pool'
    const valid = pool ? isPoolSize(picked.length) : picked.length >= min && picked.length <= max
    const seatName = (id: string): string => (id === gmId ? gmName : (players.find(player => player.userId === id)?.name ?? id))
    // sinuca em duplas: os assentos alternam as equipes, então o parceiro do primeiro vai para o terceiro lugar
    const [first = '', ...others] = picked
    const doubles = pool && picked.length === POOL_MAX_SEATS
    const mate = others.includes(partner) ? partner : (others[1] ?? '')
    const rivals = others.filter(id => id !== mate)
    const seats = doubles ? [first, rivals[0]!, mate, rivals[1]!] : picked
    const limits = pool ? '2, ou 4 em duplas' : `de ${min} a ${max}`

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
            {doubles && (
                <TextField
                    select
                    label={`Parceiro de ${seatName(first)}`}
                    helperText={`Contra ${rivals.map(seatName).join(' e ')}`}
                    value={mate}
                    onChange={event => {
                        setPartner(event.target.value)
                    }}
                >
                    {others.map(id => (
                        <MenuItem key={id} value={id}>
                            {seatName(id)}
                        </MenuItem>
                    ))}
                </TextField>
            )}
            <Stack direction="row" flexWrap="wrap" alignItems="center" justifyContent="space-between" gap={1}>
                <Typography role="status" color={valid ? 'text.secondary' : 'warning.light'}>
                    {`${picked.length} na mesa (${limits})`}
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
