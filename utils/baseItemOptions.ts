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
    return groups.flatMap(group => group
        // o grupo entra na chave: um item personalizado pode ter o mesmo nome de um item padrão
        ? group.options.map(option => ({ ...option, group: group.header, key: `${group.header}:${option.id ?? option.value}` }))
        : []);
}

/** Busca por nome, sem acento nem caixa; busca vazia devolve tudo */
export function filterBaseOptions<T extends BaseOption>(options: T[], query: string): T[] {
    return options.filter(option => matchesSearch(option.label, query));
}
