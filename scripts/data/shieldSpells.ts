/* eslint-disable max-len */
import type { SeedSpell } from './manaRecoverySpells'

/**
 * Lote de magias de **Sobrescudo**: dão AP temporário ou sobrescudo (AP acima do máximo).
 *
 * Mesmas convenções dos outros lotes: elemento em MAIÚSCULAS, tipo "Categoria (subtipo)" (tudo que dura é contínuo), 3 estágios
 * (no nível 4 o 3º é a Maestria), texto em "turnos"/"combate" e no máximo UMA expressão de dados por estágio.
 *
 * "Sobrescudo" no texto = AP que pode passar do máximo e some quando a duração acaba. O app não soma sozinho: o mestre ajusta o
 * AP do personagem.
 */
export const SHIELD_SPELLS: SeedSpell[] = [
    {
        id: 'seed-es-placas-de-calcario',
        element: 'TERRA',
        name: 'Placas de Calcário',
        level: 1,
        mpCost: 2,
        type: 'Sobrescudo (contínuo)',
        execution: 'Bônus',
        range: 'Pessoal',
        stages: [
            'Placas claras brotam sobre sua pele: você recebe +2 de AP temporário por 2 turnos.',
            'Você recebe +3 de AP temporário por 3 turnos.',
            'Você recebe +4 de AP temporário por 3 turnos. Enquanto durar, você não pode ser empurrado nem derrubado.'
        ]
    },
    {
        id: 'seed-es-veu-de-orvalho',
        element: 'ÁGUA',
        name: 'Véu de Orvalho',
        level: 1,
        mpCost: 2,
        type: 'Sobrescudo (contínuo)',
        execution: 'Padrão',
        range: 'Toque',
        stages: [
            'Uma película de água envolve você ou um aliado tocado e concede um sobrescudo de 2 de AP, que pode passar do máximo e dura 3 turnos.',
            'O sobrescudo passa a 3 de AP e dura 4 turnos.',
            'O sobrescudo passa a 4 de AP. Quando ele acaba, o alvo recupera 1d4 de LP.'
        ]
    },
    {
        id: 'seed-es-reflexo-de-bronze',
        element: 'NÃO-ELEMENTAL',
        name: 'Reflexo de Bronze',
        level: 1,
        mpCost: 1,
        type: 'Sobrescudo (contínuo)',
        execution: 'Reação',
        range: 'Pessoal',
        stages: [
            'Quando você for alvo de um ataque, recebe +3 de AP temporário até o fim do turno do atacante.',
            'Você recebe +4 de AP temporário até o fim do turno do atacante.',
            'Você recebe +5 de AP temporário até o fim do turno do atacante e, se o ataque errar, mantém +2 de AP temporário por mais 1 turno.'
        ]
    },
    {
        id: 'seed-es-carapaca-magnetica',
        element: 'ELETRICIDADE',
        name: 'Carapaça Magnética',
        level: 2,
        mpCost: 4,
        type: 'Sobrescudo (sustentado)',
        execution: 'Padrão',
        range: 'Pessoal',
        stages: [
            'Fragmentos de metal orbitam seu corpo e concedem um sobrescudo de 4 de AP, enquanto você mantiver a concentração.',
            'O sobrescudo passa a 6 de AP.',
            'O sobrescudo passa a 7 de AP. Quem errar um ataque corpo a corpo contra você sofre 1d6 de dano elétrico.'
        ]
    },
    {
        id: 'seed-es-muralha-de-halos',
        element: 'LUZ',
        name: 'Muralha de Halos',
        level: 2,
        mpCost: 5,
        type: 'Sobrescudo (contínuo/Área)',
        execution: 'Padrão',
        range: 'Curto',
        stages: [
            'Halos de luz cercam você e os aliados em um raio de 3m: cada um recebe +2 de AP temporário por 3 turnos.',
            'O raio passa a 4,5m e o AP temporário a +3.',
            'O AP temporário passa a +4 e a duração a 4 turnos.'
        ]
    },
    {
        id: 'seed-es-cinzas-couracadas',
        element: 'FOGO',
        name: 'Cinzas Couraçadas',
        level: 2,
        mpCost: 4,
        type: 'Sobrescudo (contínuo)',
        execution: 'Bônus',
        range: 'Pessoal',
        stages: [
            'Brasas se compactam em uma couraça: você recebe um sobrescudo de 4 de AP por 3 turnos. Quando ele acabar, quem estiver adjacente sofre 2 de dano de fogo.',
            'O sobrescudo passa a 5 de AP e o dano ao acabar passa a 4.',
            'O sobrescudo passa a 7 de AP e quem estiver adjacente sofre 2d6 de dano de fogo quando ele acabar.'
        ]
    },
    {
        id: 'seed-es-armadura-de-vendaval',
        element: 'AR',
        name: 'Armadura de Vendaval',
        level: 3,
        mpCost: 7,
        type: 'Sobrescudo (contínuo)',
        execution: 'Padrão',
        range: 'Curto',
        stages: [
            'Até dois aliados em alcance recebem um sobrescudo de 4 de AP por 3 turnos, feito de vento comprimido.',
            'Até três aliados recebem um sobrescudo de 5 de AP por 3 turnos.',
            'Até três aliados recebem um sobrescudo de 7 de AP por 4 turnos e o deslocamento deles aumenta em 3m enquanto durar.'
        ]
    },
    {
        id: 'seed-es-colheita-de-sombras',
        element: 'TREVAS',
        name: 'Colheita de Sombras',
        level: 3,
        mpCost: 7,
        type: 'Sobrescudo (contínuo)',
        execution: 'Padrão',
        range: 'Pessoal',
        stages: [
            'Por 4 turnos, cada vez que você causar dano a um inimigo recebe +2 de AP temporário, acumulando até +6.',
            'O ganho passa a +3 de AP temporário por vez, acumulando até +9.',
            'O ganho passa a +3 de AP temporário por vez, acumulando até +12, e o AP pode passar do máximo como sobrescudo.'
        ]
    },
    {
        id: 'seed-es-bastiao-do-vazio',
        element: 'VÁCUO',
        name: 'Bastião do Vazio',
        level: 4,
        mpCost: 12,
        type: 'Sobrescudo (contínuo/Área)',
        execution: 'Completa',
        range: 'Médio',
        stages: [
            'Uma cúpula de 4,5m de raio dobra o espaço: aliados dentro dela recebem um sobrescudo de 6 de AP por 3 turnos.',
            'O raio passa a 6m e o sobrescudo a 8 de AP.',
            'O sobrescudo passa a 10 de AP por 4 turnos e, enquanto estiverem na cúpula, os aliados não podem ser movidos contra a vontade.'
        ]
    },
    {
        id: 'seed-es-juramento-de-granito',
        element: 'TERRA',
        name: 'Juramento de Granito',
        level: 4,
        mpCost: 12,
        type: 'Sobrescudo (contínuo)',
        execution: 'Padrão',
        range: 'Toque',
        stages: [
            'Você ou um aliado tocado recebe um sobrescudo de 10 de AP até o fim do combate. Enquanto o sobrescudo durar, o deslocamento dele cai pela metade.',
            'O sobrescudo passa a 13 de AP.',
            'O sobrescudo passa a 16 de AP e o deslocamento não é mais reduzido.'
        ]
    }
]
