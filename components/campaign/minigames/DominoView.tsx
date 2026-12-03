'use client'

import { Box, Button, ButtonBase, Stack, Typography } from '@mui/material'
import type { MinigameAction } from '@utils/minigames/actions'
import { canPlayAny, leftEnd, pips, playableSides, rightEnd, type DominoTable, type Side } from '@utils/minigames/domino'
import { isSeated, lastDominoSentence, nameOf, tableHeadline, tileLabel } from '@utils/minigames/view'
import { useState, type ReactElement } from 'react'
import { Headline, Panel, SeatList, TableFooter } from './TableParts'

/** Onde fica cada ponto numa grade 3 × 3, por valor */
const PIPS: Record<string, number[]> = {
    0: [],
    1: [4],
    2: [2, 6],
    3: [2, 4, 6],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8]
}

function Half({ value, size }: { value: string; size: number }): ReactElement {
    return (
        <Box component="span" sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', width: size, height: size, p: '3px' }}>
            {Array.from({ length: 9 }, (_, cell) => (
                <Box
                    component="span"
                    key={cell}
                    sx={{
                        placeSelf: 'center',
                        width: size / 6,
                        height: size / 6,
                        borderRadius: '50%',
                        bgcolor: PIPS[value]?.includes(cell) ? 'text.primary' : 'transparent'
                    }}
                />
            ))}
        </Box>
    )
}

function Tile({ tile, size = 28 }: { tile: string; size?: number }): ReactElement {
    return (
        <Box
            component="span"
            role="img"
            aria-label={`peça ${tileLabel(tile)}`}
            sx={{ display: 'inline-flex', border: '1px solid', borderColor: 'text.disabled', borderRadius: 1, bgcolor: 'background.default' }}
        >
            <Half value={tile[0]!} size={size} />
            <Box component="span" sx={{ borderLeft: '1px solid', borderColor: 'text.disabled' }} />
            <Half value={tile[2]!} size={size} />
        </Box>
    )
}

function Tiles({ tiles }: { tiles: readonly string[] }): ReactElement {
    return (
        <Stack direction="row" flexWrap="wrap" gap={0.5}>
            {tiles.map(tile => (
                <Tile key={tile} tile={tile} />
            ))}
        </Stack>
    )
}

/** A mão de quem está vendo. Escolhida uma peça que serve nas duas pontas, pergunta qual; a mesa muda, a escolha some (`key`) */
function MyTiles({
    table,
    tiles,
    myTurn,
    busy,
    send
}: {
    table: DominoTable
    tiles: string[]
    myTurn: boolean
    busy: boolean
    send: (action: MinigameAction) => void
}): ReactElement {
    const [chosen, setChosen] = useState<string | null>(null)
    const seen = { matchId: table.id, version: table.version }
    const play = (tile: string, side: Side): void => {
        send({ type: 'move', ...seen, move: { type: 'play', tile, side } })
    }
    const choose = (tile: string): void => {
        const sides = playableSides(table.board, tile)
        // com o mesmo número nas duas pontas, tanto faz o lado
        if (sides.length === 2 && leftEnd(table.board) !== rightEnd(table.board)) setChosen(tile)
        else play(tile, sides[0]!)
    }
    const stuck = myTurn && !canPlayAny(table.board, tiles)

    return (
        <Panel title="Suas peças">
            <Stack spacing={1}>
                <Stack direction="row" flexWrap="wrap" gap={1}>
                    {tiles.map(tile => {
                        const fits = myTurn && playableSides(table.board, tile).length > 0
                        return (
                            <ButtonBase
                                key={tile}
                                aria-label={`Jogar ${tileLabel(tile)}`}
                                aria-pressed={chosen === tile}
                                disabled={busy || !fits}
                                focusRipple
                                onClick={() => {
                                    choose(tile)
                                }}
                                sx={{
                                    minHeight: 44,
                                    p: 0.5,
                                    border: '2px solid',
                                    borderRadius: 2,
                                    borderColor: fits ? 'primary.main' : 'transparent',
                                    opacity: myTurn && !fits ? 0.5 : 1,
                                    '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 }
                                }}
                            >
                                <Tile tile={tile} size={34} />
                            </ButtonBase>
                        )
                    })}
                </Stack>
                {chosen && (
                    <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1}>
                        <Typography>{`Onde jogar ${tileLabel(chosen)}?`}</Typography>
                        <Button
                            variant="contained"
                            disabled={busy}
                            onClick={() => {
                                play(chosen, 'left')
                            }}
                        >
                            {`No ${leftEnd(table.board)}, à esquerda`}
                        </Button>
                        <Button
                            variant="contained"
                            disabled={busy}
                            onClick={() => {
                                play(chosen, 'right')
                            }}
                        >
                            {`No ${rightEnd(table.board)}, à direita`}
                        </Button>
                    </Stack>
                )}
                {stuck && (
                    <Button
                        variant="contained"
                        disabled={busy}
                        sx={{ alignSelf: 'flex-start' }}
                        onClick={() => {
                            send({ type: 'move', ...seen, move: { type: table.boneyard > 0 ? 'draw' : 'pass' } })
                        }}
                    >
                        {table.boneyard > 0 ? 'Comprar do monte' : 'Passar a vez'}
                    </Button>
                )}
            </Stack>
        </Panel>
    )
}

export interface DominoViewProps {
    table: DominoTable
    /** As peças de quem está vendo (vazio para quem só assiste) */
    tiles: string[]
    userId: string
    isGM: boolean
    busy: boolean
    send: (action: MinigameAction) => void
    onNewMatch: () => void
}

export default function DominoView({ table, tiles, userId, isGM, busy, send, onNewMatch }: DominoViewProps): ReactElement {
    const playing = table.status === 'playing'
    const mine = table.seats.find(seat => seat.id === userId)
    const sentence = lastDominoSentence(table)
    const noTiles = !isSeated(table, userId)
        ? 'Você está assistindo: as peças de cada um são secretas.'
        : mine?.out
          ? 'Você está fora desta partida.'
          : 'Recebendo as suas peças...'

    return (
        <Stack spacing={1.5}>
            <Headline
                title={tableHeadline(table, userId)}
                subtitle={
                    playing
                        ? `${table.boneyard} no monte`
                        : table.blocked
                          ? 'Jogo travado: vence quem tem menos pontos na mão'
                          : 'Partida encerrada'
                }
            />

            <SeatList
                table={table}
                seats={table.seats.map(seat => ({
                    id: seat.id,
                    name: seat.name,
                    detail: seat.out ? 'fora' : seat.tiles === 1 ? '1 peça' : `${seat.tiles} peças`,
                    out: seat.out
                }))}
                userId={userId}
                isGM={isGM}
                busy={busy}
                send={send}
            />

            <Panel title={sentence ?? (table.board.length ? 'Na mesa' : 'Mesa vazia: quem começa abre com a peça que quiser')}>
                <Tiles tiles={table.board} />
            </Panel>

            {table.reveal && (
                <Panel title="Mãos no fim">
                    <Stack spacing={1}>
                        {Object.entries(table.reveal).map(([seatId, hand]) => (
                            <Stack key={seatId} direction="row" alignItems="center" flexWrap="wrap" gap={1}>
                                <Typography sx={{ minWidth: 120 }}>{`${nameOf(table, seatId)} · ${pips(hand)} pontos`}</Typography>
                                <Tiles tiles={hand} />
                            </Stack>
                        ))}
                    </Stack>
                </Panel>
            )}

            {playing &&
                (tiles.length > 0 ? (
                    <MyTiles key={table.version} table={table} tiles={tiles} myTurn={table.turnId === userId} busy={busy} send={send} />
                ) : (
                    <Typography color="text.secondary">{noTiles}</Typography>
                ))}

            <TableFooter
                table={table}
                canLeave={Boolean(mine && !mine.out)}
                isGM={isGM}
                busy={busy}
                send={send}
                onNewMatch={onNewMatch}
            />
        </Stack>
    )
}
