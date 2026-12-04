/* eslint-disable max-len */
import type { SpellTypeChange } from '../../utils/spellTypeChanges'
import type { SeedSpell } from './manaRecoverySpells'

/**
 * Lote de magias de **Capacidade**: aumentam a capacidade de carga (ou guardam peso fora dela), por tempo limitado nos níveis baixos e
 * com um ganho permanente, uma única vez por personagem, no fim de algumas de nível 3 e 4.
 *
 * Mesmas convenções dos outros lotes: elemento em MAIÚSCULAS, tipo "Categoria (subtipo)" (tudo que dura é contínuo), 3 estágios
 * (no nível 4 o 3º é a Maestria) e no máximo UMA expressão de dados por estágio.
 *
 * O app não soma a capacidade sozinho: o mestre ajusta a capacidade máxima do personagem em "Informações".
 */
export const CAPACITY_SPELLS: SeedSpell[] = [
    {
        id: 'seed-cp-alca-de-brisa',
        element: 'AR',
        name: 'Alça de Brisa',
        level: 1,
        mpCost: 1,
        type: 'Capacidade (contínuo)',
        execution: 'Bônus',
        range: 'Pessoal',
        stages: [
            'Correntes de ar passam por baixo das suas alças e aliviam o peso: sua capacidade de carga aumenta em 3 kg por 1 hora.',
            'O aumento passa a 5 kg e dura 2 horas.',
            'O aumento passa a 7 kg e dura 4 horas. Enquanto durar, os itens que caírem de você descem devagar e não se quebram.'
        ]
    },
    {
        id: 'seed-cp-lombo-de-pedra',
        element: 'TERRA',
        name: 'Lombo de Pedra',
        level: 1,
        mpCost: 2,
        type: 'Capacidade (contínuo)',
        execution: 'Padrão',
        range: 'Toque',
        stages: [
            'Uma crosta de pedra escora a coluna de quem você tocar, ou a sua: a capacidade de carga aumenta em 5 kg por 2 horas, mas o deslocamento cai 1,5m.',
            'O aumento passa a 7 kg e dura 4 horas.',
            'O aumento passa a 10 kg, dura 8 horas e o deslocamento não é mais reduzido.'
        ]
    },
    {
        id: 'seed-cp-odre-flutuante',
        element: 'ÁGUA',
        name: 'Odre Flutuante',
        level: 1,
        mpCost: 2,
        type: 'Capacidade (sustentado)',
        execution: 'Padrão',
        range: 'Curto',
        stages: [
            'Você forma uma grande bolsa de água que flutua ao seu lado e leva objetos somando até 8 kg, fora da sua carga, enquanto você mantiver a concentração.',
            'O odre leva até 15 kg, e o que está dentro dele continua seco.',
            'O odre leva até 25 kg, pode se afastar até 9m de você e entregar um objeto a um aliado como ação Bônus.'
        ]
    },
    {
        id: 'seed-cp-fibras-incandescentes',
        element: 'FOGO',
        name: 'Fibras Incandescentes',
        level: 2,
        mpCost: 4,
        type: 'Capacidade (contínuo)',
        execution: 'Bônus',
        range: 'Pessoal',
        stages: [
            'Um calor intenso percorre seus músculos: sua capacidade de carga aumenta em 8 kg por 5 turnos em combate, ou 30 minutos fora dele.',
            'O aumento passa a 12 kg e dura 10 turnos em combate, ou 1 hora fora dele.',
            'O aumento passa a 16 kg, dura 2 horas e você tem +1 em testes de Vigor enquanto durar.'
        ]
    },
    {
        id: 'seed-cp-cinto-imantado',
        element: 'ELETRICIDADE',
        name: 'Cinto Imantado',
        level: 2,
        mpCost: 4,
        type: 'Capacidade (contínuo)',
        execution: 'Movimento',
        range: 'Pessoal',
        stages: [
            'Um anel magnético se prende à sua cintura e segura o que é de metal: sua capacidade de carga aumenta em 10 kg, que só valem para armas, armaduras e itens metálicos, por 2 horas.',
            'O aumento passa a 14 kg e dura 4 horas. Você saca um item preso ao anel como ação Bônus.',
            'O aumento passa a 18 kg e dura 8 horas. Um item preso ao anel não pode ser tirado de você contra a sua vontade.'
        ]
    },
    {
        id: 'seed-cp-carregador-umbral',
        element: 'TREVAS',
        name: 'Carregador Umbral',
        level: 2,
        mpCost: 5,
        type: 'Capacidade (contínuo/Invocação)',
        execution: 'Completa',
        range: 'Curto',
        stages: [
            'Da sua sombra se levanta um carregador silencioso que leva até 15 kg dos seus pertences, fora da sua carga, e segue você por 1 hora. Ele não luta: se sofrer qualquer dano, desfaz-se e deixa tudo no chão.',
            'O carregador leva até 25 kg, dura 4 horas e entrega um objeto a você como ação Bônus quando está a até 3m.',
            'Surgem dois carregadores, cada um com até 25 kg, por 8 horas. Eles obedecem a ordens simples de transporte e esperam onde você mandar.'
        ]
    },
    {
        id: 'seed-cp-fardo-partilhado',
        element: 'NÃO-ELEMENTAL',
        name: 'Fardo Partilhado',
        level: 2,
        mpCost: 4,
        type: 'Capacidade/Suporte (contínuo/Área)',
        execution: 'Padrão',
        range: 'Curto',
        stages: [
            'Fios de energia ligam as cargas do grupo: você e os aliados em um raio de 4,5m ganham 3 kg de capacidade de carga por 2 horas.',
            'O aumento passa a 5 kg e dura 4 horas.',
            'O aumento passa a 7 kg e dura 8 horas. Enquanto estiverem a até 9m uns dos outros, os afetados podem passar um item entre si como ação Bônus.'
        ]
    },
    {
        id: 'seed-cp-arca-dobrada',
        element: 'VÁCUO',
        name: 'Arca Dobrada',
        level: 3,
        mpCost: 8,
        type: 'Capacidade (contínuo)',
        execution: 'Completa',
        range: 'Toque',
        stages: [
            'Você dobra o espaço dentro de uma mochila ou bolsa tocada: quem a usa ganha 15 kg de capacidade de carga por 1 dia.',
            'O aumento passa a 20 kg e dura 3 dias.',
            'A dobra se torna permanente: a mochila passa a dar 10 kg de capacidade a quem a usa. Cada personagem só aproveita uma Arca Dobrada permanente, e uma mochila não recebe a dobra duas vezes.'
        ]
    },
    {
        id: 'seed-cp-forca-sugestionada',
        element: 'PSÍQUICO',
        name: 'Força Sugestionada',
        level: 3,
        mpCost: 7,
        type: 'Capacidade (contínuo)',
        execution: 'Padrão',
        range: 'Toque',
        stages: [
            'Você convence a mente do alvo de que o peso é pouco: a capacidade de carga dele aumenta em 12 kg por 8 horas. Quando o efeito acaba, o cansaço cobra: -1,5m de deslocamento por 1 hora.',
            'O aumento passa a 16 kg, dura 1 dia e não deixa cansaço.',
            'O aumento passa a 20 kg por 1 dia e, quando acaba, o alvo mantém 3 kg de capacidade para sempre. Cada personagem recebe esse ganho permanente uma única vez.'
        ]
    },
    {
        id: 'seed-cp-ombros-do-tita-solar',
        element: 'LUZ',
        name: 'Ombros do Titã Solar',
        level: 4,
        mpCost: 12,
        type: 'Capacidade (contínuo)',
        execution: 'Completa',
        range: 'Pessoal',
        stages: [
            'Um arco de luz sólida se apoia nos seus ombros: sua capacidade de carga aumenta em 25 kg por 1 dia.',
            'O aumento passa a 35 kg e dura 3 dias. Você pode passar o arco a um aliado tocado como ação Bônus.',
            'O arco dura 7 dias, dá 45 kg e deixa em você 12 kg de capacidade permanente. O ganho permanente é recebido uma única vez: conjurar de novo só renova o temporário.'
        ]
    }
]

/** Magias que já existiam e entram na categoria (lidas as 492 do catálogo em 04/12/2026): só o Bolso do Vazio guarda ou carrega peso */
export const CAPACITY_TYPE_CHANGES: SpellTypeChange[] = [
    { id: 'seed-ut-bolso-do-vazio', name: 'Bolso do Vazio', from: 'Utilidade (imediato)', to: 'Utilidade/Capacidade (imediato)' }
]
