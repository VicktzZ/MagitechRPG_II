/** O que a tela dos dados de blefe deduz da mesa pública: lances possíveis, frases e quem é convidado */
import { applyMove, startMatch } from '../liarsDice'
import { canBid, isSeated, lowestBid, revealSentence, tableHeadline } from '../view'

const roll = () => 4
const match = () =>
    startMatch(
        'm1',
        [
            { id: 'ana', name: 'Aria' },
            { id: 'bia', name: 'Borin' }
        ],
        roll
    )
const bid = (quantity: number, face: number) => applyMove(match(), 'ana', { type: 'bid', quantity, face }, roll)

describe('lances na tela', () => {
    it('sem lance, o menor é 1 dado de face 1', () => {
        expect(lowestBid(match().table)).toEqual({ quantity: 1, face: 1 })
    })

    it('com lance, sobe a face; na face 6 sobe a quantidade', () => {
        expect(lowestBid(bid(3, 4).table)).toEqual({ quantity: 3, face: 5 })
        expect(lowestBid(bid(3, 6).table)).toEqual({ quantity: 4, face: 1 })
    })

    it('no maior lance possível não há outro: só resta duvidar', () => {
        expect(lowestBid(bid(10, 6).table)).toBeNull()
    })

    it.each([
        [3, 5, true],
        [4, 1, true],
        [3, 4, false],
        [2, 6, false],
        [11, 1, false],
        [4, 7, false]
    ])('depois de 3×4, %i×%i vale? %s', (quantity, face, expected) => {
        expect(canBid(bid(3, 4).table, quantity, face)).toBe(expected)
    })
})

describe('frases e convite', () => {
    it('o cartão do dock diz de quem é a vez', () => {
        expect(tableHeadline(match().table, 'ana')).toBe('Dados de blefe: sua vez')
        expect(tableHeadline(match().table, 'bia')).toBe('Dados de blefe: vez de Aria')
    })

    it('encerrada a partida, diz quem venceu', () => {
        const table = { ...match().table, status: 'finished' as const, winnerId: 'bia' }
        expect(tableHeadline(table, 'bia')).toBe('Dados de blefe: você venceu')
        expect(tableHeadline(table, 'ana')).toBe('Dados de blefe: Borin venceu')
    })

    it('a dúvida é contada em uma frase', () => {
        const after = applyMove(bid(3, 4), 'bia', { type: 'challenge' }, roll)
        expect(revealSentence(after.table)).toBe('Borin duvidou de Aria (3 × face 4): havia 10. Borin perde um dado.')
        expect(revealSentence(match().table)).toBeNull()
    })

    it('convidado é quem tem assento', () => {
        expect(isSeated(match().table, 'bia')).toBe(true)
        expect(isSeated(match().table, 'gm')).toBe(false)
    })
})
