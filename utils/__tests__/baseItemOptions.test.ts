import { filterBaseOptions, flattenBaseOptions } from '../baseItemOptions';

const options = flattenBaseOptions([
    { header: 'Personalizados', options: [ { value: 'Alabarda', label: 'Alabarda', id: 'c1', isDeleteEnabled: true } ] },
    false,
    { header: 'Geral', options: [ { value: 'Nenhum', label: 'Nenhum' } ] },
    { header: 'Corpo a corpo', options: [ { value: 'Alabarda', label: 'Alabarda' }, { value: 'Arpão', label: 'Arpão' }, { value: 'Agulha de tungstênio', label: 'Agulha de tungstênio' } ] }
]);

describe('opções do campo base do inventário', () => {
    it('achata os grupos na ordem, com chave única mesmo com nome repetido', () => {
        expect(options.map(option => option.group)).toEqual([ 'Personalizados', 'Geral', 'Corpo a corpo', 'Corpo a corpo', 'Corpo a corpo' ]);
        expect(new Set(options.map(option => option.key)).size).toBe(options.length);
        expect(options[0]).toMatchObject({ id: 'c1', isDeleteEnabled: true });
    });

    it('busca sem acento nem caixa, e busca vazia devolve tudo', () => {
        expect(filterBaseOptions(options, 'ARPAO').map(option => option.label)).toEqual([ 'Arpão' ]);
        expect(filterBaseOptions(options, 'tungstenio agulha').map(option => option.label)).toEqual([ 'Agulha de tungstênio' ]);
        expect(filterBaseOptions(options, 'alab')).toHaveLength(2);
        expect(filterBaseOptions(options, '  ')).toHaveLength(options.length);
        expect(filterBaseOptions(options, 'xyz')).toEqual([]);
    });
});
