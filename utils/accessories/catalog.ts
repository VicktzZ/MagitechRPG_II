/**
 * Catálogo dos acessórios do livro (tabelas coladas pelo dono em 30/11/2026). Os nomes são os de `constants/dataTypes.ts`, que as
 * fichas já gravam. Os preços são uma inferência dentro das faixas do livro (científicos ¥40 000 a ¥250 000, mágicos ¥80 000 a
 * ¥350 000), na unidade interna da loja (40 = ¢40 = ¥40 000), pelo quanto cada um muda o jogo.
 */

export type AccessoryTarget = 'weapon' | 'armor'
export type AccessorySchool = 'scientific' | 'magic'
/** Onde um acessório de arma pode entrar; sem `uses`, em qualquer arma */
export type WeaponUse = 'melee' | 'firearm' | 'longrange'

export interface ArmorBonus {
    ap?: number
    maxLp?: number
    maxMp?: number
    /** Metros de deslocamento */
    displacement?: number
    /** Kg de capacidade de carga */
    capacity?: number
    expertises?: Record<string, number>
}

export interface AccessoryDef {
    name: string
    school: AccessorySchool
    price: number
    weight: number
    /** O que o app faz sozinho e o que fica com o mestre */
    summary: string
    uses?: readonly WeaponUse[]
    /** Dados somados ao dano e ao crítico */
    damage?: string
    /** Somado ao teste de acerto */
    hit?: number
    /** Regra que mexe na própria arma (`index.ts`) */
    special?: 'die-up' | 'extra-die' | 'hollow-point' | 'piercing' | 'guided' | 'range-up' | 'short-barrel' | 'magazine' | 'element' | 'magic-hit'
    /** Aviso que vai ao chat quando o dano é rolado */
    onHit?: string
    /** Bônus permanentes na ficha de quem tem a armadura */
    bonus?: ArmorBonus
    /** Vale em combate, na proposta do ataque que o mestre confirma */
    combat?: 'damage-reduction' | 'element-resistance' | 'true-sight'
    /** Quantas cópias a mesma peça aceita (1 se não dito) */
    copies?: number
    /** Fora do sorteio da loja (não está no livro) */
    notForSale?: boolean
}

const RANGED: readonly WeaponUse[] = ['firearm', 'longrange']
const MELEE: readonly WeaponUse[] = ['melee']
const FIREARM: readonly WeaponUse[] = ['firearm']

const sci = (name: string, price: number, weight: number, summary: string, extra: Partial<AccessoryDef> = {}): AccessoryDef =>
    ({ name, school: 'scientific', price, weight, summary, ...extra })
const magic = (name: string, price: number, weight: number, summary: string, extra: Partial<AccessoryDef> = {}): AccessoryDef =>
    ({ name, school: 'magic', price, weight, summary, ...extra })

export const WEAPON_ACCESSORIES: readonly AccessoryDef[] = [
    sci('Gravitron', 250, 4, '+3d6 de dano. Destruir portas e paredes fica com o mestre.', { uses: MELEE, damage: '3d6' }),
    sci('Nanomáquinas', 180, 2, 'Ação livre, uma vez por turno: troca entre arma branca e de fogo (a outra forma é combinada com o mestre).'),
    sci('Cano/Lâmina Estriada', 120, 1, 'O dado da arma sobe um grau (com duas, o d12 vira d20).', { special: 'die-up', copies: 2 }),
    sci('Espinhos/Lâmina de Tungstênio', 100, 1.5, '+2d4 de dano.', { uses: MELEE, damage: '2d4' }),
    sci('Electrochip', 130, 0.5, 'O dano se espalha para até 3 criaturas a 6 m (aviso no chat; o mestre aplica).', { uses: MELEE, onHit: 'Electrochip: o dano se espalha para até 3 criaturas a até 6 m' }),
    sci('Lasering', 140, 0.5, '+1d10 de dano. Cortar metais e portas fica com o mestre.', { uses: MELEE, damage: '1d10' }),
    sci('Nióbio sônico', 200, 2, 'Ao acertar, o alvo fica atordoado por 1 turno (aviso no chat).', { uses: MELEE, onHit: 'Nióbio sônico: o alvo fica atordoado por 1 turno' }),
    sci('Silenciador', 70, 0.8, 'Os disparos não tiram da furtividade (o mestre aplica).', { uses: FIREARM }),
    sci('Pente estendido', 80, 1.2, 'Aumenta a capacidade do pente conforme o tipo da arma.', { uses: FIREARM, special: 'magazine' }),
    sci('Mira', 90, 1, 'Alcance um grau maior.', { uses: RANGED, special: 'range-up' }),
    sci('Cano curto', 80, 0.5, 'Arma de fogo pesada vira leve; escopeta passa a usar uma mão.', { uses: FIREARM, special: 'short-barrel' }),
    sci('Ponta de tungstênio', 130, 1, '+1 dado do mesmo tipo no dano.', { uses: RANGED, special: 'extra-die' }),
    sci('Munição explosiva', 220, 2, '+3d10 de dano numa área de 3 m x 3 m (os alvos são marcados no ataque).', { uses: RANGED, damage: '3d10', onHit: 'Munição explosiva: explode numa área de 3 m x 3 m' }),
    sci('Munição perfurante', 150, 1, 'Margem de crítico 1 menor (2 em longo alcance).', { uses: RANGED, special: 'piercing' }),
    sci('Ponta oca', 150, 1, 'O crítico ganha mais uma vez o dado da arma (sem crítico próprio, o multiplicador sobe 1).', { uses: RANGED, special: 'hollow-point' }),
    sci('Empunhadura', 120, 1, '+3 no teste de acerto.', { uses: RANGED, hit: 3 }),
    sci('Munição teleguiada', 230, 0.5, 'Sempre acerta; 1 dado a menos, dado um grau menor (mínimo d4) e −5; o acerto usa Tecnologia.', { uses: RANGED, special: 'guided' }),
    sci('Cabo de borracha', 40, 0.3, 'Sacar a arma é ação livre (o mestre aplica).'),
    sci('Lanterna', 45, 0.5, 'Ação livre: ofusca (−3 no acerto de quem ataca, ou −3 na defesa do alvo; o mestre aplica).'),
    sci('Polímero Treliçado', 100, 0, 'Sem efeito no livro.', { notForSale: true }),
    magic('Switch Elemental', 120, 0.2, 'O dano da arma passa a ser do elemento escolhido.', { special: 'element' }),
    magic('CNT', 350, 1.5, 'A arma flutua e ataca como ação livre (o mestre aplica); o acerto usa Magia. Ocupa o espaço mágico e deixa só 1 científico.', { special: 'magic-hit' }),
    magic('Chip mágico', 220, 0.5, 'Guarda uma magia que sai junto do ataque (o mestre aplica).'),
    magic('Correntes mágicas', 160, 1, 'Arremessável a 6 m, com um dado a mais quando arremessada (o mestre aplica).', { uses: MELEE }),
    magic('Repetidor', 280, 1, 'Um ataque extra no turno; no turno seguinte não ataca (o mestre aplica).'),
    magic('Paralisante', 250, 1.5, 'Ao acertar, rola 1d4 no chat: par paralisa o alvo por 1 turno.'),
    magic('Espaços adicionais', 200, 1, '+2 espaços científicos; não cabe outro mágico.')
]

export const ARMOR_ACCESSORIES: readonly AccessoryDef[] = [
    sci('Revestimento de Tungstênio', 150, 2, '+2 de AP.', { bonus: { ap: 2 } }),
    sci('Polímero de Estireno', 140, 2, '+10 de LP máximo.', { bonus: { maxLp: 10 } }),
    sci('Exoesqueleto mecânico', 250, 4, '+3 de AP, +6 m de deslocamento e +2 em Atletismo.', { bonus: { ap: 3, displacement: 6, expertises: { Atletismo: 2 } } }),
    sci('DCA', 220, 1, '+3 em Furtividade. A invisibilidade de 3 minutos fica com o mestre.', { bonus: { expertises: { Furtividade: 3 } } }),
    sci('Sistema de Temperamento', 70, 1, 'Imune a frio ou calor extremo (o mestre aplica).'),
    sci('Compartimentos Extras', 50, 0, '+6 kg de capacidade de carga.', { bonus: { capacity: 6 } }),
    sci('Visão noturna', 200, 1, 'Visão verdadeira (nos cálculos do ataque).', { combat: 'true-sight' }),
    sci('Sistema de Auto-Reparo', 100, 2, 'A armadura é inquebrável (o mestre aplica).'),
    sci('SSC', 250, 1.5, 'Status negativos duram 1 turno e imunidade a ataques desprevenidos (o mestre aplica).'),
    magic('Switch Elemental', 150, 0.5, '50% de resistência ao elemento escolhido.', { combat: 'element-resistance' }),
    magic('Espaços Adicionais', 120, 0.5, '+1 espaço científico; não cabe outro mágico.'),
    magic('Restauração Mágica', 180, 1.5, 'Magias de cura curam +2d8 em quem veste (o mestre aplica).'),
    magic('DSD', 350, 2, 'Todo dano recebido cai 5.', { combat: 'damage-reduction' }),
    magic('Reservatório de Mana', 220, 3, '+10 de MP máximo.', { bonus: { maxMp: 10 } }),
    magic('SAM', 300, 2.5, '+2 em Agilidade. A segunda ação de movimento fica com o mestre.', { bonus: { expertises: { Agilidade: 2 } } })
]

export const accessoriesFor = (target: AccessoryTarget): readonly AccessoryDef[] =>
    target === 'weapon' ? WEAPON_ACCESSORIES : ARMOR_ACCESSORIES

export const findAccessory = (target: AccessoryTarget, name: string): AccessoryDef | undefined =>
    accessoriesFor(target).find(each => each.name.toLowerCase() === name.trim().toLowerCase())
