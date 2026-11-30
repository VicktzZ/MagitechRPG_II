import { charsheetRepository } from '@repositories'
import { armorBonusUpdate, withPaths } from '@utils/accessories'
import { computeCargo } from '@utils/cargo'
import {
    assertId,
    campaignHasCharsheet,
    forbidden,
    handleRouteError,
    readJsonBody,
    requireCampaignMember,
    requireUser
} from '@utils/api'
import { recordCampaignStats, type StatsEntry } from '@utils/campaignStatsHelper'

interface DonateRequestBody {
    donorCharsheetId: string
    targetCharsheetId: string
    targetUserId: string
    itemType: 'weapon' | 'armor' | 'item'
    item: any
    donorName: string
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
    try {
        console.log('[API Donate] Iniciando requisição de doação')

        const { id: campaignId } = params
        const user = await requireUser()
        const { campaign: donateCampaign, isGM } = await requireCampaignMember(campaignId, user)

        const body: DonateRequestBody = await readJsonBody(request)
        const { donorCharsheetId, targetCharsheetId, targetUserId, itemType, item, donorName } = body

        console.log('[API Donate] Dados recebidos:', {
            campaignId,
            donorCharsheetId,
            targetCharsheetId,
            targetUserId,
            itemType,
            itemName: item?.name,
            donorName
        })

        // Validação básica
        if (!targetCharsheetId || !itemType || !item) {
            return Response.json({ success: false, message: 'Dados incompletos para doação' }, { status: 400 })
        }
        if (!['weapon', 'armor', 'item'].includes(itemType)) {
            return Response.json({ success: false, message: 'Tipo de item inválido' }, { status: 400 })
        }

        // Destino precisa jogar nesta campanha
        assertId(targetCharsheetId, 'targetCharsheetId')
        if (!campaignHasCharsheet(donateCampaign, targetCharsheetId)) {
            throw forbidden('O personagem de destino não faz parte desta campanha')
        }

        // Doação de jogador: a ficha doadora precisa ser dele e estar na campanha.
        // Sem doador, é uma doação do mestre — só o mestre pode.
        if (donorCharsheetId) {
            assertId(donorCharsheetId, 'donorCharsheetId')
            const isOwnDonorSheet = donateCampaign.players?.some(
                p => p.charsheetId === donorCharsheetId && p.userId === user.id
            )
            if (!isOwnDonorSheet && !isGM) {
                throw forbidden('Você só pode doar itens do seu próprio personagem')
            }
        } else if (!isGM) {
            throw forbidden('Apenas o mestre pode dar itens sem um personagem doador')
        }

        if (donateCampaign?.status === 'finished') {
            return Response.json(
                { success: false, message: 'Campanha finalizada — doações bloqueadas' },
                { status: 403 }
            )
        }

        // Busca o charsheet do destinatário
        const targetCharsheet = await charsheetRepository.whereEqualTo('id', targetCharsheetId).findOne()

        if (!targetCharsheet) {
            return Response.json(
                { success: false, message: 'Personagem do destinatário não encontrado' },
                { status: 404 }
            )
        }

        console.log('[API Donate] Charsheet do destinatário:', {
            id: targetCharsheet.id,
            name: targetCharsheet.name,
            weaponsCount: targetCharsheet.inventory?.weapons?.length || 0,
            armorsCount: targetCharsheet.inventory?.armors?.length || 0
        })

        // Verifica limites de peso do destinatário.
        // O peso considera a quantidade (o doador perde peso × quantidade) e itens
        // de "Capacidade" aumentam o peso máximo em vez de ocupar carga
        const isCapacityItem = itemType === 'item' && item.kind === 'Capacidade'
        // soma dos itens, não o campo gravado: gravar a soma também conserta a ficha que ficou para trás
        const currentCargo = computeCargo(targetCharsheet?.inventory)
        const maxCargo = targetCharsheet?.capacity?.max || 0
        const itemWeight = (Number(item.weight) || 0) * (Number(item.quantity) || 1)
        const newCargo = isCapacityItem ? currentCargo : parseFloat((currentCargo + itemWeight).toFixed(1))
        const newMaxCargo = isCapacityItem
            ? parseFloat((maxCargo + Math.abs(Number(item.weight) || 0)).toFixed(1))
            : maxCargo

        if (!isCapacityItem && maxCargo > 0 && newCargo > maxCargo) {
            return Response.json(
                {
                    success: false,
                    message: `${
                        targetCharsheet.name || 'O jogador'
                    } não possui capacidade de peso suficiente. (${currentCargo.toFixed(
                        1
                    )}+${itemWeight}>${maxCargo}kg)`
                },
                { status: 400 }
            )
        }

        // Verifica limites específicos por tipo
        if (itemType === 'weapon') {
            const currentWeapons = targetCharsheet?.inventory?.weapons || []
            if (currentWeapons.length >= 2) {
                return Response.json(
                    {
                        success: false,
                        message: `${
                            targetCharsheet.name || 'O jogador'
                        } já possui 2 armas. Ele precisa remover uma arma antes de receber a doação.`
                    },
                    { status: 400 }
                )
            }
        } else if (itemType === 'armor') {
            const currentArmors = targetCharsheet?.inventory?.armors || []
            if (currentArmors.length >= 1) {
                return Response.json(
                    {
                        success: false,
                        message: `${
                            targetCharsheet.name || 'O jogador'
                        } já possui uma armadura. Ele precisa remover a armadura antes de receber a doação.`
                    },
                    { status: 400 }
                )
            }
        }
        // Para itens, só precisa verificar peso (já feito acima)

        // Prepara a atualização do charsheet
        const newItem = { ...item, id: crypto.randomUUID() }

        // Adiciona notificação de doação ao destinatário
        const notification = {
            id: crypto.randomUUID(),
            type: 'donation',
            donorName,
            itemName: item.name,
            itemType,
            itemRarity: item.rarity,
            createdAt: new Date().toISOString(),
            read: false
        }

        const currentNotifications = targetCharsheet.notifications || []

        if (itemType === 'weapon') {
            const currentWeapons = targetCharsheet?.inventory?.weapons || []
            await charsheetRepository.update({
                ...targetCharsheet,
                inventory: {
                    ...targetCharsheet.inventory,
                    weapons: [...currentWeapons, newItem]
                },
                capacity: {
                    ...targetCharsheet.capacity,
                    cargo: newCargo
                },
                notifications: [...currentNotifications, notification]
            })
        } else if (itemType === 'armor') {
            const currentArmors = targetCharsheet?.inventory?.armors || []
            // Mesma conta de quem remove a armadura (`armorPoints`); Number() porque o item vem do navegador
            const armorAP = Number(item.ap || item.value || 0) || 0

            // Usa a campanha já buscada para obter o campaignCode
            const campaignCode = donateCampaign?.campaignCode

            // Encontra a sessão correta do destinatário
            const sessions = targetCharsheet?.session || []
            const sessionIndex = sessions.findIndex((s: any) => s.campaignCode === campaignCode)

            let updatedSessions = sessions
            if (sessionIndex >= 0) {
                const currentSession = sessions[sessionIndex]
                const currentSessionAP = currentSession?.stats?.ap || 5
                const currentSessionMaxAP = currentSession?.stats?.maxAp || 5

                updatedSessions = [...sessions]
                updatedSessions[sessionIndex] = {
                    ...currentSession,
                    stats: {
                        ...currentSession.stats,
                        ap: currentSessionAP + armorAP,
                        maxAp: currentSessionMaxAP + armorAP
                    }
                }
            }

            // Bônus dos acessórios (LP, MP, deslocamento, carga, perícias); o AP vai abaixo, pelo AP da armadura
            const equipped = withPaths(targetCharsheet, armorBonusUpdate(targetCharsheet, item, 1))

            await charsheetRepository.update({
                ...equipped,
                inventory: {
                    ...targetCharsheet.inventory,
                    armors: [...currentArmors, newItem]
                },
                capacity: {
                    ...equipped.capacity,
                    cargo: newCargo
                },
                // O AP vale o da ficha (é o que o combate lê e o que remover a armadura devolve)
                stats: {
                    ...equipped.stats,
                    ap: Number(targetCharsheet.stats?.ap || 0) + armorAP,
                    maxAp: Number(targetCharsheet.stats?.maxAp || 0) + armorAP
                },
                session: updatedSessions,
                notifications: [...currentNotifications, notification]
            })
        } else if (itemType === 'item') {
            // Doação de item genérico
            const currentItems = targetCharsheet?.inventory?.items || []
            await charsheetRepository.update({
                ...targetCharsheet,
                inventory: {
                    ...targetCharsheet.inventory,
                    items: [...currentItems, newItem]
                },
                capacity: {
                    ...targetCharsheet.capacity,
                    cargo: newCargo,
                    max: newMaxCargo
                },
                notifications: [...currentNotifications, notification]
            })
        }

        console.log('[API Donate] Item doado com sucesso:', {
            itemName: item.name,
            to: targetCharsheet.name
        })

        // Estatísticas: doação de item
        if (donateCampaign) {
            const donateEntries: StatsEntry[] = [
                {
                    charsheetId: targetCharsheetId,
                    userId: targetUserId || targetCharsheet.userId,
                    charsheetName: targetCharsheet.name,
                    inc: { 'resources.itemsReceived': 1 }
                }
            ]
            if (donorCharsheetId) {
                donateEntries.push({
                    charsheetId: donorCharsheetId,
                    charsheetName: donorName,
                    inc: { 'resources.itemsDonated': 1 }
                })
            } else {
                // Doação vinda do mestre
                donateEntries.push({ gm: true, inc: { itemsGiven: 1 } })
            }
            await recordCampaignStats(donateCampaign.id, donateEntries)
        }

        return Response.json({
            success: true,
            message: `${item.name} foi doado para ${targetCharsheet.name || 'o jogador'}!`
        })
    } catch (error) {
        return handleRouteError(error, 'Erro ao processar doação')
    }
}
