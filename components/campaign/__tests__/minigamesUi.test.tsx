import { ThemeProvider } from '@mui/material'
import { applyBlackjackMove, dealBlackjack, type BlackjackTable } from '@utils/minigames/blackjack'
import { startDomino, type DominoTable } from '@utils/minigames/domino'
import { repeatMelody, startPiano, type PianoTable } from '@utils/minigames/piano'
import { applyMove, startMatch } from '@utils/minigames/liarsDice'
import { applyPoolShot, removePoolSeat, startPool, type PoolTable } from '@utils/minigames/pool'
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import theme from '../../../themes/theme'
import BlackjackView from '../minigames/BlackjackView'
import DominoView from '../minigames/DominoView'
import LiarsDiceView from '../minigames/LiarsDiceView'
import PianoView from '../minigames/PianoView'
import PoolView from '../minigames/PoolView'
import SetupForm from '../minigames/SetupForm'

const render = (element: ReactElement): string =>
    renderToStaticMarkup(<ThemeProvider theme={theme}>{element}</ThemeProvider>)
const nothing = (): void => {}
const roll = () => 4
const match = startMatch(
    'm1',
    [
        { id: 'ana', name: 'Aria' },
        { id: 'bia', name: 'Borin' }
    ],
    roll
)
const bid = applyMove(match, 'ana', { type: 'bid', quantity: 3, face: 4 }, roll)

const view = (table: typeof match.table, userId: string, extra: { isGM?: boolean; dice?: number[] } = {}) =>
    render(
        <LiarsDiceView
            table={table}
            dice={extra.dice ?? match.hands[userId] ?? []}
            userId={userId}
            isGM={extra.isGM ?? false}
            busy={false}
            send={nothing}
            onNewMatch={nothing}
        />
    )

describe('mesa dos dados de blefe', () => {
    it('quem tem a vez vê os próprios dados e o formulário de lance', () => {
        const html = view(match.table, 'ana')
        expect(html).toContain('Dados de blefe: sua vez')
        expect(html).toContain('Seus dados')
        expect(html).toContain('Dar lance')
        expect(html).toContain('Sair da mesa')
        expect(html).not.toContain('Pular a vez')
    })

    it('fora da vez não há lance a dar, mas o lance aparece', () => {
        const html = view(bid.table, 'ana')
        expect(html).toContain('Lance de Aria')
        expect(html).not.toContain('Dar lance')
        expect(view(bid.table, 'bia')).toContain('Duvidar')
    })

    it('o mestre que não senta não vê dado de ninguém e tem os controles', () => {
        const html = view(match.table, 'gm', { isGM: true, dice: [] })
        expect(html).toContain('Você está assistindo')
        expect(html).not.toContain('Seus dados')
        expect(html).not.toContain('face 4')
        expect(html).toContain('Pular a vez')
        expect(html).toContain('Tirar Aria')
        expect(html).toContain('Encerrar mesa')
    })

    it('depois da dúvida as mãos são mostradas', () => {
        const after = applyMove(bid, 'bia', { type: 'challenge' }, roll)
        const html = view(after.table, 'gm', { isGM: true, dice: [] })
        expect(html).toContain('Borin duvidou de Aria')
        expect(html).toContain('face 4')
    })

    it('encerrada, diz o vencedor e o mestre abre outra', () => {
        const table = { ...match.table, status: 'finished' as const, winnerId: 'bia' }
        const html = view(table, 'gm', { isGM: true, dice: [] })
        expect(html).toContain('Borin venceu')
        expect(html).toContain('Nova partida')
        expect(html).not.toContain('Pular a vez')
    })

    it('o mestre escolhe quem senta', () => {
        const html = render(
            <SetupForm players={[{ userId: 'ana', name: 'Aria' }, { userId: 'bia', name: 'Borin' }]} gmId="gm" busy={false} onStart={nothing} />
        )
        expect(html).toContain('Aria')
        expect(html).toContain('Eu também jogo')
        expect(html).toContain('2 na mesa')
        expect(html).toContain('Dominó')
        expect(html).toContain('Começar')
    })

    it('o dominó vem escolhido depois de uma mesa de dominó, com o limite dele', () => {
        const players = ['a', 'b', 'c', 'd', 'e'].map(userId => ({ userId, name: userId }))
        const html = render(<SetupForm players={players} gmId="gm" busy={false} onStart={nothing} initialGame="domino" />)
        expect(html).toContain('5 na mesa (de 2 a 4)')
        expect(html).toContain('Sete peças')
    })
})

describe('mesa do vinte e um', () => {
    // Aria 5 + 6, Borin 7 + 8, a banca mostra o 9 e esconde o rei
    const cards = '5H 6H 7S 8S 9D KC 2C 3C'.split(' ')
    const dealt = dealBlackjack('v1', [{ id: 'ana', name: 'Aria' }, { id: 'bia', name: 'Borin' }], cards)
    const table21 = (table: BlackjackTable, userId: string, isGM = false) =>
        render(<BlackjackView table={table} userId={userId} isGM={isGM} busy={false} send={nothing} onNewMatch={nothing} />)

    it('quem tem a vez pede ou para; a carta fechada da banca não aparece', () => {
        const html = table21(dealt.table, 'ana')
        expect(html).toContain('Vinte e um: sua vez')
        expect(html).toContain('Pedir carta')
        expect(html).toContain('A banca mostra 9')
        expect(html).toContain('carta virada')
        expect(html).toContain('carta 7 de espadas')
        expect(html).not.toContain('K de paus')
        expect(table21(dealt.table, 'bia')).not.toContain('Pedir carta')
    })

    it('encerrada, cada um vê o próprio resultado e a banca aberta', () => {
        // Aria pede o 2 (13) e para; Borin para com 15; a banca tem 19
        const done = applyBlackjackMove(
            applyBlackjackMove(applyBlackjackMove(dealt, 'ana', { type: 'hit' }), 'ana', { type: 'stand' }),
            'bia',
            { type: 'stand' }
        )
        const html = table21(done.table, 'bia', true)
        expect(html).toContain('Vinte e um: a banca venceu')
        expect(html).toContain('A banca fez 19')
        expect(html).toContain('carta K de paus')
        expect(html).toContain('parou com 13 · perdeu')
        expect(html).not.toContain('carta virada')
        expect(html).toContain('Nova partida')
    })

    it('quem abre a mesa já encerrada vê tudo de uma vez, sem reencenação', () => {
        const done = applyBlackjackMove(applyBlackjackMove(dealt, 'ana', { type: 'stand' }), 'bia', { type: 'stand' })
        const html = table21(done.table, 'ana')
        expect(html).toContain('A banca fez 19')
        expect(html).not.toContain('vez da banca')
        expect(html).not.toContain('animation')
    })
})

describe('mesa do piano', () => {
    const melody = startPiano('p1', [{ id: 'ana', name: 'Aria' }, { id: 'bia', name: 'Borin' }], () => 2)
    const piano = (table: PianoTable, userId: string) =>
        render(<PianoView table={table} userId={userId} isGM={false} busy={false} send={nothing} onNewMatch={nothing} />)
    const keys = (html: string) => (html.match(/<button[^>]*aria-label="Tecla [^>]*>/g) ?? []).filter(tag => !tag.includes('disabled'))

    it('só quem tem a vez toca; os outros podem ouvir', () => {
        const html = piano(melody.table, 'ana')
        expect(html).toContain('Piano: sua vez')
        expect(html).toContain('0 de 3 notas')
        expect(keys(html)).toHaveLength(8)
        const waiting = piano(melody.table, 'bia')
        expect(keys(waiting)).toHaveLength(0)
        expect(waiting).toContain('Ouvir a melodia')
    })

    it('encerrada, diz quem venceu e quem saiu', () => {
        const html = piano(repeatMelody(melody, 'ana', [0]).table, 'bia')
        expect(html).toContain('Piano: você venceu')
        expect(html).toContain('fora · ainda não repetiu')
        expect(html).not.toContain('Ouvir a melodia')
    })
})

describe('mesa de sinuca', () => {
    const pool = startPool('s1', [{ id: 'ana', name: 'Aria' }, { id: 'bia', name: 'Borin' }], () => 0)
    const poolView = (table: PoolTable, userId: string) =>
        render(<PoolView table={table} userId={userId} isGM={false} busy={false} send={nothing} onNewMatch={nothing} />)

    it('quem tem a vez mira e dá a tacada; o outro só vê a mesa', () => {
        const html = poolView(pool.table, 'ana')
        expect(html).toContain('Sinuca: sua vez')
        expect(html).toContain('aria-label="Mesa de sinuca: a branca e 15 bolas"')
        expect(html).toContain('Mira em graus')
        expect(html).toContain('Tacar')
        expect(html).toContain('Aria: mesa aberta')
        expect(poolView(pool.table, 'bia')).not.toContain('Tacar')
    })

    it('na abertura mostra a linha de saída e deixa pôr a branca atrás dela', () => {
        const html = poolView(pool.table, 'ana')
        expect(html).toContain('data-kitchen')
        expect(html).toContain('Pôr a branca (atrás da linha)')
        expect(html).toContain('Abertura')
        expect(poolView(pool.table, 'bia')).not.toContain('Pôr a branca')
    })

    it('desenha as 15 bolas: as listradas com faixa e as lisas inteiras', () => {
        const html = poolView(pool.table, 'ana')
        expect(html.match(/data-ball="/g)).toHaveLength(16)
        expect(html.match(/<clipPath/g)).toHaveLength(7)
    })

    it('depois de uma falta, o adversário joga com a bola na mão; sem ela não há botão', () => {
        const foul = applyPoolShot(pool, 'ana', { type: 'shoot', angle: -Math.PI / 2, power: 0.05 }).table
        expect(foul.ballInHand).toBe('anywhere')
        expect(poolView(foul, 'bia')).toContain('Pôr a branca (bola na mão)')
        expect(poolView(foul, 'bia')).not.toContain('data-kitchen')
        expect(poolView({ ...foul, ballInHand: null }, 'bia')).not.toContain('Pôr a branca')
        expect(poolView(foul, 'ana')).toContain('Falta de Aria')
    })

    it('só falta a bola 8: pede a caçapa cantada e segura o Tacar', () => {
        const last = { ...pool.table, breaking: false, ballInHand: null, groups: ['solids', 'stripes'] as PoolTable['groups'], balls: [pool.table.balls[0]!, { id: 8, x: 150, y: 50, pocketed: false }, { id: 9, x: 30, y: 30, pocketed: false }] }
        const html = poolView(last, 'ana')
        expect(html).toContain('Caçapa da bola 8')
        expect(html).toContain('Inf. dir.')
        expect(html).toMatch(/<button[^>]*disabled[^>]*>Tacar/)
        expect(html).toContain('só a bola 8')
        expect(poolView(last, 'bia')).not.toContain('Caçapa da bola 8')
        expect(poolView({ ...last, balls: [...last.balls, { id: 3, x: 60, y: 30, pocketed: false }] }, 'ana')).not.toContain('Caçapa da bola 8')
    })

    it('em duplas mostra o placar das duplas e quem venceu junto', () => {
        const four = startPool(
            's4',
            [{ id: 'ana', name: 'Aria' }, { id: 'bia', name: 'Borin' }, { id: 'caio', name: 'Caio' }, { id: 'dana', name: 'Dana' }],
            () => 0
        )
        const html = poolView(four.table, 'ana')
        expect(html).toContain('Aria e Caio (mesa aberta) × (mesa aberta) Borin e Dana')
        expect(html).toContain('dupla 2 · mesa aberta')
        const grouped = { ...four.table, breaking: false, groups: ['solids', 'stripes'] as PoolTable['groups'] }
        expect(poolView(grouped, 'ana')).toContain('Aria e Caio (lisas, 7 restantes) × (listradas, 7 restantes) Borin e Dana')
        const done = removePoolSeat(removePoolSeat(four, 'bia'), 'dana').table
        expect(poolView(done, 'caio')).toContain('Sinuca: sua dupla venceu')
        expect(poolView(done, 'bia')).toContain('Sinuca: Aria e Caio venceram')
        expect(poolView(done, 'gm')).toContain('Sinuca: Aria e Caio venceram')
    })

    it('na criação, quatro à mesa escolhem as duplas e três não começam', () => {
        const form = (ids: string[]) =>
            render(<SetupForm players={ids.map(id => ({ userId: id, name: id.toUpperCase() }))} gmId="gm" busy={false} onStart={nothing} initialGame="pool" />)
        expect(form(['ana', 'bia', 'caio', 'dana'])).toContain('Parceiro de ANA')
        expect(form(['ana', 'bia'])).not.toContain('Parceiro de')
        const three = form(['ana', 'bia', 'caio'])
        expect(three).toContain('3 na mesa (2, ou 4 em duplas)')
        expect(three).toMatch(/<button[^>]*disabled[^>]*>Começar/)
    })

    it('quem mira vê o caminho da branca e o da primeira bola atingida', () => {
        const close = { ...pool.table, balls: [pool.table.balls[0]!, { ...pool.table.balls[1]!, x: 80, y: 50 }] }
        const html = poolView(close, 'ana')
        expect(html).toContain('data-path="cue"')
        expect(html).toContain('data-path="after"')
        expect(html).toContain('data-path="target"')
        expect(poolView(close, 'bia')).not.toContain('data-path')
        const alone = poolView({ ...pool.table, balls: [pool.table.balls[0]!] }, 'ana')
        expect(alone).toContain('data-path="cue"')
        expect(alone).not.toContain('data-path="target"')
    })

    it('uma mesa gravada com as regras antigas não quebra a tela e deixa o mestre abrir outra', () => {
        const { groups: _groups, ...old } = pool.table
        const legacy = old as unknown as PoolTable
        const as = (isGM: boolean) => render(<PoolView table={legacy} userId="ana" isGM={isGM} busy={false} send={nothing} onNewMatch={nothing} />)
        expect(as(true)).toContain('Abrir outra mesa')
        expect(as(false)).toContain('Peça ao mestre')
        expect(as(true)).not.toContain('Tacar')
    })

    it('conta a última tacada e quem venceu', () => {
        const done = removePoolSeat(pool, 'ana').table
        expect(poolView(done, 'bia')).toContain('Sinuca: você venceu')
        const shot = applyPoolShot(pool, 'ana', { type: 'shoot', angle: Math.PI / 2, power: 0.05 }).table
        expect(poolView(shot, 'bia')).toContain('Falta de Aria: a branca não tocou em nenhuma bola')
        const clean = { ...shot, last: { ...shot.last!, foul: false, reason: null, pocketed: [] } }
        expect(poolView(clean, 'bia')).toContain('Aria não encaçapou')
        const won = { ...pool.table, status: 'finished' as const, winnerId: 'ana', ending: 'eight' as const, last: { ...shot.last!, foul: false, reason: null } }
        expect(poolView(won, 'bia')).toContain('Aria encaçapou a bola 8 e venceu')
    })
})

describe('mesa de dominó', () => {
    // sem embaralhar: Aria fica com as peças de 0 e 1 (0-0 a 1-1) e Borin com as seguintes
    const domino = startDomino('d1', [{ id: 'ana', name: 'Aria' }, { id: 'bia', name: 'Borin' }], n => n - 1)
    const turn = domino.table.turnId
    const other = turn === 'ana' ? 'bia' : 'ana'
    const dominoView = (table: DominoTable, userId: string, extra: { isGM?: boolean; tiles?: string[] } = {}) =>
        render(
            <DominoView
                table={table}
                tiles={extra.tiles ?? domino.hands[userId] ?? []}
                userId={userId}
                isGM={extra.isGM ?? false}
                busy={false}
                send={nothing}
                onNewMatch={nothing}
            />
        )
    const enabled = (html: string) => (html.match(/<button[^>]*aria-label="Jogar [^>]*>/g) ?? []).filter(tag => !tag.includes('disabled'))

    it('quem começa pode abrir com qualquer peça; quem espera não pode jogar nenhuma', () => {
        const html = dominoView(domino.table, turn)
        expect(html).toContain('Dominó: sua vez')
        expect(html).toContain('14 no monte')
        expect(html).toContain('Mesa vazia')
        expect(enabled(html)).toHaveLength(7)
        expect(html).not.toContain('Comprar do monte')
        expect(enabled(dominoView(domino.table, other))).toHaveLength(0)
    })

    it('sem peça que encaixe há compra; com o monte vazio, passa', () => {
        const table = { ...domino.table, board: ['6-6'] }
        expect(dominoView(table, turn, { tiles: ['0-1'] })).toContain('Comprar do monte')
        expect(dominoView({ ...table, boneyard: 0 }, turn, { tiles: ['0-1'] })).toContain('Passar a vez')
    })

    it('o mestre que não senta não vê peça de ninguém e tem os controles', () => {
        const html = dominoView(domino.table, 'gm', { isGM: true, tiles: [] })
        expect(html).toContain('Você está assistindo')
        expect(html).not.toContain('aria-label="peça')
        expect(html).toContain('Pular a vez')
        expect(html).toContain('Tirar Aria')
    })

    it('travado, mostra as mãos, os pontos e o empate', () => {
        const table = { ...domino.table, status: 'finished' as const, blocked: true, winnerId: null, reveal: { ana: ['1-2'], bia: ['0-3'] } }
        const html = dominoView(table, 'gm', { isGM: true, tiles: [] })
        expect(html).toContain('Dominó: empate')
        expect(html).toContain('Jogo travado')
        expect(html).toContain('Aria · 3 pontos')
        expect(html).toContain('peça 0 e 3')
        expect(html).toContain('Nova partida')
    })
})
