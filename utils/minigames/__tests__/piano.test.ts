/** Piano de repetir a melodia: turnos, a melodia que cresce a cada volta, eliminação, vitória, sair e pular */
import { checkNotes, PIANO_MAX_NOTES, removePianoSeat, repeatMelody, skipPianoTurn, startPiano, type PianoMatch } from '../piano'

const aria = { id: 'ana', name: 'Aria' }
const borin = { id: 'bia', name: 'Borin' }
const caio = { id: 'caio', name: 'Caio' }
/** notas 0, 1, 2, 3... na ordem do sorteio */
const start = (...players: Array<{ id: string; name: string }>): PianoMatch => {
    let next = 0
    return startPiano('m1', players, size => next++ % size)
}
const right = (match: PianoMatch, id: string) => repeatMelody(match, id, match.table.melody)
const wrong = (match: PianoMatch, id: string) => repeatMelody(match, id, [7])
const seat = (match: PianoMatch, id: string) => match.table.seats.find(item => item.id === id)!

describe('checkNotes', () => {
    it.each([
        [[], 'more'],
        [[0, 1], 'more'],
        [[0, 1, 2], 'done'],
        [[0, 2], 'wrong'],
        [[0, 1, 2, 3], 'wrong']
    ])('%j é %s', (notes, result) => {
        expect(checkNotes([0, 1, 2], notes)).toBe(result)
    })
})

describe('partida', () => {
    it('começa com três notas à vista e o resto em segredo', () => {
        const match = start(aria, borin)
        expect(match.table).toMatchObject({ status: 'playing', turnId: 'ana', version: 1, melody: [0, 1, 2], winnerId: null })
        expect(match.rest).toHaveLength(PIANO_MAX_NOTES - 3)
    })

    it('é de 1 a 8, sem repetir', () => {
        expect(() => start()).toThrow()
        expect(() => start(aria, aria)).toThrow('repetido')
    })

    it('a melodia cresce quando a volta fecha, sem mudar a partida recebida', () => {
        const match = start(aria, borin)
        const one = right(match, 'ana')
        expect(one.table).toMatchObject({ turnId: 'bia', melody: [0, 1, 2], version: 2, last: { seatId: 'ana', ok: true } })
        expect(seat(one, 'ana').best).toBe(3)
        const two = right(one, 'bia')
        expect(two.table.turnId).toBe('ana')
        expect(two.table.melody).toEqual([0, 1, 2, 3])
        expect(match.table.melody).toEqual([0, 1, 2])
    })

    it('só joga quem tem a vez, e a melodia incompleta não vale como resposta', () => {
        expect(() => right(start(aria, borin), 'bia')).toThrow('Não é a sua vez')
        expect(() => repeatMelody(start(aria, borin), 'ana', [0, 1])).toThrow('Faltam notas')
    })

    it('quem erra sai; sobrando um, ele vence', () => {
        const three = wrong(start(aria, borin, caio), 'ana')
        expect(seat(three, 'ana').out).toBe(true)
        expect(three.table).toMatchObject({ status: 'playing', turnId: 'bia', last: { seatId: 'ana', ok: false } })
        const done = wrong(three, 'bia')
        expect(done.table).toMatchObject({ status: 'finished', winnerId: 'caio' })
        expect(() => right(done, 'caio')).toThrow('terminou')
    })

    it('com quem erra no meio da volta, os outros ainda jogam a mesma melodia', () => {
        const match = wrong(right(start(aria, borin, caio), 'ana'), 'bia')
        expect(match.table).toMatchObject({ turnId: 'caio', melody: [0, 1, 2] })
        expect(right(match, 'caio').table).toMatchObject({ turnId: 'ana', melody: [0, 1, 2, 3] })
    })

    it('sozinho, joga até errar', () => {
        const two = right(right(start(aria), 'ana'), 'ana')
        expect(two.table.melody).toHaveLength(5)
        const done = wrong(two, 'ana')
        expect(done.table).toMatchObject({ status: 'finished', winnerId: null })
        expect(seat(done, 'ana').best).toBe(4)
    })

    it('na maior melodia: sozinho vence, em grupo empata', () => {
        let solo = start(aria)
        while (solo.table.status === 'playing') solo = right(solo, 'ana')
        expect(solo.table.winnerId).toBe('ana')
        expect(seat(solo, 'ana').best).toBe(PIANO_MAX_NOTES)

        let pair = start(aria, borin)
        while (pair.table.status === 'playing') pair = right(pair, pair.table.turnId)
        expect(pair.table.winnerId).toBeNull()
    })
})

describe('sair e pular', () => {
    it('pular passa a vez sem eliminar', () => {
        const match = skipPianoTurn(start(aria, borin))
        expect(match.table.turnId).toBe('bia')
        expect(seat(match, 'ana').out).toBe(false)
    })

    it('quem sai fora da vez não muda a vez; na vez, passa', () => {
        const other = removePianoSeat(start(aria, borin, caio), 'caio')
        expect(other.table).toMatchObject({ turnId: 'ana', status: 'playing' })
        expect(removePianoSeat(start(aria, borin, caio), 'ana').table.turnId).toBe('bia')
        expect(removePianoSeat(other, 'ana').table).toMatchObject({ status: 'finished', winnerId: 'bia' })
        expect(removePianoSeat(start(aria), 'ana').table).toMatchObject({ status: 'finished', winnerId: null })
        expect(() => removePianoSeat(other, 'caio')).toThrow('não está na mesa')
    })
})
