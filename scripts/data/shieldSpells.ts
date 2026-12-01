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
    },
    {
        id: 'seed-es-couraca-de-fagulhas',
        element: 'FOGO',
        name: 'Couraça de Fagulhas',
        level: 1,
        mpCost: 2,
        type: 'Sobrescudo (contínuo)',
        execution: 'Bônus',
        range: 'Pessoal',
        stages: [
            'Fagulhas se fundem em uma couraça fina: você recebe +2 de AP temporário por 2 turnos. Quem acertar você corpo a corpo sofre 1 de dano de fogo.',
            'Você recebe +3 de AP temporário por 2 turnos e o dano de fogo passa a 2.',
            'Você recebe +3 de AP temporário por 3 turnos e quem acertar você corpo a corpo sofre 1d4 de dano de fogo.'
        ]
    },
    {
        id: 'seed-es-almofada-de-brisa',
        element: 'AR',
        name: 'Almofada de Brisa',
        level: 1,
        mpCost: 1,
        type: 'Sobrescudo (contínuo)',
        execution: 'Reação',
        range: 'Curto',
        stages: [
            'Quando um aliado em alcance for alvo de um ataque, uma almofada de ar o envolve: ele recebe +2 de AP temporário contra esse ataque.',
            'O aliado recebe +3 de AP temporário contra esse ataque.',
            'O aliado recebe +4 de AP temporário contra esse ataque e, se o ataque errar, pode se deslocar até 1,5m sem provocar reações.'
        ]
    },
    {
        id: 'seed-es-pele-estatica',
        element: 'ELETRICIDADE',
        name: 'Pele Estática',
        level: 1,
        mpCost: 2,
        type: 'Sobrescudo (contínuo)',
        execution: 'Padrão',
        range: 'Pessoal',
        stages: [
            'Uma película de carga cobre sua pele e concede um sobrescudo de 3 de AP por 3 turnos.',
            'O sobrescudo passa a 4 de AP.',
            'O sobrescudo passa a 5 de AP e, enquanto ele durar, seu deslocamento aumenta em 1,5m.'
        ]
    },
    {
        id: 'seed-es-escamas-rubras',
        element: 'SANGUE',
        name: 'Escamas Rubras',
        level: 2,
        mpCost: 3,
        type: 'Sobrescudo (contínuo)',
        execution: 'Bônus',
        range: 'Pessoal',
        stages: [
            'Seu sangue endurece em escamas: você sacrifica 10% do seu LP máximo (ignora AP) e recebe um sobrescudo de 6 de AP por 3 turnos.',
            'O sobrescudo passa a 8 de AP.',
            'O sobrescudo passa a 10 de AP por 4 turnos e, enquanto ele durar, você causa +2 de dano em ataques corpo a corpo.'
        ]
    },
    {
        id: 'seed-es-reduto-mental',
        element: 'PSÍQUICO',
        name: 'Reduto Mental',
        level: 2,
        mpCost: 4,
        type: 'Sobrescudo (sustentado)',
        execution: 'Padrão',
        range: 'Toque',
        stages: [
            'Você projeta uma certeza inabalável em si ou em um aliado tocado: o alvo recebe +3 de AP temporário enquanto você mantiver a concentração.',
            'O AP temporário passa a +4.',
            'O AP temporário passa a +5 e o alvo recebe +2 nos testes de RES Mental enquanto você mantiver a concentração.'
        ]
    },
    {
        id: 'seed-es-casulo-de-mare',
        element: 'ÁGUA',
        name: 'Casulo de Maré',
        level: 2,
        mpCost: 5,
        type: 'Sobrescudo (contínuo)',
        execution: 'Padrão',
        range: 'Curto',
        stages: [
            'Um casulo de água envolve um aliado em alcance e concede um sobrescudo de 5 de AP por 3 turnos.',
            'O sobrescudo passa a 6 de AP e, quando o casulo se desfaz, o aliado recupera 4 de LP.',
            'O sobrescudo passa a 7 de AP e, quando o casulo se desfaz, o aliado recupera 2d4 de LP.'
        ]
    },
    {
        id: 'seed-es-dossel-da-alvorada',
        element: 'LUZ',
        name: 'Dossel da Alvorada',
        level: 3,
        mpCost: 7,
        type: 'Sobrescudo (contínuo/Área)',
        execution: 'Padrão',
        range: 'Curto',
        stages: [
            'Um teto de luz se abre sobre um raio de 4,5m. Por 3 turnos, os aliados na área recebem +2 de AP temporário, que aumenta em +1 no começo de cada turno deles, até +4.',
            'O limite do AP temporário passa a +5.',
            'O raio passa a 6m, a duração a 4 turnos e o limite do AP temporário a +6.'
        ]
    },
    {
        id: 'seed-es-torre-ambulante',
        element: 'TERRA',
        name: 'Torre Ambulante',
        level: 3,
        mpCost: 7,
        type: 'Sobrescudo (contínuo/Área)',
        execution: 'Padrão',
        range: 'Pessoal',
        stages: [
            'Pedra sobe pelo seu corpo: você recebe um sobrescudo de 9 de AP por 3 turnos e seu deslocamento diminui em 3m. Aliados adjacentes recebem +1 de AP temporário.',
            'O sobrescudo passa a 11 de AP e os aliados adjacentes recebem +2 de AP temporário.',
            'O sobrescudo passa a 13 de AP, os aliados adjacentes recebem +3 de AP temporário e você não pode ser movido contra a vontade.'
        ]
    },
    {
        id: 'seed-es-manto-isotopico',
        element: 'RADIAÇÃO',
        name: 'Manto Isotópico',
        level: 3,
        mpCost: 8,
        type: 'Sobrescudo (contínuo/Área)',
        execution: 'Bônus',
        range: 'Pessoal',
        stages: [
            'Uma aura instável com 1,5m de raio concede a você um sobrescudo de 8 de AP por 3 turnos. Quem começar o turno dentro dela sofre 1d4 de dano de radiação.',
            'O sobrescudo passa a 10 de AP e o dano de radiação passa a 1d6.',
            'A aura passa a 3m de raio, o sobrescudo a 12 de AP e o dano de radiação a 2d6.'
        ]
    },
    {
        id: 'seed-es-blindagem-reativa',
        element: 'EXPLOSÃO',
        name: 'Blindagem Reativa',
        level: 4,
        mpCost: 13,
        type: 'Sobrescudo (contínuo/Área)',
        execution: 'Completa',
        range: 'Pessoal',
        stages: [
            'Placas carregadas concedem um sobrescudo de 12 de AP até o fim do combate. Quando ele for destruído, as placas explodem e causam 3d6 de dano de explosão a todos os inimigos em um raio de 3m.',
            'O sobrescudo passa a 14 de AP e a explosão causa 4d6 de dano.',
            'O sobrescudo passa a 18 de AP, a explosão causa 5d6 de dano em um raio de 4,5m e os aliados não são atingidos.'
        ]
    }
]
