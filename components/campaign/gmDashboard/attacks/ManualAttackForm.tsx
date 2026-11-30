'use client'

import { useCampaignContext } from '@contexts'
import { Autocomplete, Button, Checkbox, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { campaignService } from '@services'
import { combatantAttackDice } from '@utils/combat/environment'
import { findOpportunity } from '@utils/combat/opportunities'
import type { DamageKind } from '@utils/combat/engine/types'
import { errorMessage } from '@utils/errors'
import { useSnackbar } from 'notistack'
import { useState, type ReactElement } from 'react'
import { WEAKNESS_OPTIONS } from '../creatureCreator/constants'

const KIND_LABEL: Record<DamageKind, string> = { fisico: 'Físico', magico: 'Mágico', mental: 'Mental' }

/** O que o ataque manual pode tirar do atacante: o valor é a execução que o servidor gasta (vazio não gasta nada) */
const ACTION_COSTS = [
    { value: '', label: 'Nenhuma' },
    { value: 'Padrão', label: 'Padrão' },
    { value: 'Bônus', label: 'Bônus' },
    { value: 'Movimento', label: 'Movimento' },
    { value: 'Reação', label: 'Reação' },
    { value: 'Completa', label: 'Completa (Padrão, Bônus e Movimento)' }
]

/**
 * Ataque declarado pelo mestre (de uma criatura, por exemplo): quem ataca, quem é o alvo, o que usou, o total do acerto e o dano. Vira um ataque pendente
 * como o do jogador e passa pela mesma resolução (AP, fraqueza, defesa do alvo).
 */
export default function ManualAttackForm({ onDone }: { onDone: () => void }): ReactElement {
    const { campaign } = useCampaignContext()
    const { enqueueSnackbar } = useSnackbar()
    const combatants = campaign.session?.combat?.combatants ?? []

    const [attackerId, setAttackerId] = useState('')
    const [targetId, setTargetId] = useState('')
    // Ataque em área: outros alvos além do principal, cada um com o seu cartão (o acerto e o dano são os mesmos)
    const [extraTargetIds, setExtraTargetIds] = useState<string[]>([])
    const [name, setName] = useState('')
    const [kind, setKind] = useState<DamageKind>('fisico')
    const [attackType, setAttackType] = useState('')
    const [total, setTotal] = useState('')
    const [damage, setDamage] = useState('')
    // Corpo a corpo: as reações Resposta Tática e Retaliação do alvo só valem contra ele (o app não mede o alcance)
    const [melee, setMelee] = useState(false)
    const [busy, setBusy] = useState(false)
    const [actionCost, setActionCost] = useState('')
    // Ataque de oportunidade: o atacante tem uma saída de alcance aberta contra esse alvo. Marcado de início; o mestre desmarca para um ataque comum
    // Os efeitos aplicados ao atacante (Cegueira, Precisão...) e a luz da cena dão vantagem ou desvantagem no acerto: o mestre rola a criatura fora do app, então o formulário lembra
    const attackerNotes = combatantAttackDice(campaign.session?.combat, attackerId).notes
    const opportunity =
        attackerId && targetId
            ? findOpportunity(campaign.session?.combat?.opportunities, attackerId, targetId)
            : undefined
    const [declinedOpportunity, setDeclinedOpportunity] = useState<string | null>(null)
    const extras = extraTargetIds.filter(id => id !== attackerId && id !== targetId)
    // O ataque de oportunidade tem um alvo só
    const useOpportunity = Boolean(opportunity) && declinedOpportunity !== opportunity?.id && extras.length === 0

    const totalNumber = Number(total)
    const damageNumber = damage.trim() === '' ? undefined : Number(damage)
    const valid = Boolean(
        attackerId &&
            targetId &&
            attackerId !== targetId &&
            name.trim() &&
            total.trim() !== '' &&
            Number.isInteger(totalNumber) &&
            (damageNumber === undefined || (Number.isInteger(damageNumber) && damageNumber >= 0))
    )

    const submit = async (): Promise<void> => {
        setBusy(true)
        try {
            await campaignService.declareAttack(campaign.id, {
                combatantId: attackerId,
                targetId,
                attack: {
                    source: 'manual',
                    name: name.trim(),
                    kind,
                    attackType: attackType.trim() || undefined,
                    attackTotal: totalNumber,
                    rolls: [],
                    bonus: 0,
                    ...(melee ? { melee: true } : {})
                },
                ...(damageNumber !== undefined ? { damage: damageNumber } : {}),
                ...(extras.length > 0 ? { targetIds: extras } : {}),
                ...(useOpportunity && opportunity ? { opportunityId: opportunity.id } : {})
            })
            // A ação só é gasta com o ataque declarado (se a declaração falha, nada sai). O ataque de oportunidade é sempre a Reação. É aviso, nunca trava
            const execution = useOpportunity ? 'Reação' : actionCost
            if (execution) {
                await campaignService
                    .spendCombatAction(campaign.id, { combatantId: attackerId, execution })
                    .catch((error: unknown) => {
                        enqueueSnackbar(errorMessage(error, `Não deu para gastar a ação ${execution}`), {
                            variant: 'warning'
                        })
                    })
            }
            onDone()
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao declarar o ataque'), { variant: 'error' })
        } finally {
            setBusy(false)
        }
    }

    return (
        <Stack
            direction="row"
            spacing={1.5}
            flexWrap="wrap"
            useFlexGap
            alignItems="flex-start"
            data-testid="manual-attack-form"
        >
            <TextField
                select
                size="small"
                label="Quem ataca"
                value={attackerId}
                onChange={event => {
                    setAttackerId(event.target.value)
                }}
                sx={{ width: 190 }}
            >
                {combatants.map(combatant => (
                    <MenuItem key={combatant.id} value={combatant.id}>
                        {combatant.name}
                    </MenuItem>
                ))}
            </TextField>
            <TextField
                select
                size="small"
                label="Alvo"
                value={targetId}
                onChange={event => {
                    setTargetId(event.target.value)
                }}
                sx={{ width: 190 }}
            >
                {combatants
                    .filter(combatant => combatant.id !== attackerId)
                    .map(combatant => (
                        <MenuItem key={combatant.id} value={combatant.id}>
                            {combatant.name}
                        </MenuItem>
                    ))}
            </TextField>
            <Autocomplete
                multiple
                size="small"
                options={combatants.filter(combatant => combatant.id !== attackerId && combatant.id !== targetId)}
                value={combatants.filter(combatant => extras.includes(combatant.id))}
                getOptionLabel={combatant => combatant.name}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                onChange={(_, value) => {
                    setExtraTargetIds(value.map(combatant => combatant.id))
                }}
                disabled={!targetId}
                sx={{ width: 240 }}
                renderInput={params => <TextField {...params} label="Outros alvos (área)" />}
            />
            <TextField
                size="small"
                label="Ataque (arma ou magia)"
                value={name}
                onChange={event => {
                    setName(event.target.value)
                }}
                sx={{ width: 200 }}
            />
            <TextField
                select
                size="small"
                label="Natureza"
                value={kind}
                onChange={event => {
                    setKind(event.target.value as DamageKind)
                }}
                sx={{ width: 130 }}
            >
                {(Object.keys(KIND_LABEL) as DamageKind[]).map(option => (
                    <MenuItem key={option} value={option}>
                        {KIND_LABEL[option]}
                    </MenuItem>
                ))}
            </TextField>
            <Autocomplete
                freeSolo
                size="small"
                options={WEAKNESS_OPTIONS}
                inputValue={attackType}
                onInputChange={(_, value) => {
                    setAttackType(value)
                }}
                sx={{ width: 170 }}
                renderInput={params => <TextField {...params} label="Elemento ou tipo" />}
            />
            <TextField
                size="small"
                type="number"
                label="Total do acerto"
                value={total}
                onChange={event => {
                    setTotal(event.target.value)
                }}
                sx={{ width: 140 }}
            />
            <TextField
                size="small"
                type="number"
                label="Dano rolado"
                value={damage}
                onChange={event => {
                    setDamage(event.target.value)
                }}
                sx={{ width: 130 }}
            />
            <TextField
                select
                size="small"
                label="Gasta a ação"
                value={useOpportunity ? 'Reação' : actionCost}
                disabled={useOpportunity}
                onChange={event => {
                    setActionCost(event.target.value)
                }}
                SelectProps={{ displayEmpty: true }}
                InputLabelProps={{ shrink: true }}
                sx={{ width: 230 }}
            >
                {ACTION_COSTS.map(option => (
                    <MenuItem key={option.value} value={option.value}>
                        {option.label}
                    </MenuItem>
                ))}
            </TextField>
            <FormControlLabel
                control={
                    <Checkbox
                        size="small"
                        checked={melee}
                        onChange={event => {
                            setMelee(event.target.checked)
                        }}
                    />
                }
                label="Corpo a corpo"
            />
            {attackerNotes.length > 0 && (
                <Typography
                    variant="caption"
                    sx={{ color: 'text.secondary', flexBasis: '100%' }}
                    data-testid="manual-attack-effects"
                >
                    Efeitos do atacante no acerto: {attackerNotes.join('; ')}. O total é o que você digita: role os d20
                    já com isso.
                </Typography>
            )}
            {opportunity && (
                <FormControlLabel
                    control={
                        <Checkbox
                            size="small"
                            checked={useOpportunity}
                            onChange={event => {
                                setDeclinedOpportunity(event.target.checked ? null : opportunity.id)
                            }}
                        />
                    }
                    label="Ataque de oportunidade (gasta a Reação)"
                />
            )}
            <Button
                variant="contained"
                size="small"
                disabled={!valid || busy}
                onClick={() => {
                    void submit()
                }}
                sx={{ textTransform: 'none', mt: 0.5 }}
            >
                Declarar ataque
            </Button>
        </Stack>
    )
}
