/** Um inteiro de 0 a `n - 1`; o servidor usa `crypto`, os testes uma regra fixa */
export type RandomInt = (n: number) => number

/** Cópia embaralhada (Fisher-Yates) */
export function shuffle<T>(items: readonly T[], pick: RandomInt): T[] {
    const deck = [...items]
    for (let i = deck.length - 1; i > 0; i--) {
        const j = pick(i + 1)
        const swap = deck[i]!
        deck[i] = deck[j]!
        deck[j] = swap
    }
    return deck
}
