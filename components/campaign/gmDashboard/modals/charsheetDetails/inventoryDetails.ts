import { describeAccessory, accessoriesOf } from '@utils/weaponEdit';
import { normalizeToArray } from '@utils/normalizeToArray';
import { shopHighlights, shopText, type ShopStat } from '@utils/shop';
import type { InventoryItemType } from '../../../playerDashboard/inventory/inventoryTypes';

/** Tudo que o modal de detalhes mostra de uma arma, armadura ou item; nada aqui vem vazio */
export interface InventoryDetails {
    stats: ShopStat[];
    description: string;
    effects: string[];
    accessories: string[];
}

const PERK_TYPE: Record<InventoryItemType, string> = { weapon: 'WEAPON', armor: 'ARMOR', item: 'ITEM' };

/** Os campos que decidem a compra (`shopHighlights`) e mais o resto que a ficha guarda (ficha antiga não tem todos) */
export function inventoryDetails(item: any, type: InventoryItemType, weightUnit: string): InventoryDetails {
    const highlights = shopHighlights(PERK_TYPE[type], item, weightUnit);
    const shown = new Set(highlights.map(stat => stat.label));
    const extra: Array<[string, unknown]> = [
        [ 'Tipo', item.kind ],
        [ 'Raridade', item.rarity ],
        [ 'Quantidade', item.quantity > 1 || type === 'item' ? item.quantity ?? 1 : '' ],
        [ 'Tipo de arma', item.weaponKind ],
        [ 'Pente', item.magazineSize ],
        [ 'Bônus no acerto', item.hitBonus ? `${item.hitBonus > 0 ? '+' : ''}${item.hitBonus}` : '' ],
        [ 'Perícia do acerto', item.hitExpertise ],
        [ 'Sempre acerta', item.autoHit ? 'Sim' : '' ],
        [ 'Paralisante', item.paralyzing ? 'Sim' : '' ],
        [ 'Multiplicador de crítico', item.critMultiplierBonus ? `+${item.critMultiplierBonus}` : '' ],
        [ 'Espaço', item.space ],
        [ 'Nível', item.level ],
        [ 'Nível exigido', item.levelRequired ]
    ];
    const stats = [
        // acessórios têm bloco próprio, com o que cada um muda
        ...highlights.filter(stat => stat.label !== 'Acessórios'),
        ...extra
            .filter(([ label ]) => !shown.has(label))
            .map(([ label, value ]) => ({ label, value: shopText(value) }))
            .filter(stat => stat.value !== '')
    ];

    const effects = [
        ...(type === 'item' ? normalizeToArray<unknown>(item.effects) : []),
        ...(typeof item.effects === 'string' ? [ item.effects ] : []),
        ...normalizeToArray<unknown>(item.onHitNotes)
    ].map(shopText).filter(Boolean);

    const accessories = type === 'item' ? [] : accessoriesOf(item).map(mod => {
        const changes = mod.auto ? mod.note ?? '' : describeAccessory(mod);
        return [ `${mod.name}${mod.element ? ` (${mod.element})` : ''}`, changes ].filter(Boolean).join(': ');
    });

    return { stats, description: shopText(item.description).trim(), effects, accessories };
}
