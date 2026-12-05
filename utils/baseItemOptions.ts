import { matchesSearch } from './searchText';

/** Opções do campo "Arma/Armadura/Item base" dos modais de inventário (uma lista só, com o grupo em cada item) */
export interface BaseOption {
    value: string;
    label: string;
    id?: string;
    isDeleteEnabled?: boolean;
}

export interface BaseOptionGroup {
    header: string;
    options: BaseOption[];
}

export type FlatBaseOption = BaseOption & { group: string; key: string };

/** Achata os grupos mantendo a ordem (o `groupBy` do Autocomplete precisa dos grupos juntos). Grupo ausente (`false`) sai */
export function flattenBaseOptions(groups: Array<BaseOptionGroup | false | null | undefined>): FlatBaseOption[] {
    const seen = new Map<string, number>();
    return groups.flatMap(group => group
        ? group.options.map(option => {
            // o grupo entra na chave: um item personalizado pode ter o mesmo nome de um item padrão
            const base = `${group.header}:${option.id ?? option.value}`;
            // o catálogo tem nomes repetidos no mesmo grupo (duas "Armadura simples de couro"): sem isto a chave se repete e a lista erra
            const count = (seen.get(base) ?? 0) + 1;
            seen.set(base, count);
            return { ...option, group: group.header, key: count === 1 ? base : `${base}#${count}` };
        })
        : []);
}

/** Busca por nome, sem acento nem caixa; busca vazia devolve tudo */
export function filterBaseOptions<T extends BaseOption>(options: T[], query: string): T[] {
    return options.filter(option => matchesSearch(option.label, query));
}
