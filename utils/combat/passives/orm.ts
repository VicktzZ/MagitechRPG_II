import { normalizeSearchText } from '@utils/searchText';
import { normalizeToArray } from '@utils/normalizeToArray';
import { passiveKey } from './catalog';
import type { PassiveDef, PassiveRule } from './types';

/**
 * Os **itens ORM** do catálogo (`constants/defaultItems.ts` e o `ORM Aprimorado` da linhagem Idólatra) como passivas derivadas do inventário. Os ORMs **não se acumulam** (decisão do dono, 04/12/2026): vale só o
 * **primeiro ORM com efeito na ordem do inventário** (quantidade maior que zero); ele ganha as regras, e elas entram nas mesmas contas das habilidades (dano e cura da magia, teste e custo de MP, ação gasta). Nada é gravado. O item é reconhecido
 * pelo **nome exato** (sem acento nem caixa); o app não tem "equipar", então estar no inventário basta. O nível de ORM é o `ORMLevel` da ficha.
 */

/** O que as passivas de item leem da ficha */
export interface OrmSheet {
    ORMLevel?: unknown;
    inventory?: { items?: unknown } | null;
}

export interface OrmItemDef {
    name: string;
    rules: (ormLevel: number) => PassiveRule[];
    /** O que do texto do item o app não faz */
    pending?: string;
}

/** Valor por nível de ORM (índice 0 = sem ORM) */
const byOrmLevel = (values: readonly number[], level: number): number => values[Math.min(level, values.length - 1)] ?? 0;

const flatEffect = (flat: number, spell?: Extract<PassiveRule, { kind: 'spellEffect' }>['spell']): PassiveRule[] =>
    flat > 0 ? [ { kind: 'spellEffect', ...(spell ? { spell } : {}), extra: { flat } } ] : [];

export const ORM_ITEMS: readonly OrmItemDef[] = [
    { name: 'ORMA', rules: level => flatEffect(byOrmLevel([ 0, 2, 4, 6, 8 ], level)) },
    {
        name: 'ORMAN',
        // O "nível" do ORMAN é o da magia
        rules: () => [ 10, 5, 3, 1 ].flatMap((flat, index) => flatEffect(flat, { level: index + 1 }))
    },
    {
        name: 'MEORM',
        rules: level => [
            ...flatEffect(byOrmLevel([ 0, 0, 5, 8, 12 ], level), { element: 'mastery' }),
            { kind: 'spellHit', spell: { element: 'notMastery' }, flat: -5 },
            { kind: 'spellCost', spell: { element: 'notMastery' }, delta: 2 }
        ],
        pending: 'A penalidade (−5 no teste e +2 MP) vale em toda magia fora da maestria da ficha, inclusive para quem não tem maestria.'
    },
    { name: 'ORMC', rules: () => [ { kind: 'fullAsStandard' } ] },
    {
        name: 'AVORM',
        rules: () => [ { kind: 'secondCast' } ],
        pending: 'A segunda magia vale uma vez por rodada em cada ação (Bônus e Movimento), mesmo que a primeira ação tenha sido gasta com outra coisa.'
    },
    {
        name: 'ORM Aprimorado',
        rules: () => flatEffect(1),
        pending: 'O "+2 MP" do item não está definido (MP máximo? por turno?): fica na mão.'
    }
];

/** O ORM que vale: o primeiro item com efeito na ordem do inventário (o "ORM" básico não tem efeito, então não conta) */
export function activeOrmItem(sheet: OrmSheet | null | undefined): OrmItemDef | undefined {
    for (const item of normalizeToArray<{ name?: unknown; quantity?: unknown } | null>(sheet?.inventory?.items)) {
        if (!item || (item.quantity !== undefined && !(Number(item.quantity) > 0))) continue;
        const found = ORM_ITEMS.find(candidate => normalizeSearchText(candidate.name) === normalizeSearchText(item.name));
        if (found) return found;
    }
    return undefined;
}

/** A passiva do ORM que vale (nenhuma, se o inventário não tem ORM com efeito) */
export function ormPassives(sheet: OrmSheet | null | undefined): PassiveDef[] {
    const item = activeOrmItem(sheet);
    if (!item) return [];
    const level = Math.max(0, Math.min(4, Math.floor(Number(sheet?.ORMLevel) || 0)));

    return [ {
        key: passiveKey('item', item.name),
        source: 'item' as const,
        name: item.name,
        mode: 'automatica' as const,
        rules: item.rules(level),
        ...(item.pending ? { pending: item.pending } : {})
    } ];
}
