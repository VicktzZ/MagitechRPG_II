import { PusherEvent } from '@enums';
import { campaignRepository } from '@repositories';
import { triggerPusher } from '@utils/pusher';
import { isCustomItemType, validateCustomItem } from '@utils/customItem';
import { v4 as uuidv4 } from 'uuid';
import { assertMaxLength, badRequest, handleRouteError, readJsonBody, requireCampaignGMOrApiKey, TEXT_LIMITS } from '@utils/api';

export async function POST(req: Request, { params }: { params: { id: string } }): Promise<Response> {
    try {
        const { id } = params;
        // Itens customizados da campanha são criados pelo mestre (ou automação com API key interna, ex.: MCP)
        const { campaign } = await requireCampaignGMOrApiKey(id, req);

        const body: { type?: unknown; item?: unknown } = await readJsonBody(req);
        const { type, item } = body;
        if (!isCustomItemType(type)) {
            throw badRequest('"type" deve ser weapon, armor ou item');
        }
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
            throw badRequest('"item" é obrigatório');
        }

        // Pela classe do tipo pedido (ver `validateCustomItem`)
        const errors = await validateCustomItem(type, item);
        if (errors.length > 0) {
            return Response.json({ message: 'BAD REQUEST', errors }, { status: 400 });
        }

        assertMaxLength((item as any)?.name, TEXT_LIMITS.name, 'item.name');

        // `type` dentro do item acompanha o pedido (o formulário de item não o manda)
        const newItem = {
            ...item,
            type,
            id: uuidv4()
        };

        await triggerPusher(
            `presence-${campaign.campaignCode}`,
            PusherEvent.ITEM_ADDED,
            { type, item: newItem }
        );

        await campaignRepository.update({
            ...campaign,
            custom: {
                ...campaign.custom,
                items: {
                    ...campaign.custom?.items,
                    [type]: [ ...campaign.custom?.items?.[type] || [], newItem ]
                }
            }
        });

        return Response.json(newItem);
    } catch (error) {
        return handleRouteError(error, 'Erro ao adicionar item customizado');
    }
}
