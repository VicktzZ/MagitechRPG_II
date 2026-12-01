/**
 * Que magias dão AP temporário ou **sobrescudo** (AP acima do máximo), lido do texto dos estágios. É o que mapeia o catálogo na
 * categoria "Sobrescudo" sem reescrever o `type` de nenhuma magia: o filtro vale para magia antiga, nova ou criada à mão.
 *
 * Só conta **ganho**: "ignora AP", "-1 de AP", "o AP do alvo cai em 2" e "recupera AP" ficam de fora.
 */

const GAIN_PATTERNS: readonly RegExp[] = [
    /\bsobre-?e?scudo/,
    /\bap temporario/,
    // "+2 de AP", "+1d4 de armadura", "+2 no AP", "+3 AP"
    /\+\s?\d+(d\d+)?\s*(pontos? )?((de|no|ao|em)\s+(seu )?)?(ap\b|pontos? de armadura|armadura\b)/,
    // "o bônus de AP passa a +2"
    /bonus de ap\b[^.;]{0,20}\+\s?\d/,
    // "AP +2"
    /\bap\s*\+\s?\d/,
    // "ganha 3 de AP", "concede 1d4 pontos de armadura"
    /\b(ganha|ganham|recebe|recebem|concede|concedem|adiciona|soma|fornece)\b[^.;+-]{0,50}\b\d+(d\d+)?\s*(pontos? )?(de )?(ap\b|armadura\b)/,
    // "aumenta o AP em 2"
    /\baumenta(m)?\b[^.;]{0,30}\bap\b[^.;]{0,15}\bem \+?\d/
]

const plain = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function grantsShield(spell: { stages?: unknown } | null | undefined): boolean {
    const stages: unknown[] = Array.isArray(spell?.stages) ? (spell!.stages as unknown[]) : []
    return stages.some(stage => typeof stage === 'string' && GAIN_PATTERNS.some(pattern => pattern.test(plain(stage))))
}
