'use client'

import { useCampaignContext } from '@contexts'
import { useTrackerActions } from '@hooks/useTrackers'
import { Add, Delete, Edit, Visibility, VisibilityOff } from '@mui/icons-material'
import {
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    IconButton,
    Switch,
    Tab,
    Tabs,
    TextField,
    Typography
} from '@mui/material'
import {
    DECAY_UNIT_LABEL,
    describePenalties,
    readTrackers,
    sumPenalties,
    type CampaignBar,
    type CampaignStatus
} from '@utils/trackers'
import { useState, type ReactElement, type ReactNode } from 'react'
import { BarForm, StatusForm } from './TrackerForms'
import TrackerPanel from './TrackerPanel'

type Tabbed = 'bars' | 'statuses' | 'players'
/** `null`: nada em edição; `'new'`: criando */
type Editing = string | 'new' | null

function Row({
    title,
    detail,
    children,
    onEdit,
    onDelete
}: {
    title: string
    detail: string
    children?: ReactNode
    onEdit: () => void
    onDelete: () => void
}): ReactElement {
    // apagar pede um segundo clique
    const [confirming, setConfirming] = useState(false)
    return (
        <Box
            sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}
        >
            <Box sx={{ flex: 1, minWidth: 180 }}>
                <Typography fontWeight={600}>{title}</Typography>
                <Typography variant="body2" color="text.secondary">
                    {detail}
                </Typography>
            </Box>
            {children}
            <IconButton aria-label={`Editar ${title}`} onClick={onEdit}>
                <Edit fontSize="small" />
            </IconButton>
            {confirming ? (
                <Button size="small" color="error" variant="contained" onClick={onDelete}>
                    Apagar mesmo
                </Button>
            ) : (
                <IconButton
                    aria-label={`Apagar ${title}`}
                    onClick={() => {
                        setConfirming(true)
                    }}
                >
                    <Delete fontSize="small" />
                </IconButton>
            )}
        </Box>
    )
}

const barDetail = (bar: CampaignBar, statuses: CampaignStatus[]): string => {
    const rules = bar.rules.map(
        rule =>
            `abaixo de ${rule.below}${rule.percent ? '%' : ''}: ${statuses.find(status => status.id === rule.statusId)?.name ?? '?'}`
    )
    const pace = `cai ${bar.decay.amount} a cada ${bar.decay.every} ${DECAY_UNIT_LABEL[bar.decay.unit]}`
    return [`Máximo ${bar.max}`, pace, ...rules].join(' · ')
}

/** O mestre cria, edita e apaga as barras e os status da campanha, e mexe nos de cada jogador */
export default function TrackersDialog({ open, onClose }: { open: boolean; onClose: () => void }): ReactElement {
    const { campaign, charsheets } = useCampaignContext()
    const send = useTrackerActions(campaign.id)
    const [tab, setTab] = useState<Tabbed>('bars')
    const [editing, setEditing] = useState<Editing>(null)
    // um passo só para os botões de mais e menos de todas as barras de todos os jogadores
    const [stepText, setStepText] = useState('1')
    const step = Math.max(1, Math.floor(Number(stepText) || 1))

    const trackers = readTrackers((campaign as { trackers?: unknown }).trackers)
    const sheets = charsheets.filter(sheet => campaign.players?.some(player => player.charsheetId === sheet.id))
    const expertiseNames = [...new Set(sheets.flatMap(sheet => Object.keys(sheet.expertises ?? {})))].sort((a, b) =>
        a.localeCompare(b, 'pt-BR')
    )
    const hiddenFromAll = (bar: CampaignBar): boolean =>
        sheets.length > 0 && sheets.every(sheet => bar.hiddenFrom?.includes(sheet.id!))
    const close = (): void => {
        setEditing(null)
    }
    const saveAndClose = async (action: Parameters<typeof send>[0]): Promise<void> => {
        if (await send(action)) close()
    }
    const newButton = (label: string): ReactElement => (
        <Button
            variant="outlined"
            startIcon={<Add />}
            sx={{ alignSelf: 'flex-start' }}
            onClick={() => {
                setEditing('new')
            }}
        >
            {label}
        </Button>
    )

    return (
        <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
            <DialogTitle>Barras e status</DialogTitle>
            <DialogContent>
                <Tabs
                    value={tab}
                    onChange={(_, value) => {
                        setTab(value as Tabbed)
                        close()
                    }}
                    sx={{ mb: 2 }}
                >
                    <Tab value="bars" label={`Barras (${trackers.bars.length})`} />
                    <Tab value="statuses" label={`Status (${trackers.statuses.length})`} />
                    <Tab value="players" label="Jogadores" />
                </Tabs>

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    {tab === 'bars' &&
                        (editing ? (
                            <BarForm
                                key={editing}
                                bar={trackers.bars.find(bar => bar.id === editing) ?? null}
                                statuses={trackers.statuses}
                                onCancel={close}
                                onSave={bar => {
                                    void saveAndClose({ type: 'saveBar', bar })
                                }}
                            />
                        ) : (
                            <>
                                {trackers.bars.map(bar => (
                                    <Row
                                        key={bar.id}
                                        title={bar.name}
                                        detail={barDetail(bar, trackers.statuses)}
                                        onEdit={() => {
                                            setEditing(bar.id)
                                        }}
                                        onDelete={() => {
                                            void send({ type: 'deleteBar', barId: bar.id })
                                        }}
                                    >
                                        <Button
                                            size="small"
                                            color="secondary"
                                            startIcon={hiddenFromAll(bar) ? <VisibilityOff /> : <Visibility />}
                                            disabled={sheets.length === 0}
                                            onClick={() => {
                                                void send({
                                                    type: 'setHidden',
                                                    barId: bar.id,
                                                    charsheetIds: sheets.map(sheet => sheet.id!),
                                                    hidden: !hiddenFromAll(bar)
                                                })
                                            }}
                                        >
                                            {hiddenFromAll(bar) ? 'Mostrar a todos' : 'Ocultar de todos'}
                                        </Button>
                                        <FormControlLabel
                                            label={bar.decay.active ? 'Caindo' : 'Parada'}
                                            control={
                                                <Switch
                                                    checked={bar.decay.active}
                                                    onChange={event => {
                                                        void send({
                                                            type: 'saveBar',
                                                            bar: {
                                                                ...bar,
                                                                decay: { ...bar.decay, active: event.target.checked }
                                                            }
                                                        })
                                                    }}
                                                />
                                            }
                                        />
                                    </Row>
                                ))}
                                {newButton('Nova barra')}
                            </>
                        ))}

                    {tab === 'statuses' &&
                        (editing ? (
                            <StatusForm
                                key={editing}
                                status={trackers.statuses.find(status => status.id === editing) ?? null}
                                trackers={trackers}
                                expertiseNames={expertiseNames}
                                onCancel={close}
                                onSave={status => {
                                    void saveAndClose({ type: 'saveStatus', status })
                                }}
                            />
                        ) : (
                            <>
                                {trackers.statuses.map(status => (
                                    <Row
                                        key={status.id}
                                        title={status.name}
                                        detail={
                                            describePenalties(trackers, sumPenalties(trackers, [status.id]), [
                                                status.decay
                                            ]).join(', ') || 'Sem penalidades'
                                        }
                                        onEdit={() => {
                                            setEditing(status.id)
                                        }}
                                        onDelete={() => {
                                            void send({ type: 'deleteStatus', statusId: status.id })
                                        }}
                                    />
                                ))}
                                {newButton('Novo status')}
                            </>
                        ))}

                    {tab === 'players' &&
                        (trackers.bars.length === 0 && trackers.statuses.length === 0 ? (
                            <Typography color="text.secondary">Crie uma barra ou um status primeiro.</Typography>
                        ) : (
                            [
                                <TextField
                                    key="step"
                                    size="small"
                                    type="number"
                                    label="Quanto somar ou tirar a cada clique"
                                    value={stepText}
                                    inputProps={{ min: 1 }}
                                    onChange={event => {
                                        setStepText(event.target.value)
                                    }}
                                    sx={{ maxWidth: 300, position: 'sticky', top: 0, zIndex: 1, bgcolor: 'background.paper' }}
                                />,
                                <Box key="visibility" sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                    {([true, false] as const).map(concealed => (
                                        <Button
                                            key={String(concealed)}
                                            variant="outlined"
                                            color="secondary"
                                            startIcon={concealed ? <VisibilityOff /> : <Visibility />}
                                            disabled={sheets.length === 0}
                                            onClick={() => {
                                                void send({
                                                    type: 'setConcealed',
                                                    charsheetIds: sheets.map(sheet => sheet.id!),
                                                    concealed
                                                })
                                            }}
                                        >
                                            {concealed ? 'Ocultar tudo de todos' : 'Exibir tudo a todos'}
                                        </Button>
                                    ))}
                                </Box>,
                                ...sheets.map(sheet => (
                                <Box
                                    key={sheet.id}
                                    sx={{ p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}
                                >
                                    <Typography fontWeight={600} sx={{ mb: 1 }}>
                                        {sheet.name}
                                    </Typography>
                                    <TrackerPanel charsheetId={sheet.id!} editable step={step} />
                                </Box>
                                ))
                            ]
                        ))}
                </Box>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>Fechar</Button>
            </DialogActions>
        </Dialog>
    )
}
