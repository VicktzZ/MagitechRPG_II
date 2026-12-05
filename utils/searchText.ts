/** Texto para comparar em buscas: sem acento, sem caixa e sem espaço sobrando ("Atlétismo " acha "atletismo") */
export function normalizeSearchText(value: unknown): string {
    if (value === null || value === undefined) return '';
    return String(value).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

/**
 * Outras grafias da mesma palavra para a busca: o plural acha o singular ("itens" → "item", "jogadores" → "jogador",
 * "customizados" → "customizado") e o singular acha o plural ("item" → "iten", que é o começo de "itens"; "notificacao" →
 * "notificaco", que é o começo de "notificacoes"). Palavra curta não se mexe ("os", "as", "mas", "mão").
 */
export function wordVariants(word: string): string[] {
    if (word.length < 4) return [];
    const forms: string[] = [];
    if (word.endsWith('s')) {
        if (word.endsWith('ns')) forms.push(`${word.slice(0, -2)}m`); // itens → item, homens → homem
        if (word.endsWith('oes')) forms.push(`${word.slice(0, -3)}ao`); // acoes → acao, pocoes → pocao
        if (word.endsWith('ais')) forms.push(`${word.slice(0, -3)}al`); // animais → animal
        if (word.endsWith('eis')) forms.push(`${word.slice(0, -3)}el`); // papeis → papel
        if (/[rzs]es$/.test(word)) forms.push(word.slice(0, -2)); // jogadores → jogador, vezes → vez
        forms.push(word.slice(0, -1)); // customizados → customizado, armas → arma
    } else {
        if (word.endsWith('m')) forms.push(`${word.slice(0, -1)}n`); // item → iten(s)
        if (word.endsWith('ao')) forms.push(`${word.slice(0, -2)}o`); // notificacao → notificaco(es)
    }
    return forms;
}

/**
 * O texto contém a busca? Busca vazia acha tudo; cada palavra da busca precisa aparecer (em qualquer ordem), no singular ou no
 * plural ("itens" acha "item" e "item" acha "itens"), porque quem busca escreve como fala.
 */
export function matchesSearch(text: unknown, query: string): boolean {
    const words = normalizeSearchText(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return true;
    const haystack = normalizeSearchText(text);
    return words.every(word => haystack.includes(word) || wordVariants(word).some(form => haystack.includes(form)));
}
