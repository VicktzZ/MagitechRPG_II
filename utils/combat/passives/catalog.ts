import type { CombatEffectElement } from '@models';
import { normalizeSearchText } from '@utils/searchText';
import type { AbilityEffect, PassiveDef, PassiveEntry, PassiveRule, PassiveSource } from './types';

/**
 * O catálogo estruturado das passivas de classe e subclasse (as 120 habilidades de `constants/skills.ts`). O que não está aqui é `texto`: o app mostra a descrição e o mestre
 * aplica, e `TEXT_ONLY_REASONS` diz por quê. Cada entrada diz as regras que o motor entende (`rules`, automáticas) ou a ativação (`activation`, o jogador aciona), e o que **não** foi
 * automatizado (`pending`). O texto do dono manda: onde a regra dele deixou lacuna (a ação de uma habilidade ativada, por exemplo) a premissa é minha e está dita no `pending`.
 */

export const passiveKey = (source: PassiveSource, name: string): string => `${source}:${normalizeSearchText(name)}`;

const entries: Array<[ PassiveSource, string, PassiveEntry ]> = [];
const add = (source: PassiveSource, name: string, entry: PassiveEntry): void => { entries.push([ source, name, entry ]); };

const auto = (rules: PassiveRule[], pending?: string): PassiveEntry => ({ mode: 'automatica', rules, ...(pending ? { pending } : {}) });
const active = (activation: NonNullable<PassiveDef['activation']>, pending?: string): PassiveEntry => ({ mode: 'ativada', activation, ...(pending ? { pending } : {}) });

const effect = (duration: AbilityEffect['duration'], description: string, modifiers: AbilityEffect['modifiers'] = [], extra: Pick<AbilityEffect, 'tick' | 'exclusive' | 'consume'> = {}): AbilityEffect => ({ duration, description, modifiers, ...extra });
const rounds = (amount: number) => ({ unit: 'rodadas' as const, amount });
const turns = (amount: number) => ({ unit: 'turnos' as const, amount });
const COMBAT = { unit: 'combate' as const };

// ─── Classe ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

// Combatente
add('class', 'Bom de Briga', auto([ { kind: 'weaponDamage', weapon: { melee: true }, extra: { plus: 'Luta' } } ]));
add('class', 'Reflexos Aumentados', auto([ { kind: 'initiative', advantages: 1 } ], 'Testes de Agilidade fora da iniciativa: o +1 dado é na mão.'));
add('class', 'Regeneração Furiosa', auto([ { kind: 'turnRegen', stat: 'lp', dice: '1d6', when: { lpBelowPct: 50 }, untilPct: 50 } ]));
add('class', 'Armado', auto([ { kind: 'weaponDamage', weapon: { melee: true }, extra: { sameDie: 1 } } ]));
add('class', 'Não-Elementalista', auto([
    { kind: 'spellEffect', spell: { element: 'nonElemental' }, extra: { sameDie: 1 } },
    { kind: 'spellHit', spell: { element: 'nonElemental' }, advantages: 1 }
]));
add('class', 'Muralha', auto(
    [ { kind: 'dealtPct', pct: 50, when: { lpAtMostPct: 10 } } ],
    'Vale enquanto o LP está em 10% ou menos; a regra dura até a vida voltar a 50%, e essa memória é do mestre.'
));

// Feiticeiro
add('class', 'Feitiçaria', auto([ { kind: 'spellEffect', spell: { attack: true }, extra: { flat: 1 } } ], 'Escolher a magia de nível 1 ao adquirir a habilidade é na ficha.'));
add('class', 'Imunidade Mágica', auto([ { kind: 'defense', against: 'magico', pct: 100, element: 'mastery' } ]));
add('class', 'Magismo Total', auto([ { kind: 'spellCost', delta: -1, freeMasteryExtra: true } ]));

// Monge
add('class', 'Cura Interior', active({
    execution: 'Bônus',
    limits: [ { per: 'dia', max: 3 }, { per: 'combate', max: 1 } ],
    heal: { dice: '2d6' }
}));
add('class', 'Autoconsciência', auto([], 'Calma entra ao esquivar de um ataque; Fúria ao derrubar um alvo ou começar o turno abaixo de 50% do LP (uma vez até se curar); Divino depois de três entradas. O contra-ataque da Calma abre quando um ataque corpo a corpo é resolvido: usar arma leve de uma mão ou a magia permitida é do jogador.'));
add('class', 'Reflexos', active({
    execution: 'Bônus',
    effect: effect(turns(1), 'Reflexos: +2 em Agilidade.', [ { kind: 'stat_bonus', target: 'test:agilidade', value: 2 } ]),
    whenState: { state: 'calma', effect: effect(turns(1), 'Reflexos em Calma: +5 em Agilidade.', [ { kind: 'stat_bonus', target: 'test:agilidade', value: 5 } ]) }
}, 'Dura até o próximo turno (o texto não diz).'));
add('class', 'Meditação', active({
    execution: 'Completa',
    limits: [ { per: 'combate', max: 1 } ],
    effect: effect(turns(3), 'Meditação: recupera 2d4 LP e 1d4 MP por turno; não se move nem ataca.', [ { kind: 'flag', target: 'no_movement' } ], { tick: { kind: 'heal', dice: '2d4' } })
}, 'Não atacar é do jogador. A projeção da consciência (uma vez por dia) é narrativa. Passar um estado a quem se toca é pelo botão "Vínculos" do painel do mestre.'));
add('class', 'Aura Efêmera', active({
    limits: [ { per: 'dia', max: 1 } ],
    area: { affects: 'allies' },
    upkeep: { lp: 2 },
    effect: effect(COMBAT, 'Aura efêmera: cura 3d4 por turno e +3 no acerto (+5 e +3d4 de dano com o dono em Fúria).', [ { kind: 'stat_bonus', target: 'hit', value: 3 } ], { tick: { kind: 'heal', dice: '3d4' } })
}, 'Quem está no raio de 5m é você que marca. Encerrar a aura é tirar o efeito de custo e os dos aliados; ela acaba sozinha quando você cai.'));
add('class', 'Força Vital', auto([
    { kind: 'weaponDamage', extra: { plus: 'currentLp' }, when: { lpAtMost: 20 } },
    { kind: 'spellEffect', spell: { attack: true }, extra: { plus: 'currentLp' }, when: { lpAtMost: 20 } }
]));

// Arcano
add('class', 'Concentração', active({
    execution: 'Completa',
    limits: [ { per: 'combate', max: 1 } ],
    heal: { dice: '2d6', plusFoc: true }
}, 'O limite é "uma vez por cena": o app conta uma vez por combate.'));
add('class', 'Magia Resiliente', auto([ { kind: 'spellEffect', extra: { plus: 'attr:foc' } } ], 'Forçar novo teste de resistência (3 MP) é na mão.'));
add('class', 'Ascensão Arcana', auto([ { kind: 'defense', against: 'magico', pct: 50 }, { kind: 'critMargin', delta: -1, scope: 'spell' } ]));

add('class', 'Fixação Mágica', auto(
    [ { kind: 'fixation', testDice: '1d6', maxStageDamage: 5 } ],
    'Escolher a magia fixada é na ficha (o painel de conjuração tem o seletor). A magia vale um estágio à frente só para conjurar (não para evoluir). A invulnerabilidade a ela vale só contra magia atacando o personagem: o cartão do mestre faz a magia fixada errar sozinha; dano de área ou efeito que não passa pelo ataque assistido é do mestre.'
));
add('class', 'Magia Guiada', auto(
    [ { kind: 'guidedHits', die: '1d4', maxHits: 3 } ],
    'O texto ("+1d4 para cada acerto, sucessivamente; não é cumulativo; limite de três") é lido como +1d4 por acerto consecutivo anterior, até 3d4 (premissa minha). A sequência zera quando o personagem sofre dano ou ataca outro alvo, outra magia ou com arma, e quando um ataque erra.'
));

// Ladino
add('class', 'Disfarce', auto([ { kind: 'stealthActions', on: 'enter', add: { padrao: 1 } } ], 'Vale quando o efeito Furtivo é aplicado no turno dele.'));
add('class', 'Ligeireza', auto([ { kind: 'stealthActions', on: 'turnStart', add: { movimento: 2 } } ], 'Andar sem alertar criaturas é do mestre.'));
add('class', 'Sempre Distante', auto([
    { kind: 'weaponDamage', weapon: { ranged: true }, extra: { sameDie: 1 } },
    { kind: 'weaponDamage', weapon: { ranged: true }, extra: { sameDie: 2 }, when: { stealthy: true } }
]));
add('class', 'Abscondido', auto([
    { kind: 'weaponDamage', extra: { flat: 10 }, when: { stealthy: true } },
    { kind: 'stat', stat: 'ap', flat: 2, when: { stealthy: true } }
], 'Sentidos aguçados e +1 MP por turno enquanto furtivo são do mestre.'));

// ─── Subclasse ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

// Polimorfo
add('subclass', 'Pele Resistente', auto([
    { kind: 'stat', stat: 'ap', flat: 2 },
    { kind: 'reminder', side: 'defender', text: 'Pele Resistente: imune a calor, frio e radiação extremos e a queimadura, congelamento e necrose.' }
]));
add('subclass', 'Forma Primordial', active({
    execution: 'Bônus',
    cost: { allMp: true },
    limits: [ { per: 'dia', max: 1 } ],
    effect: effect({ unit: 'combate' }, 'Brutamonte: ignora o AP do alvo e a margem de crítico cai 2 (18) até o fim do combate.', [
        { kind: 'flag', target: 'ignore_ap' },
        { kind: 'stat_bonus', target: 'critMargin', value: -2 }
    ])
}, 'A ação gasta é premissa minha (o texto não diz).'));

add('subclass', 'Metamorfose Adaptativa', active({
    execution: 'Reação',
    cost: { mp: 3 },
    limits: [ { per: 'combate', max: 3 } ],
    reaction: { when: 'damaged', effects: [ { kind: 'damagePct', pct: 50 } ] }
}, 'A ação é premissa minha (o texto só diz "sempre que você sofre dano"): o app a trata como Reação; só se paga se o ataque causar dano.'));

// Comandante
add('subclass', 'Postura Defensiva', active({
    execution: 'Bônus',
    cost: { mp: 5 },
    limits: [ { per: 'dia', max: 3 } ],
    effect: effect({ unit: 'turnos', amount: 2 }, 'Postura defensiva: +3 AP.', [ { kind: 'stat_bonus', target: 'ap', value: 3 } ])
}, 'Os aliados a 6m recebem o mesmo efeito pelo mestre; +3 de Agilidade e −1d8 nos seus ataques são na mão; a ação gasta é premissa minha.'));

add('subclass', 'Chamado à Glória', active({
    execution: 'Padrão',
    cost: { mp: 12 },
    limits: [ { per: 'dia', max: 3 }, { per: 'combate', max: 1 } ],
    area: { affects: 'allies' },
    effect: effect({ unit: 'combate' }, 'Chamado à glória: vantagem (+1d20) e +2 nos ataques, vantagem (+1d20) nas resistências e cura de 1d6 LP a cada turno.', [
        { kind: 'advantage', target: 'attack' },
        { kind: 'advantage', target: 'resistance' },
        { kind: 'stat_bonus', target: 'hit', value: 2 }
    ], { tick: { kind: 'heal', dice: '1d6' } })
}, 'Os aliados são os que você marca (o app não mede os 15m); o +2 nas resistências e os +1d4 MP por turno são na mão; a cura vem no começo do turno de cada um; a ação é premissa minha.'));

// Aniquilador
add('subclass', 'Avatar da Destruição', active({
    execution: 'Completa',
    cost: { mp: 20 },
    limits: [ { per: 'dia', max: 1 } ],
    effect: effect({ unit: 'rodadas', amount: 3 }, 'Avatar da destruição: dano ×2 e ignora o AP do alvo.', [
        { kind: 'damage_dealt_bonus', value: '100%' },
        { kind: 'flag', target: 'ignore_ap' }
    ])
}, 'A imunidade a Medo, Atordoado e Paralisado é do mestre; o dobro vale para todo ataque (o texto diz corpo a corpo).'));

// Errante
add('subclass', 'Trilheiro', auto([ { kind: 'flag', flag: 'terrain_immunity' } ], '+3 em Sobrevivência e Percepção e o mesmo para os aliados são do mestre.'));
add('subclass', 'Resiliência Inata', auto([ { kind: 'reminder', side: 'defender', text: 'Resiliência Inata: reduza todo dano recebido em 1d8+1.' } ], 'O dado é rolado pelo mestre.'));
add('subclass', 'Trilha da Fortuna', active({
    execution: 'Bônus',
    limits: [ { per: 'combate', max: 1 } ],
    effect: effect({ unit: 'rodadas', amount: 1 }, 'Estado supremo: +2d4 em qualquer dano ou cura.', [ { kind: 'damage_dealt_bonus', value: '2d4', target: 'any' } ])
}, 'Testes automaticamente bem-sucedidos e o efeito nos aliados são do mestre; a ação gasta é premissa minha.'));

// Duelista
add('subclass', 'Analisar Oponente', active({
    execution: 'Padrão',
    cost: { mp: 8 },
    effect: effect({ unit: 'turnos', amount: 3 }, 'Vantagem (+1d20) nos testes de ataque contra o alvo analisado.', [ { kind: 'advantage', target: 'attack' } ])
}, 'Revelar a resistência ou vulnerabilidade do alvo é do mestre; o d20 vale para todo ataque, não só contra o alvo analisado.'));

add('subclass', 'Resposta Tática', active({
    execution: 'Reação',
    reaction: { when: 'missMelee', effects: [ { kind: 'counter', counter: { hitBonus: 5, meleeOnly: true } } ] }
}, '"Uma vez por rodada" é a própria Reação (uma por rodada); só se paga se o ataque corpo a corpo errar.'));
add('subclass', 'Xeque-Mate', active({
    execution: 'Reação',
    cost: { mp: 20 },
    limits: [ { per: 'dia', max: 1 } ],
    reaction: {
        when: 'now',
        effects: [
            { kind: 'autoMiss' },
            {
                kind: 'counter',
                counter: {
                    guaranteedCrit: true,
                    extraDice: '6d6',
                    meleeOnly: false,
                    onHit: {
                        duration: { unit: 'rodadas', amount: 1 },
                        description: 'Estado de choque (Xeque-Mate): desvantagem (−1d20) nos testes de ataque e de resistência até o fim do próximo turno de quem o aplicou.',
                        modifiers: [ { kind: 'disadvantage', target: 'attack' }, { kind: 'disadvantage', target: 'resistance' } ]
                    }
                }
            },
            { kind: 'note', text: 'Só vale contra um inimigo sob Analisar Oponente do jogador (o app não sabe quem foi analisado): confira antes de resolver.' }
        ]
    }
}, 'A duração do choque (até o fim do próximo turno de quem o aplicou) é de 1 rodada: premissa minha.'));

// Metamágico
add('subclass', 'Conjuração Rápida', auto([ { kind: 'quickCast', maxLevel: 1 } ], 'A ação Bônus só se gasta se ela estiver disponível; vale uma vez por turno (rodada, para quem age uma vez por rodada). Magia de Reação ou de Movimento não muda.'));
add('subclass', 'Intensificação Mágica', auto([
    { kind: 'castOption', id: 'intensify', label: 'Intensificação Mágica', hint: '+2 MP e +2d8 no dano ou na cura da magia', mp: 2, effect: { dice: [ '2d8' ] } }
], 'O jogador liga a opção a cada conjuração; só entra se o estágio tem dano ou cura.'));
add('subclass', 'Estágio Quatro', auto([
    {
        kind: 'castOption', id: 'stageFour', label: 'Estágio Quatro', hint: '+12 MP (20 no nível 4): +3d10 de dano, margem de crítico 18', mp: 12, mpLevel4: 20, lastStageOnly: true,
        effect: { dice: [ '3d10' ] }, critMarginDelta: -2, note: 'Estágio Quatro: a área dobrada e a duração maior das magias sustentadas são do mestre.'
    }
], 'Vale sobre o último estágio da magia (premissa minha: o texto não diz qual estágio recebe os efeitos); a DT é a desse estágio. Área ×2 e a duração maior das sustentadas são do mestre.'));

// Conjurador
add('subclass', 'Conjuração', auto([ { kind: 'spellEffect', spell: { subtype: 'conjurado' }, extra: { dice: [ '3d8' ] } } ], 'Ignorar 3 de resistência mágica e +1 turno de conjuração são do mestre.'));

// Elementalista
add('subclass', 'Domínio Elemental', auto([
    { kind: 'spellEffect', spell: { element: 'mastery' }, extra: { dice: [ '2d6' ] } },
    { kind: 'spellHit', spell: { element: 'mastery' }, flat: 2 }
], 'O elemento escolhido é o da maestria elemental da ficha (premissa minha: a ficha não guarda outra escolha).'));

// Mestre (Monge)
add('subclass', 'Golpe de Ki', active({
    execution: 'Bônus',
    cost: { mp: 4 },
    effect: effect({ unit: 'turnos', amount: 3 }, 'Golpe de Ki: +2d8 de dano Não-Elemental nos ataques corpo a corpo.', [ { kind: 'damage_dealt_bonus', value: '2d8', target: 'melee' } ])
}, 'O alcance de 3m do ataque desarmado é do mestre; o dano vale para arma branca (o ataque desarmado do Monge entra na ficha como arma); a ação gasta é premissa minha.'));

add('subclass', 'Barreira de Ki', active({
    execution: 'Reação',
    cost: { mp: 8 },
    reaction: {
        when: 'now',
        effects: [
            { kind: 'apBonus', value: 10 },
            { kind: 'note', text: 'Se o ataque era corpo a corpo e foi completamente absorvido (errou por causa dos +10 de AP), o atacante é empurrado 3 m para trás.' }
        ]
    }
}, 'O empurrão de 3m é do mestre (o app não move ninguém).'));

// Necromante
add('subclass', 'Aura Decadente', auto([
    { kind: 'weaponDamage', extra: { dice: [ '1d6' ] } },
    { kind: 'spellEffect', spell: { element: 'trevas' }, extra: { dice: [ '1d6' ] } }
], 'Impedir ressurreição, −2 de resistência física e 1d4 de dano por turno nos inimigos a 5m são do mestre.'));

// Arauto
add('subclass', 'Maldição Debilitante', active({
    execution: 'Padrão',
    cost: { mp: 8 },
    area: { affects: 'enemies', max: 1 },
    effect: effect({ unit: 'turnos', amount: 3 }, 'Maldição debilitante: desvantagem (−1d20) em todos os testes de resistência.', [ { kind: 'disadvantage', target: 'resistance' } ], { exclusive: true })
}, 'O alvo precisa estar visível (é do mestre); só uma criatura de cada vez (o app tira a maldição do alvo anterior).'));

// Guardião
add('subclass', 'Postura Bestial', active({
    execution: 'Bônus',
    choices: [
        { id: 'urso', label: 'Postura do Urso', effect: effect({ unit: 'turnos', amount: 1 }, 'Postura do Urso: +3 em RES Física e +5 LP temporários (aplicados na mão).') },
        { id: 'lobo', label: 'Postura do Lobo', effect: effect({ unit: 'turnos', amount: 1 }, 'Postura do Lobo: +1d8 de dano corpo a corpo.', [ { kind: 'damage_dealt_bonus', value: '1d8', target: 'melee' } ]) },
        { id: 'aguia', label: 'Postura da Águia', effect: effect({ unit: 'turnos', amount: 1 }, 'Postura da Águia: vantagem em Percepção.', [ { kind: 'advantage', target: 'perception' } ]) }
    ]
}, 'Os +3 de RES e os 5 LP temporários do Urso, o passo de 3m do Lobo e ignorar cobertura da Águia são na mão; a ação é "livre" (Bônus).'));

// Arquimago
add('subclass', 'Manipulação Elemental', auto([ { kind: 'spellEffect', extra: { dice: [ '1d8' ] } } ], 'Trocar o elemento da magia antes de lançar é na mão.'));

// Arquimago
add('subclass', 'Teia da Realidade', auto([ { kind: 'twinCast', maxLevel: 2, extraMp: 1 } ], 'As duas conjurações gastam uma ação só (a da primeira) e cada uma paga +1 MP e o limite de MP por turno; o par pendente só vale na tela atual (recarregar a página o esquece).'));

// Espectro
add('subclass', 'Desvanecer', active({
    execution: 'Bônus',
    cost: { mp: 6 },
    effect: effect({ unit: 'turnos', amount: 2 }, 'Invisível: vantagem nos ataques e +1d10 de dano nos ataques furtivos.', [
        { kind: 'flag', target: 'invisible' },
        { kind: 'advantage', target: 'attack' },
        { kind: 'damage_dealt_bonus', value: '1d10', target: 'stealth' }
    ])
}, 'A desvantagem dos ataques contra ele é do mestre; fora de combate dura 15 minutos; a ação gasta é premissa minha.'));
add('subclass', 'Sombras Penetrantes', auto([ { kind: 'weaponDamage', extra: { dice: [ '2d6' ] }, when: { stealthy: true } } ], 'Desvantagem do alvo nas resistências e o dano ao errar são do mestre.'));

// Estrategista
add('subclass', 'Ataque Calculado', auto([
    { kind: 'weaponDamage', extra: { dice: [ '3d8' ] }, when: { targetNotActed: true } },
    { kind: 'spellEffect', spell: { attack: true }, extra: { dice: [ '3d8' ] }, when: { targetNotActed: true } }
], 'Vale só na primeira rodada, contra o alvo escolhido que ainda não agiu.'));
add('subclass', 'Reflexos Táticos', active({
    execution: 'Reação',
    limits: [ { per: 'combate', max: 1 } ],
    reaction: { when: [ 'dodged', 'damagedMeleeNoDodge' ], effects: [ { kind: 'counter', counter: { meleeOnly: true } } ] }
}, 'A esquiva em si é a de sempre (Reflexos); a habilidade dá o contra-ataque quando ela anula o dano e a Retaliação quando o personagem leva dano corpo a corpo sem esquivar. O texto limita só a esquiva ("um primeiro ataque, uma vez por combate"); o app conta os dois no mesmo uso por combate (premissa minha).'));
add('subclass', 'Ritmo da Batalha', active({
    execution: 'Bônus',
    cost: { mp: 10 },
    limits: [ { per: 'combate', max: 1 } ],
    effect: effect({ unit: 'rodadas', amount: 2 }, 'Domínio total: +2 no acerto e ignora 2 pontos de armadura.', [
        { kind: 'stat_bonus', target: 'hit', value: 2 },
        { kind: 'stat_bonus', target: 'apIgnore', value: 2 }
    ])
}, 'Dois ataques numa só ação e a desvantagem dos inimigos no turno seguinte são do mestre; a ação gasta é premissa minha.'));

// ─── Segunda leva: o resto das habilidades ─────────────────────────────────────────────────────────────────────────────────────
// Habilidade sem ação no texto não gasta nenhuma (`execution` ausente). Efeito em outro combatente tica no começo do turno **dele**: um bônus de "1 rodada" dado a quem
// ainda vai agir dura 2, senão sairia antes de valer.

const SPELL_ELEMENTS = [ 'Fogo', 'Água', 'Ar', 'Terra', 'Eletricidade', 'Trevas', 'Luz', 'Não-Elemental', 'Sangue', 'Vácuo', 'Psíquico', 'Radiação', 'Explosão' ];
/** O que a Harmonia dá a quem está nela (o dono do estado e os aliados marcados) */
export const harmonyModifiers = (): AbilityEffect['modifiers'] => [
    { kind: 'damage_resistance', value: '100%', target: 'magico' },
    { kind: 'stat_bonus', target: 'test:attr:des', value: 3 },
    { kind: 'damage_dealt_bonus', value: '2d8', target: 'heal' }
];
/** Espíritos do Espiritista: no máximo dois ao mesmo tempo (Chamado dos Ancestrais) */
const spirit = (template: string) => ({ template, group: { name: 'espirito', max: 2 } });

// Especialista
add('class', 'Treinado', active({ cost: { mp: 1 }, limits: [ { per: 'dia', max: 3 }, { per: 'combate', max: 1 } ] }, 'O app cobra o MP e conta o uso ("uma vez por cena" = uma vez por combate); rolar o dado de novo e escolher é na mão.'));
add('class', 'Esforço', active({
    cost: { mp: 2 },
    effect: effect(turns(1), 'Esforço: +2 em testes de perícia.', [ { kind: 'stat_bonus', target: 'test', value: 2 } ])
}, 'Vale em todo teste de perícia até o começo do seu próximo turno, menos esquiva e resistência ("bloqueio de ataque"); o texto fala de um teste: tire o efeito depois dele. Acerto, dano e testes fora de combate são na mão.'));
add('class', 'Perspectiva', active({
    limits: [ { per: 'combate', max: 1 } ],
    effect: effect(COMBAT, 'Perspectiva: margem de crítico 1 menor no próximo ataque.', [ { kind: 'stat_bonus', target: 'critMargin', value: -1 } ], { consume: 'attack' })
}, 'Sai quando o mestre resolve o próximo ataque assistido; fora dele, tire o efeito na mão.'));

// Feiticeiro
add('class', 'Prevenção Mágica', auto([ { kind: 'areaSparesAllies' } ], 'Vale no ataque assistido de magia em área ou com vários alvos (os aliados marcados saem). Dano em área fora desse fluxo é do mestre.'));

// Bruxo
add('class', 'Anátema Elemental', active({
    limits: [ { per: 'dia', max: 5 } ],
    area: { affects: 'enemies', max: 1 },
    choices: SPELL_ELEMENTS.map(element => ({ id: normalizeSearchText(element), label: element, effect: effect(COMBAT, `Anátema Elemental: dano de ${element} dobrado.`, [ { kind: 'damage_vulnerability', value: '100%', element: element as CombatEffectElement } ]) }))
}, 'A duração (o texto não diz) é o fim do combate. "Cura o atacante ao usá-lo" fica com o mestre por enquanto (decisão do dono).'));
add('class', 'Inverter Polaridades', active({
    limits: [ { per: 'dia', max: 1 } ],
    area: { affects: 'any', max: 1 },
    effect: effect(turns(5), 'Polaridades invertidas: cura vira dano e dano vira cura.', [ { kind: 'flag', target: 'invert_vitals' } ])
}, 'Vale só em combate, por 5 turnos (decisão do dono, por enquanto); "uma rodada ou uma hora" fica para implementar depois. O ajuste rápido de vida do mestre não é invertido.'));
add('class', 'Recobro Maldito', active({
    limits: [ { per: 'dia', max: 3 } ],
    area: { affects: 'enemies', max: 3 },
    effect: effect(rounds(1), 'Recobro Maldito: quem causar dano a esta criatura recupera 2d10+5 LP.')
}, 'A cura de quem causa o dano é do mestre (botão Cura).'));

// Druida
add('class', 'Plano de Recuperação', active({
    limits: [ { per: 'dia', max: 3 } ],
    area: { affects: 'allies' },
    effect: effect(turns(3), 'Plano de recuperação: cura 2d4 LP por turno.', [], { tick: { kind: 'heal', dice: '2d4' } })
}, 'Quem está na área é você que marca. Impedir estados negativos e os 2d4 de dano em inimigos que entram são do mestre.'));
add('class', 'Peripécia', auto([ { kind: 'abilityDuration', ability: passiveKey('class', 'Plano de Recuperação'), amount: 5 } ], 'O raio de 9m e os +2 MP por teste bem-sucedido na área são do mestre.'));
add('class', 'Retaguarda', active({
    execution: 'Bônus',
    limits: [ { per: 'combate', max: 1 } ],
    area: { affects: 'enemies' },
    damage: { dice: '3d4', type: 'Não-Elemental', kind: 'magico' }
}, 'São os 3 orbes de um aliado fortalecido ou curado, somados num dano só em cada inimigo marcado; mais aliados, dividir os orbes entre alvos e os elementos são do mestre.'));
add('class', 'Vínculo Druídico', active({
    area: { affects: 'any', includeSelf: false, max: 3 },
    effect: effect(COMBAT, 'Vínculo druídico: o druida absorve até 10 de dano desta criatura (+1 MP por vez).')
}, 'A absorção é do mestre, no botão "Vínculos" do painel (Transferir LP do druida à criatura), com o +1 MP à mão: o app não propaga dano.'));
add('class', 'Fraternidade', active({
    limits: [ { per: 'dia', max: 3 } ],
    area: { affects: 'allies' },
    effect: effect(rounds(2), 'Fraternidade: +1 de dano; ao sofrer ataque, +2 LP e +1 MP.', [ { kind: 'damage_dealt_bonus', value: '1' } ])
}, 'Os +2 LP e +1 MP ao sofrer ataque são do mestre.'));

// Arcano
add('class', 'Magia Simbólica', auto([ { kind: 'castOption', id: 'symbolic', label: 'Magia Simbólica', hint: '+2 MP: a magia vira um símbolo (armadilha ou runa)', mp: 2 } ], 'Quando o símbolo dispara é do mestre.'));
add('class', 'Magia Furtiva', auto([ { kind: 'castBoost', option: 'symbolic', effect: { dice: [ '2d4' ], flat: 1 } } ]));
add('class', 'Adiar Magia', auto([ { kind: 'castOption', id: 'delay', label: 'Adiar Magia', hint: '+5 MP: a magia conjurada ativa no mesmo turno', mp: 5, note: 'Adiar Magia: ativa neste turno.' } ]));

// Ladino
add('class', 'Ataque Duplo', auto([ { kind: 'onResolve', on: 'miss', addPadrao: 1 } ], 'A ação Padrão extra vem quando o mestre resolve um ataque como erro, uma vez por rodada. Ataques silenciosos são do mestre.'));
add('class', 'Prejuízo', auto([
    { kind: 'critMargin', delta: -4, when: { targetDebuffed: true } },
    { kind: 'critMultiplier', value: 3, when: { stealthy: true } }
], 'O ×3 só vale onde o crítico é multiplicador (magia e arma sem fórmula própria de crítico) e acumula com o ×2 do Furtivo do ladino na arma.'));

// Comandante
add('subclass', 'Liderar', active({
    area: { affects: 'enemies', max: 1 },
    versus: 'allies',
    effect: effect(rounds(2), 'Liderar: +2 no acerto e +2d8 de dano contra o inimigo marcado.', [ { kind: 'stat_bonus', target: 'hit', value: 2 }, { kind: 'damage_dealt_bonus', value: '2d8', target: 'any' } ])
}, 'Marque o inimigo que você atacou no turno anterior (o app não confere); vale até o segundo começo de turno de cada aliado.'));

// Aniquilador
add('subclass', 'Força Implacável', active({
    cost: { mp: 7 },
    area: { affects: 'enemies', max: 1 },
    versus: 'self',
    stacks: 3,
    effect: effect(COMBAT, 'Força implacável: ignora 1d6 de AP do inimigo marcado.', [ { kind: 'stat_bonus', target: 'apIgnore', value: '1d6' } ])
}, 'Vale em todo ataque seu contra ele (o texto fala de corpo a corpo).'));
add('subclass', 'Frenesi de Batalha', auto([ {
    kind: 'onResolve', on: 'bigDamage', pct: 15,
    effect: effect(turns(2), 'Frenesi: +3d10 no próximo ataque corpo a corpo.', [ { kind: 'damage_dealt_bonus', value: '3d10', target: 'melee' } ], { consume: 'weapon' }),
    note: 'o golpe atordoa por 1 turno (Resistência Física nega): aplique o efeito'
} ], 'O atordoamento do golpe é do mestre.'));

// Conjurador
add('subclass', 'Sequela Perfeita', active({
    area: { affects: 'enemies', max: 1 },
    effect: effect(rounds(2), 'Sequela perfeita: +50% de dano mágico recebido.', [ { kind: 'damage_vulnerability', target: 'magico', value: '50%' } ])
}, 'Use depois de uma magia de dano de mais de 10 MP (o app não confere). O texto acaba no fim do seu próximo turno: tire o efeito se sobrar.'));
add('subclass', 'Carga Rúnica', active({
    area: { affects: 'enemies' },
    damage: { dice: '4d8', type: 'Não-Elemental', kind: 'magico' }
}, 'Use quando a runa detonar (até 3 turnos depois da magia) e marque quem estava a 10m; a runa em si é do mestre.'));

// Elementalista
add('subclass', 'Fúria Elemental', active({
    area: { affects: 'enemies', max: 1 },
    choices: [
        { id: 'fogo', label: 'Fogo', effect: effect(turns(2), 'Queimadura: 1d6 de fogo por turno.', [], { tick: { kind: 'damage', dice: '1d6' } }) },
        { id: 'agua', label: 'Água', effect: effect(rounds(2), 'Encharcado: deslocamento −6.', [ { kind: 'stat_penalty', target: 'displacement', value: 6 } ]) },
        { id: 'terra', label: 'Terra', effect: effect(turns(1), 'Atordoado (Resistência Física nega).', [ { kind: 'skip_turn' } ]) },
        { id: 'ar', label: 'Ar', effect: effect(turns(1), 'Derrubado (Reflexos evita).') }
    ]
}, 'Use depois de acertar com uma magia. Os testes que negam são do mestre; a duração do efeito de Água é premissa minha.'));
add('subclass', 'Manifestação Elemental', active({
    limits: [ { per: 'dia', max: 3 }, { per: 'combate', max: 1 } ],
    choices: [
        { id: 'fogo', label: 'Fogo', effect: effect(rounds(2), 'Forma de fogo: +1d12 de dano.', [ { kind: 'damage_dealt_bonus', value: '1d12', target: 'any' } ]) },
        { id: 'agua', label: 'Água', effect: effect(rounds(2), 'Forma de água: +2d8 de dano e cura 1d8 LP por turno.', [ { kind: 'damage_dealt_bonus', value: '2d8', target: 'any' } ], { tick: { kind: 'heal', dice: '1d8' } }) },
        { id: 'terra', label: 'Terra', effect: effect(rounds(2), 'Forma de terra: +5 AP e +3d8 de dano.', [ { kind: 'stat_bonus', target: 'ap', value: 5 }, { kind: 'damage_dealt_bonus', value: '3d8', target: 'any' } ]) },
        { id: 'ar', label: 'Ar', effect: effect(rounds(2), 'Forma de ar: deslocamento dobrado e +2d10 de dano.', [ { kind: 'stat_bonus', target: 'displacement', value: '100%' }, { kind: 'damage_dealt_bonus', value: '2d10', target: 'any' } ]) }
    ]
}, 'Do mestre: a aura de 3d6 (fogo), a resistência física (água: o texto não diz quanto) e a lentidão, a imunidade a atordoamento e o empurrão (terra), a vantagem nos testes de destreza (ar).'));

// Caoticista
add('subclass', 'Magia Instável', auto([
    { kind: 'castOption', id: 'chaos', label: 'Magia Instável', hint: '+3 MP: 1d6 sorteia o elemento do dano', mp: 3, table: [ 'Fogo', 'Água', 'Ar', 'Terra', 'Eletricidade', 'Trevas ou Luz' ], note: 'Magia Instável: o alvo tem desvantagem na resistência.' }
], 'Ligue só em magia de dano. A desvantagem na resistência do alvo e a escolha entre Trevas e Luz (o ataque segue com o elemento da magia) são do mestre.'));
add('subclass', 'Absorção Entrópica', auto([ {
    kind: 'onResolve', on: 'evadedSpell', restoreMp: '1d10',
    effect: effect(COMBAT, 'Energia absorvida: +2d8 na próxima magia de dano.', [ { kind: 'damage_dealt_bonus', value: '2d8', target: 'spell' } ], { consume: 'spell' })
} ], 'Vale quando o mestre resolve um ataque mágico inimigo como erro ou resistido, uma vez por rodada.'));
add('subclass', 'Zona de Anomalia Arcana', active({
    execution: 'Completa',
    cost: { mp: 20 },
    limits: [ { per: 'dia', max: 1 } ],
    area: { affects: 'any' },
    effect: effect({ unit: 'rodadas', dice: '1d4' }, 'Na zona de anomalia: 1d6 no começo do turno.')
}, 'A tabela de 1d6 no começo de cada turno é do mestre; quem entra depois também.'));

// Mestre (Monge)
add('subclass', 'Canhão de Ki Devastador', active({
    execution: 'Completa',
    limits: [ { per: 'dia', max: 1 } ],
    area: { affects: 'any', includeSelf: false },
    damage: { dice: '15d10', type: 'Não-Elemental', kind: 'magico' }
}, 'O empurrão (Resistência Física) e não poder gastar MP no próximo turno são do mestre.'));

// Necromante
add('subclass', 'Legião Profana', active({
    cost: { mp: 10 },
    summon: { template: 'lacaio-morto-vivo', count: 6, effect: effect(turns(3), 'Lacaio: dura 3 turnos.', []) }
}, 'Entram os 6 lacaios (o mestre tira os que não quiser). Quando a duração acaba o log avisa: tirar do combate e devolver 1d6 MP por lacaio restante são do mestre.'));
add('subclass', 'Vínculo Obscuro', active({ area: { affects: 'allies' } }, 'Transferir 1d6 LP é no botão "Vínculos" do painel do mestre; o reforço dos mortos-vivos é dele, à mão.'));

// Espiritista
add('subclass', 'Aliança Espectral', active({
    execution: 'Bônus',
    limits: [ { per: 'combate', max: 1 } ],
    choices: [
        { id: 'cura', label: 'Espírito de Cura', summon: spirit('espirito-de-cura') },
        { id: 'ataque', label: 'Espírito de Ataque', summon: spirit('espirito-de-ataque') }
    ]
}, 'A cura e o dano do espírito saem dos dados dele, em "Seus invocados"; quem os recebe é do mestre.'));
add('subclass', 'Chamado dos Ancestrais', active({
    choices: [
        { id: 'protetor', label: 'Espírito Protetor', area: { affects: 'allies', max: 1 }, effect: effect(COMBAT, 'Espírito protetor: +2 AP.', [ { kind: 'stat_bonus', target: 'ap', value: 2 } ]), summon: spirit('espirito-protetor') },
        { id: 'guerreiro', label: 'Espírito Guerreiro', summon: spirit('espirito-guerreiro') },
        { id: 'morte', label: 'Espírito da Morte', summon: spirit('espirito-da-morte') }
    ]
}, 'O dano do guerreiro e o da morte saem dos dados deles, em "Seus invocados". Os 2 LP por turno do Espírito da Morte e tirar o +2 AP se o protetor cair são do mestre.'));
add('subclass', 'Sustento Espiritual', active({ restore: { mp: '2' } }, 'Aperte quando um espírito curar um aliado ou ferir um inimigo (o app não detecta).'));

// Arauto
add('subclass', 'Vínculo Doloroso', active({
    execution: 'Completa',
    cost: { mp: 12 },
    area: { affects: 'enemies', max: 3 },
    effect: effect({ unit: 'rodadas', dice: '1d4' }, 'Elo sombrio: os outros vinculados sofrem 50% do dano deste como trevas.')
}, 'A propagação do dano é do mestre, no botão "Vínculos" do painel (Propagar metade): o app não propaga sozinho.'));
add('subclass', 'Ceifar a Essência', active({
    cost: { mp: 18 },
    limits: [ { per: 'dia', max: 1 } ],
    area: { affects: 'enemies', max: 1 },
    effect: effect(COMBAT, 'Maldição final: não recupera LP.', [ { kind: 'no_healing' } ])
}, 'A explosão de 10d8 quando o marcado cai é do mestre.'));

// Animante
add('subclass', 'Ciclo Vital', active({
    cost: { mp: 10 },
    area: { affects: 'allies', includeSelf: false, max: 1 },
    oncePerTarget: true,
    heal: { dice: '3d6' }
}, 'Use quando um aliado cair a 0 LP (o app não confere).'));
add('subclass', 'Fraternidade', active({
    limits: [ { per: 'dia', max: 3 }, { per: 'combate', max: 1 } ],
    area: { affects: 'allies' },
    effect: effect(rounds(2), 'Fraternidade: +1 de dano; ao sofrer ataque, +3 LP e +2 MP.', [ { kind: 'damage_dealt_bonus', value: '1' } ])
}, 'Os +3 LP e +2 MP ao sofrer ataque são do mestre; doar até 25 LP é no botão "Vínculos" do painel dele.'));
add('subclass', 'Animação', active({
    cost: { mp: 15 },
    summon: { template: 'magia-viva', labelled: true, effect: effect(rounds(2), 'Magia-viva: dura 2 rodadas.', []) },
    choices: [ 'Inteligente', 'Protetora', 'Combatente', 'Curadora', 'Guardiã', 'Espiritual' ].map(label => ({ id: normalizeSearchText(label), label }))
}, 'Combatente e Curadora rolam o dado em "Seus invocados"; o que cada tipo faz além disso e tirar a magia-viva quando a duração acaba são do mestre.'));

// Naturomante
add('subclass', 'Vanguarda', active({
    limits: [ { per: 'combate', max: 1 } ],
    area: { affects: 'enemies' },
    damage: { dice: '5d8', type: 'Não-Elemental', kind: 'magico' }
}, 'São os 5 orbes de um aliado fortalecido ou curado, somados num dano só em cada inimigo marcado; os elementos, mais aliados e o +1d4 deles são do mestre.'));
add('subclass', 'Vínculo Florido', active({ area: { affects: 'allies', includeSelf: false, max: 1 } }, 'Transferir 1d6 LP é no botão "Vínculos" do painel do mestre; reviver o aliado que caiu é na Cura dele.'));
add('subclass', 'Força da Vida', active({
    cost: { mp: 10 },
    limits: [ { per: 'combate', max: 1 } ],
    area: { affects: 'any' },
    effect: effect(rounds(1), 'Força da vida: recupera 2d8 LP.', [], { tick: { kind: 'heal', dice: '2d8' } }),
    enemyEffect: effect(rounds(1), 'Força da vida: 1d12 de dano.', [ { kind: 'disadvantage', target: 'attack' } ], { tick: { kind: 'damage', dice: '1d12' } })
}, 'O dano e a cura vêm no começo do turno de cada um; a desvantagem nos ataques dos inimigos nesse turno, o +2d8 dos invocados e os +10 MP e LP do final são do mestre.'));

// Protetor
add('subclass', 'Ecos de Raiva', auto([], 'A Fúria vem no turno seguinte. Conta ataques resolvidos e o botão Dano; dano de efeito por turno e o ajuste rápido não contam.'));
add('subclass', 'Impacto Devastador', auto([], 'O +1d20 sai no primeiro ataque com arma branca ao entrar em Fúria.'));
add('subclass', 'Fúria Implacável', auto([], 'Abaixo de 50% do LP a Fúria não acaba até você se curar.'));
add('subclass', 'Presença Tranquilizante', active({
    requiresState: 'calma',
    area: { affects: 'any' },
    heal: { dice: '2d6', alliesOnly: true },
    effect: effect(rounds(2), 'Presença tranquilizante: +2 em Agilidade e cura 1d4 LP por turno.', [ { kind: 'stat_bonus', target: 'test:agilidade', value: 2 } ], { tick: { kind: 'heal', dice: '1d4' } }),
    enemyEffect: effect(rounds(2), 'Presença tranquilizante: desvantagem nos ataques e -2 nas resistências.', [
        { kind: 'disadvantage', target: 'attack' },
        { kind: 'stat_penalty', target: 'test:res fisica', value: 2 },
        { kind: 'stat_penalty', target: 'test:res magica', value: 2 },
        { kind: 'stat_penalty', target: 'test:res mental', value: 2 }
    ])
}, 'Aperte ao entrar em Calma e marque quem está no raio de 5m. A cura de 1d4 vem no começo do turno de cada aliado.'));
add('subclass', 'Harmonia', active({
    requiresState: 'harmonia',
    area: { affects: 'allies', includeSelf: false },
    effect: effect(rounds(2), 'Harmonia: imune a dano mágico, +3 em testes de Destreza e +2d8 nas curas.', harmonyModifiers())
}, 'Você entra sozinho na terceira Calma seguida; aperte para marcar os aliados no raio de 10m. No fim, todos curam 3d8 e perdem as condições debilitantes. O +2d8 vale nas curas por magia e por habilidade; o botão Cura é do mestre.'));
add('subclass', 'Aura Serena', active({
    area: { affects: 'allies' },
    effect: effect(COMBAT, 'Aura serena: +2 em RES Mental e cura 1 LP por turno.', [ { kind: 'stat_bonus', target: 'test:res mental', value: 2 } ], { tick: { kind: 'heal', dice: '1' } })
}, 'Quem está a 10m é você que marca; se você cair, o mestre tira os efeitos.'));

// Guardião
add('subclass', 'Fúria da Natureza', active({
    cost: { mp: 18 },
    limits: [ { per: 'dia', max: 1 } ],
    effect: effect(rounds(2), 'Fera mágica: VIG e DES +2, +25 LP temporários, ataques desarmados de 6d10, dois ataques por ação.')
}, 'O app cobra o MP e marca a forma; os números são na mão.'));

// Arquimago
add('subclass', 'Anulação Mágica', active({ cost: { mp: 8 } }, 'O app cobra o MP; o teste de FOC contra a RES Mágica e cancelar a magia são do mestre.'));

// Glifomante
add('subclass', 'Glifo de Proteção', active({
    cost: { mp: 8 },
    choices: [
        { id: 'alarme', label: 'Glifo de Alarme' },
        { id: 'explosivo', label: 'Glifo Explosivo (disparou)', area: { affects: 'enemies' }, damage: { dice: '5d8', type: 'Não-Elemental', kind: 'magico' } },
        { id: 'imobilizar', label: 'Glifo de Imobilização (disparou)', area: { affects: 'enemies', max: 1 }, effect: effect(turns(2), 'Imobilizado (Reflexos evita).', [ { kind: 'flag', target: 'no_movement' } ]) }
    ]
}, 'O app cobra quando você usa (inscrever ou disparar é um uso só); o elemento do explosivo e o teste de Reflexos são do mestre.'));
add('subclass', 'Sentinela Rúnica', active({
    execution: 'Completa',
    cost: { mp: 12 },
    summon: { template: 'golem-arcano', effect: effect({ unit: 'turnos', dice: '1d6' }, 'Golem: dura 1d6 turnos.', []) }
}, 'Quando a duração acaba o log avisa: tirar o golem do combate é do mestre.'));
add('subclass', 'Selo do Arcanista Supremo', active({
    execution: 'Completa',
    cost: { mp: 20 },
    limits: [ { per: 'dia', max: 1 } ],
    choices: [
        { id: 'fortalecer', label: 'Selo de Fortalecimento', area: { affects: 'allies' }, effect: effect(turns(5), 'Selo de fortalecimento: cura 2d6 LP por turno e vantagem nos ataques.', [ { kind: 'advantage', target: 'attack' } ], { tick: { kind: 'heal', dice: '2d6' } }) },
        { id: 'suprimir', label: 'Selo de Supressão', area: { affects: 'enemies' }, effect: effect(turns(5), 'Selo de supressão: deslocamento pela metade; sem magias de nível 3 ou mais.', [ { kind: 'stat_penalty', target: 'displacement', value: '50%' } ]) }
    ]
}, 'Quem está no círculo é você que marca; barrar magias de nível 3 ou mais é do mestre.'));

// Espectro
add('subclass', 'Assassino Etéreo', active({
    cost: { mp: 8 },
    effect: effect(turns(1), 'Assassino etéreo: o próximo ataque ignora o AP.', [ { kind: 'flag', target: 'ignore_ap' } ], { consume: 'attack' })
}, 'Use antes de um ataque furtivo; trocar o dano para mágico (resistências) é do mestre.'));

// Embusteiro
add('subclass', 'Imagem Espelhada', active({ execution: 'Padrão', cost: { mp: 6 }, summon: { template: 'imagem-espelhada' } }, 'O teste de Percepção (DT 15) e tirar a duplicata quando atingida ou depois de 1 minuto são do mestre.'));
add('subclass', 'Passo do Enganador', active({
    execution: 'Movimento',
    cost: { mp: 8 },
    effect: effect(turns(1), 'Passo do enganador: vantagem no próximo ataque.', [ { kind: 'advantage', target: 'attack' } ], { consume: 'attack' })
}, 'Trocar de lugar e o teste de Resistência Mental do alvo são do mestre.'));
add('subclass', 'Fantasma da Traição', active({
    execution: 'Completa',
    cost: { mp: 18 },
    limits: [ { per: 'dia', max: 1 } ],
    area: { affects: 'enemies', max: 1 },
    effect: effect({ unit: 'turnos', dice: '1d4' }, 'Ilusão: vê os aliados como inimigos.')
}, 'O teste de Resistência Mental (se passar, tire o efeito) e quem ele ataca são do mestre.'));

/** Por que cada habilidade que continua só em texto não foi automatizada */
const OWNER_TEXT = 'Só texto por decisão do dono.';
const LATER = 'Só texto por enquanto (decisão do dono, 04/12/2026).';
const textOnly: Array<[ PassiveSource, string, string ]> = [
    ...[ 'Afluência', 'Fazer Poção', 'Contato Astral' ].map((name): [ PassiveSource, string, string ] => [ 'class', name, OWNER_TEXT ]),
    ...[ 'Perspicácia', 'Caminho do Ermo', 'Espírito da Caçada', 'Mimetismo Feral' ].map((name): [ PassiveSource, string, string ] => [ 'subclass', name, OWNER_TEXT ]),
    ...[ 'Maldição', 'Preferência', 'Sucessão', 'Cura Reveladora' ].map((name): [ PassiveSource, string, string ] => [ 'class', name, LATER ])
];

export const TEXT_ONLY_REASONS: ReadonlyMap<string, string> = new Map(textOnly.map(([ source, name, reason ]) => [ passiveKey(source, name), reason ]));

/** Todas as passivas estruturadas, por chave */
export const PASSIVE_CATALOG: ReadonlyMap<string, PassiveDef> = new Map(
    entries.map(([ source, name, entry ]) => {
        const key = passiveKey(source, name);
        return [ key, { ...entry, key, source, name } ] as const;
    })
);

/** A definição estruturada da habilidade, ou `undefined` se ela é só texto */
export const findPassive = (source: PassiveSource, name: string): PassiveDef | undefined => PASSIVE_CATALOG.get(passiveKey(source, name));

export const findPassiveByKey = (key: string): PassiveDef | undefined => PASSIVE_CATALOG.get(key);
