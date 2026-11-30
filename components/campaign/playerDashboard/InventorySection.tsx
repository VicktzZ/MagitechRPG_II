'use client'

import { useCampaignCurrentCharsheetContext } from '@contexts'
import { Box } from '@mui/material'
import { useState, type ReactElement } from 'react'
import { SubstitutionModal } from '@features/roguelite/components/perkCardsModal/components/SubstitutionModal'
import { useCharsheetSystem } from '@hooks/useCharsheetSystem'
import ConfirmRemoveDialog from './inventory/ConfirmRemoveDialog'
import InventoryItemList from './inventory/InventoryItemList'
import InventorySummary from './inventory/InventorySummary'
import InventoryToolbar from './inventory/InventoryToolbar'
import type { InventoryItemType } from './inventory/inventoryTypes'
import { useInventoryActions } from './inventory/useInventoryActions'
import { useInventoryView } from './inventory/useInventoryFilters'
import { useSessionPlayers } from './inventory/useSessionPlayers'
import { useWeaponRolls } from './inventory/useWeaponRolls'
import WeaponEditDialog from './inventory/WeaponEditDialog'
import type { Weapon } from '@models'
import { errorMessage } from '@utils/errors'
import { normalizeToArray } from '@utils/normalizeToArray'
import { weaponSaveFields } from '@utils/weaponEdit'
import { command, confirmStep } from '../search/commands'
import { scrollToId } from '../search/navCommands'
import { useSearchCommands } from '../search/SearchProvider'
import { collectEntries } from './inventory/inventoryList'
import { useSnackbar } from 'notistack'

/** Inventário do jogador na campanha: capacidade, filtro por tipo, busca, ordem e os itens (a moldura e o título vêm do `Section`) */
export default function InventorySection(): ReactElement {
    const { charsheet, updateCharsheet } = useCampaignCurrentCharsheetContext()
    const { enqueueSnackbar } = useSnackbar()
    const [editing, setEditing] = useState<Weapon | null>(null)

    /** Grava a arma editada no lugar dela (pelo id; arma antiga sem id, pelo nome) e acerta a carga */
    const saveWeapon = async (next: Record<string, any>): Promise<void> => {
        const weapons = normalizeToArray<Record<string, any>>(charsheet.inventory.weapons)
        const index = weapons.findIndex(weapon =>
            editing?.id ? weapon['id'] === editing.id : weapon['name'] === editing?.name
        )
        if (index === -1) {
            enqueueSnackbar('Essa arma não está mais no inventário', { variant: 'error' })
            setEditing(null)
            return
        }
        try {
            await updateCharsheet(weaponSaveFields(weapons, index, next, charsheet.capacity?.cargo))
            enqueueSnackbar(`${String(next['name'])} salva`, { variant: 'success' })
            setEditing(null)
        } catch (error) {
            enqueueSnackbar(errorMessage(error, 'Erro ao salvar a arma'), { variant: 'error' })
        }
    }
    // Unidade de peso do sistema customizado (ex: "kg", "slots", "" = simbólico)
    const { system: customSystem } = useCharsheetSystem(charsheet.systemId)
    const weightUnit = customSystem ? customSystem.weightConfig?.unit ?? '' : 'kg'
    const weightUnitSuffix = weightUnit ? ` ${weightUnit}` : ''

    const view = useInventoryView()
    const { handleWeaponHit, handleWeaponDamage, isWeaponCritical } = useWeaponRolls()
    const sessionPlayers = useSessionPlayers()
    const { donationModal, handleOpenDonationModal, handleCloseDonationModal, handleDonate, handleDeleteItem } =
        useInventoryActions()

    // Remover pede confirmação; o alvo fica guardado depois de fechar para o texto não sumir durante a animação
    const [removal, setRemoval] = useState<{ item: unknown; type: InventoryItemType; name: string } | null>(null)
    const [confirmOpen, setConfirmOpen] = useState(false)
    const [removing, setRemoving] = useState(false)

    const requestRemoval = (item: any, type: InventoryItemType): void => {
        setRemoval({ item, type, name: item.name })
        setConfirmOpen(true)
    }

    const confirmRemoval = async (): Promise<void> => {
        if (!removal) return
        setRemoving(true)
        try {
            await handleDeleteItem(removal.item, removal.type)
        } finally {
            setRemoving(false)
            setConfirmOpen(false)
        }
    }

    // Busca (Ctrl+K): armas (acerto, dano) e itens do próprio inventário
    useSearchCommands('player:inventory', () => collectEntries(charsheet.inventory).flatMap((entry, index) => {
        const item = entry.item as unknown as Weapon
        const id = `player:item:${item.id || item.name}:${index}`
        const see = (): void => {
            view.setActiveTab('all')
            view.setSearchQuery(item.name)
            scrollToId('inventario')
        }
        if (entry.type !== 'weapon') return [ command(id, 'Inventário', item.name, see) ]
        return [ {
            id,
            group: 'Armas',
            title: item.name,
            keywords: 'atacar acerto dano critico',
            children: () => [
                confirmStep(`${id}:hit`, item.name, 'Teste de acerto', () => { void handleWeaponHit(item) }),
                confirmStep(`${id}:light`, item.name, 'Ataque leve', () => { void handleWeaponHit(item, undefined, true) }),
                command(`${id}:damage`, item.name, isWeaponCritical(item) ? 'Dano crítico' : 'Dano', () => { void handleWeaponDamage(item, false) }),
                command(`${id}:critical`, item.name, 'Crítico', () => { void handleWeaponDamage(item, true) }),
                command(`${id}:see`, item.name, 'Ver no inventário', see)
            ]
        } ]
    }))

    return (
        <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <InventorySummary
                totalItems={view.totalItems}
                counts={view.counts}
                totalWeight={view.totalWeight}
                maxCapacity={view.maxCapacity}
                weightUnitSuffix={weightUnitSuffix}
                capacity={view.capacity}
                armorAp={view.armorAp}
                heaviest={view.heaviest}
                overweightPenalty={view.overweightPenalty}
            />

            <InventoryToolbar
                activeTab={view.activeTab}
                onTabChange={view.setActiveTab}
                searchQuery={view.searchQuery}
                onSearchChange={view.setSearchQuery}
                sort={view.sort}
                onSortChange={view.setSort}
                counts={{
                    all: view.totalItems,
                    weapons: view.counts.weapon,
                    armors: view.counts.armor,
                    items: view.counts.item
                }}
                shown={view.filtered.length}
                isFiltering={view.isFiltering}
            />

            <InventoryItemList
                entries={view.filtered}
                isFiltering={view.isFiltering}
                onClearFilters={view.clearFilters}
                weightUnitSuffix={weightUnitSuffix}
                canDonate={sessionPlayers.length > 0}
                onWeaponHit={handleWeaponHit}
                onWeaponDamage={handleWeaponDamage}
                isWeaponCritical={isWeaponCritical}
                onDonate={handleOpenDonationModal}
                onRemove={requestRemoval}
                onEditWeapon={setEditing}
            />

            {editing && (
                <WeaponEditDialog
                    weapon={editing as unknown as Record<string, any>}
                    onClose={() => {
                        setEditing(null)
                    }}
                    onSave={saveWeapon}
                />
            )}

            <ConfirmRemoveDialog
                open={confirmOpen}
                target={removal ? { name: removal.name, type: removal.type } : null}
                busy={removing}
                onCancel={() => {
                    setConfirmOpen(false)
                }}
                onConfirm={() => {
                    void confirmRemoval()
                }}
            />

            {/* Modal de Doação */}
            {donationModal.open && donationModal.item && (
                <SubstitutionModal
                    open={donationModal.open}
                    type={donationModal.type}
                    newItem={{
                        id: donationModal.item.id,
                        name: donationModal.item.name,
                        description: donationModal.item.description || '',
                        rarity: donationModal.item.rarity,
                        weight: donationModal.item.weight
                    }}
                    existingItems={[]}
                    sessionPlayers={sessionPlayers}
                    onSubstitute={() => {}} // Não usado no modo donateOnly
                    onDonate={handleDonate}
                    onCancel={handleCloseDonationModal}
                    donateOnly={true}
                    itemWeight={donationModal.item.weight || 0}
                />
            )}
        </Box>
    )
}
