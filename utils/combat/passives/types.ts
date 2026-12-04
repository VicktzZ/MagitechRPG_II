import type { CombatEffectModifier } from '@models';
import type { AreaSpec } from '../sides';

/**
 * Passivas de classe e subclasse no combate assistido. As 120 habilidades de `constants/skills.ts` (48 de classe, 72 de subclasse) são só prosa; este catálogo diz o que o
 * app faz com cada uma:
 *  - **automática**: vale sozinha, em toda rolagem ou no cálculo do mestre (dados a mais no dano, custo de MP, AP, resistência...);
 *  - **ativada**: o jogador aciona (gasta MP e ação, conta usos, põe um efeito sobre si ou cura a si mesmo);
 *  - **texto**: o app só mostra a descrição; quem aplica é o mestre.
 * Só a primeira leva (36 habilidades) é estruturada; o resto é `texto` por padrão e basta acrescentar uma entrada ao catálogo para ligar uma nova.
 */

/** `item` são os itens ORM do inventário (`orm.ts`) */
export type PassiveSource = 'class' | 'subclass' | 'item';

export type PassiveMode = 'automatica' | 'ativada' | 'texto';

/** Estado do personagem que decide se uma regra vale agora */
export interface PassiveCondition {
    /** LP atual de no máximo X% do máximo */
    lpAtMostPct?: number;
    /** LP atual abaixo de X% do máximo */
    lpBelowPct?: number;
    /** LP atual de no máximo X pontos */
    lpAtMost?: number;
    /** Está com o efeito Furtivo */
    stealthy?: boolean;
    /** O alvo ainda não agiu no combate (primeira rodada, depois dele na ordem) */
    targetNotActed?: boolean;
    /** O alvo está em estado negativo (qualquer efeito de debuff ou de dano) */
    targetDebuffed?: boolean;
}

/** O que a regra soma ao dano ou à cura de uma rolagem */
export interface PassiveExtra {
    /** Dados a mais, cada um "XdY" */
    dice?: string[];
    /** Dados a mais do **mesmo tipo** do dano rolado (a arma: o primeiro dado da fórmula; a magia: cada segmento de dano ou cura) */
    sameDie?: number;
    /** Valor fixo */
    flat?: number;
    /** Soma o valor de uma perícia, de um atributo ou o LP atual */
    plus?: 'Luta' | 'attr:foc' | 'currentLp';
}

export interface WeaponFilter {
    /** Só arma branca (corpo a corpo) */
    melee?: boolean;
    /** Só arma de fogo ou de longa distância */
    ranged?: boolean;
}

export interface SpellFilter {
    /** Só magia da categoria Ataque */
    attack?: boolean;
    /** `nonElemental` (Não-Elemental), `mastery` (o elemento da maestria da ficha), `notMastery` (qualquer outro) ou o nome de um elemento */
    element?: 'nonElemental' | 'mastery' | 'notMastery' | string;
    /** Nível da magia */
    level?: number;
    /** Subtipo do `type` da magia ("conjurado", "sustentado"...) */
    subtype?: string;
}

export type PassiveRule =
    /** Soma ao dano da arma */
    | { kind: 'weaponDamage'; weapon?: WeaponFilter; extra: PassiveExtra; when?: PassiveCondition }
    /** Soma ao dano ou à cura do efeito da magia (ao "Efetuar") */
    | { kind: 'spellEffect'; spell?: SpellFilter; extra: PassiveExtra; when?: PassiveCondition }
    /** Soma ao teste de magia ao conjurar: d20 de vantagem e/ou valor fixo */
    | { kind: 'spellHit'; spell?: SpellFilter; advantages?: number; flat?: number }
    /** Soma ao custo de MP da magia (negativo reduz); `freeMasteryExtra` tira o MP extra da Maestria do nível 4 */
    | { kind: 'spellCost'; delta: number; freeMasteryExtra?: boolean; spell?: SpellFilter }
    /** Magia de execução Completa gasta a ação Padrão (ORMC) */
    | { kind: 'fullAsStandard' }
    /** Segunda magia de ação Bônus ou de Movimento na mesma rodada; a de Movimento cobra no turno seguinte (AVORM) */
    | { kind: 'secondCast' }
    /** Vantagem na rolagem de iniciativa */
    | { kind: 'initiative'; advantages: number }
    /** Bônus de estatística de combate (AP, deslocamento) */
    | { kind: 'stat'; stat: 'ap' | 'displacement'; flat: number; when?: PassiveCondition }
    /** Marcador (terreno difícil não atrapalha) */
    | { kind: 'flag'; flag: 'terrain_immunity' }
    /** Resistência ao dano recebido: `against` é a natureza do ataque, `element` restringe a um elemento (`mastery` = o da maestria da ficha) */
    | { kind: 'defense'; against: 'magico' | 'fisico' | 'mental' | 'any'; pct: number; element?: 'mastery' | string }
    /** Dano que o personagem causa a mais, em % */
    | { kind: 'dealtPct'; pct: number; when?: PassiveCondition }
    /** Regenera a cada turno dele, enquanto a condição valer, até um teto em % do máximo */
    | { kind: 'turnRegen'; stat: 'lp'; dice: string; when: PassiveCondition; untilPct: number }
    /** Ação extra enquanto furtivo: ao entrar em furtividade no turno dele (`enter`) ou no começo do turno (`turnStart`) */
    | { kind: 'stealthActions'; on: 'enter' | 'turnStart'; add: { padrao?: number; movimento?: number } }
    /** Baixa a margem de crítico do ataque do personagem (`delta` negativo: −1 faz a margem 19; ver `critical.ts`); `scope` limita à arma ou à magia, sem ele vale nas duas */
    | { kind: 'critMargin'; delta: number; scope?: 'weapon' | 'spell'; spell?: SpellFilter; when?: PassiveCondition }
    /** Sobe o multiplicador do crítico (×3 do Furtivo do ladino); só vale onde o crítico é multiplicador: magia e arma sem fórmula própria de crítico (`effect.critValue`) */
    | { kind: 'critMultiplier'; value: number; scope?: 'weapon' | 'spell'; spell?: SpellFilter; when?: PassiveCondition }
    /** Ataque em área de magia não pega os aliados (Prevenção Mágica) */
    | { kind: 'areaSparesAllies' }
    /** Muda a duração do efeito de outra habilidade (Peripécia no Plano de Recuperação); `ability` é a chave dela */
    | { kind: 'abilityDuration'; ability: string; amount: number }
    /** Soma ao efeito da conjuração que ligou a opção `option` (Magia Furtiva sobre a Magia Simbólica) */
    | { kind: 'castBoost'; option: string; effect: PassiveExtra }
    /**
     * Gatilho na resolução de um ataque pelo mestre (`resolveTriggers.ts`), no máximo uma vez por rodada: `miss` = o ataque dele errou; `bigDamage` = sofreu num ataque `pct`% ou mais
     * do LP máximo; `evadedSpell` = uma magia inimiga não lhe causou dano. O que dá: ações Padrão, MP rolado e/ou um efeito sobre ele
     */
    | { kind: 'onResolve'; on: 'miss' | 'bigDamage' | 'evadedSpell'; pct?: number; addPadrao?: number; restoreMp?: string; effect?: AbilityEffect; note?: string }
    /** Lembrete que o mestre vê na resolução do ataque (a regra depende de dado ou de escolha dele) */
    | { kind: 'reminder'; side: 'defender' | 'attacker'; text: string }
    /**
     * Metamagia: opção que o jogador **liga na hora de conjurar** (Intensificação Mágica, Estágio Quatro). Paga `mp` a mais (`mpLevel4` no nível 4), soma `effect` ao dano ou à cura do
     * efeito (ao "Efetuar") e baixa a margem de crítico da conjuração em `critMarginDelta` (negativo). `lastStageOnly` só vale no último estágio da magia; `maxSpellLevel` limita o nível.
     */
    | { kind: 'castOption'; id: string; label: string; hint: string; mp: number; mpLevel4?: number; lastStageOnly?: boolean; maxSpellLevel?: number; effect?: PassiveExtra; critMarginDelta?: number; note?: string; table?: string[] }
    /** Conjuração Rápida: a magia de nível até `maxLevel` (Padrão ou Completa) gasta a ação Bônus, uma vez por turno */
    | { kind: 'quickCast'; maxLevel: number }
    /** Teia da Realidade: duas magias de nível até `maxLevel` com uma ação só; cada uma custa `extraMp` a mais e gasta o limite de MP por turno */
    | { kind: 'twinCast'; maxLevel: number; extraMp: number }
    /** Fixação Mágica: a magia fixada pode ser conjurada um estágio à frente do liberado, com `testDice` no teste; no estágio máximo soma `maxStageDamage` ao dano. O alvo é invulnerável a ela */
    | { kind: 'fixation'; testDice: string; maxStageDamage: number }
    /** Magia Guiada: `die` de dano por acerto consecutivo da mesma magia no mesmo alvo, até `maxHits` acertos */
    | { kind: 'guidedHits'; die: string; maxHits: number };

export type AbilityExecution = 'Padrão' | 'Bônus' | 'Movimento' | 'Reação' | 'Completa';

export interface AbilityLimit {
    /** `dia` vale até o mestre renovar (descanso); `combate` recomeça a cada combate */
    per: 'dia' | 'combate';
    max: number;
}

/** O efeito que a habilidade ativada põe sobre o personagem */
export interface AbilityEffect {
    /** Duração: `turnos` conta nos turnos dele, `rodadas` nas rodadas, `combate` vai até o fim do combate. `dice` ("1d4") é rolado pelo servidor ao usar */
    duration: { unit: 'turnos' | 'rodadas' | 'combate'; amount?: number; dice?: string };
    description: string;
    /** Modificadores no formato do catálogo de efeitos (`damage_dealt_bonus`, `stat_bonus`, `advantage`, `flag`...) */
    modifiers: CombatEffectModifier[];
    /** Cura ou dano a cada tick do efeito (o mesmo tick dos efeitos do catálogo: no começo do turno de quem o tem, nos que duram rodadas ou o combate) */
    tick?: { kind: 'heal' | 'damage'; dice: string };
    /** Só um alvo de cada vez: usar a habilidade de novo tira o efeito dos alvos anteriores (Maldição Debilitante: "apenas uma criatura por vez") */
    exclusive?: boolean;
    /** Sai depois do próximo ataque de quem o carrega que o mestre resolver: qualquer um (`attack`), só de arma ou só de magia */
    consume?: 'attack' | 'weapon' | 'spell';
}

/** Estados do Monge (ver `utils/combat/states.ts`) */
export type CombatState = 'calma' | 'furia' | 'divino' | 'harmonia';

export const STATE_LABEL: Record<CombatState, string> = { calma: 'Calma', furia: 'Fúria', divino: 'Divino', harmonia: 'Harmonia' };

/** Invocado que a habilidade põe no combate, sob o controle de quem usa (ver `utils/combat/summonByAbility.ts`) */
export interface AbilitySummon {
    /** ID do modelo em `SUMMON_TEMPLATES` */
    template: string;
    /** Quantos entram (sem o campo, um) */
    count?: number;
    /** Efeito que cada invocado leva: é a contagem da duração (quando expira, o mestre tira o invocado) */
    effect?: AbilityEffect;
    /** Quantos invocados desse grupo o personagem controla ao mesmo tempo */
    group?: { name: string; max: number };
    /** O nome do invocado leva a variação escolhida ("Magia-Viva: Curadora") */
    labelled?: boolean;
}

export interface AbilityChoice {
    id: string;
    label: string;
    summon?: AbilitySummon;
    effect?: AbilityEffect;
    /** Área, dano e efeito nos inimigos próprios da variação (sem eles valem os da habilidade) */
    area?: AreaSpec;
    damage?: AbilityDamage;
    enemyEffect?: AbilityEffect;
}

/** Dano que a habilidade causa nos alvos marcados: o servidor rola uma vez e cria um ataque para o mestre confirmar em cada alvo (sem teste de acerto) */
export interface AbilityDamage {
    dice: string;
    /** Elemento ou tipo do dano ("Não-elemental") */
    type: string;
    kind: 'magico' | 'fisico' | 'mental';
}

/**
 * Quando a reação vale, em relação ao ataque que o personagem sofre. `now` vale já (paga ao reagir); as outras são **armadas**: o jogador declara antes de o mestre resolver e
 * o custo só é pago se a condição se cumprir na resolução (senão a reação some sem gastar nada).
 *  - `miss`: o ataque errou · `missMelee`: errou e era corpo a corpo · `damaged`: o dano passou de zero · `dodged`: a esquiva anulou o dano ·
 *  - `damagedMeleeNoDodge`: levou dano corpo a corpo sem esquivar (não se defendeu ou resistiu)
 */
export type ReactionWhen = 'now' | 'miss' | 'missMelee' | 'damaged' | 'dodged' | 'damagedMeleeNoDodge';

/** Um contra-ataque: o personagem ganha uma oportunidade de atacar quem o atacou, com bônus (ver `Combat.opportunities`) */
export interface CounterSpec {
    /** Soma ao acerto */
    hitBonus?: number;
    /** O acerto vale como crítico garantido */
    guaranteedCrit?: boolean;
    /** O contra-ataque acerta sozinho (Estado de Calma) */
    autoHit?: boolean;
    /** Dados a mais no dano ("6d6") */
    extraDice?: string;
    /** Só arma branca (corpo a corpo), como o ataque de oportunidade de sempre; `false` deixa qualquer arma */
    meleeOnly?: boolean;
    /** Efeito que o alvo do contra-ataque recebe quando ele acerta (Xeque-Mate: estado de choque) */
    onHit?: AbilityEffect;
}

/** O que a reação faz no ataque (copiado do catálogo para o ataque pendente pelo servidor: o cliente não manda efeito nenhum) */
export type ReactionEffect =
    /** AP a mais contra este ataque (Barreira de Ki: +10) */
    | { kind: 'apBonus'; value: number }
    /** Reduz o dano que o ataque causa, em % (Metamorfose Adaptativa: 50) */
    | { kind: 'damagePct'; pct: number }
    /** O ataque erra automaticamente (Xeque-Mate) */
    | { kind: 'autoMiss' }
    /** Abre um contra-ataque contra quem atacou */
    | { kind: 'counter'; counter: CounterSpec }
    /** Lembrete que só o mestre vê (o que o app não faz sozinho) */
    | { kind: 'note'; text: string };

export interface ReactionSpec {
    when: ReactionWhen | ReactionWhen[];
    effects: ReactionEffect[];
}

export interface AbilityActivation {
    /** A ação que gasta; sem o campo (o texto da habilidade não diz) não gasta nenhuma */
    execution?: AbilityExecution;
    /** Só se usa naquele estado, uma vez por entrada nele */
    requiresState?: CombatState;
    /** Naquele estado vale este efeito no lugar do normal, e o estado dura mais um turno */
    whenState?: { state: CombatState; effect: AbilityEffect };
    /** LP que quem usa perde a cada tick enquanto mantém o efeito */
    upkeep?: { lp: number };
    summon?: AbilitySummon;
    damage?: AbilityDamage;
    /** Efeito nos alvos do outro lado, em área que pega qualquer um (os do mesmo lado recebem `effect`) */
    enemyEffect?: AbilityEffect;
    /** Recupera LP e/ou MP de quem usa (dados) */
    restore?: { lp?: string; mp?: string };
    /** Cada alvo só uma vez por combate */
    oncePerTarget?: boolean;
    /**
     * A área marca **um inimigo** e o efeito fica em quem usa (`self`) ou nos aliados dele (`allies`), valendo **só contra esse inimigo**
     */
    versus?: 'self' | 'allies';
    /** Quantas vezes o efeito acumula no mesmo alvo (sem isto, usar de novo troca o anterior) */
    stacks?: number;
    /**
     * A habilidade é uma **reação a um ataque** ("reagir" no cartão do jogador atacado, `react_attack`): não se ativa pelo quadrado da seção Ações, só enquanto um ataque contra
     * o personagem espera o mestre. O custo, a ação e os limites são os de sempre.
     */
    reaction?: ReactionSpec;
    cost?: { mp?: number; allMp?: boolean };
    limits?: AbilityLimit[];
    /** Cura o próprio personagem: `dice` e, opcionalmente, o valor do atributo Foco. Com `area`, cura cada alvo marcado, com a própria rolagem */
    heal?: { dice: string; plusFoc?: boolean; alliesOnly?: boolean };
    /** Efeito sobre o personagem (se não houver `choices`). Com `area`, sobre cada alvo marcado */
    effect?: AbilityEffect;
    /**
     * A habilidade pega outros combatentes (aura, cura em grupo, maldição num alvo): quem usa marca quem foi atingido, o servidor confere o lado (`sides.ts`) e aplica a cura e o
     * efeito a cada um. O app não mede distância. Sem `area` a habilidade é só de quem a usa.
     */
    area?: AreaSpec;
    /** O jogador escolhe uma das variações (Postura Bestial) */
    choices?: AbilityChoice[];
}

export interface PassiveDef {
    /** Chave estável: `class:bom de briga` */
    key: string;
    source: PassiveSource;
    name: string;
    mode: PassiveMode;
    rules?: PassiveRule[];
    activation?: AbilityActivation;
    /** O que o app não faz da habilidade e continua com o mestre */
    pending?: string;
}

/** As entradas do catálogo, sem a chave (ela é montada de `source` + `name`) */
export type PassiveEntry = Omit<PassiveDef, 'key' | 'source' | 'name'>;

/** O que a rota do combate devolve ao cliente quando o jogador usa uma habilidade ativada (a cura é rolada no servidor; o cliente só a mostra no chat) */
export interface AbilityUseResult {
    key: string;
    name: string;
    choice: string | null;
    cost: number;
    /** Vazio quando a habilidade não gasta ação */
    execution: string;
    heal: { notation: string; display: string; total: number; applied: number } | null;
    /** O dano rolado da habilidade (o mestre confirma em cada alvo) */
    damage?: { notation: string; display: string; total: number } | null;
    effect: { name: string; description: string } | null;
    /** Em habilidade de área: quem foi atingido e quanto cada um recuperou (a cura é rolada por alvo) */
    targets?: Array<{ id: string; name: string; healed?: number }>;
    /** Em habilidade de área com cura: a rolagem de cada alvo, para o cliente mandar um cartão de dados por alvo ao chat */
    heals?: Array<{ id: string; name: string; notation: string; display: string; total: number; applied: number }>;
    message: string;
}

export interface AbilityUseResponse {
    success: boolean;
    message?: string;
    warnings?: string[];
    ability?: AbilityUseResult;
}
