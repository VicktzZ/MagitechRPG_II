import { Armor, Item, Weapon } from '@models';
import { plainToInstance, type ClassConstructor } from 'class-transformer';
import { validate, type ValidationError } from 'class-validator';

const ITEM_CLASSES: Record<'weapon' | 'armor' | 'item', ClassConstructor<object>> = { weapon: Weapon, armor: Armor, item: Item };

export type CustomItemType = 'weapon' | 'armor' | 'item';

export const isCustomItemType = (value: unknown): value is CustomItemType =>
    typeof value === 'string' && Object.prototype.hasOwnProperty.call(ITEM_CLASSES, value);

/**
 * Confere um item customizado da campanha pela classe do tipo pedido (arma, armadura ou item). O DTO antigo tinha três `@Type` no
 * mesmo campo e só um vale, então todo item customizado era conferido como arma ("categ must be a string") e criar item ou armadura
 * dava 400. O formulário não manda `id` nem `type` dentro do item: os padrões da classe os cobrem.
 */
export async function validateCustomItem(type: CustomItemType, item: object): Promise<ValidationError[]> {
    return validate(plainToInstance(ITEM_CLASSES[type], item));
}
