/**
 * Limite de MP por turno.
 *
 * Um personagem só pode gastar em magias, em cada rodada de combate (o gasto zera quando
 * a rodada vira, ou seja, quando todos os presentes passaram o turno), até:
 *
 *     ⌈(Nível + Foco) × peso da classe⌉ + Nível de ORM   (+ bônus de perks/mestre)
 *
 * O peso (`MP_LIMIT_WEIGHT`) segue o MP base da classe; sem classe (e criaturas) vale 0,5.
 *
 * É independente do MP máximo: o MP máximo continua sendo o teto total, e o limite
 * só impede despejar o pool inteiro em um único turno. Fora do combate não há limite.
 */

export interface MpLimitSheet {
    level?: number | null
    ORMLevel?: number | null
    /** Bônus ao limite por turno (perks/mestre) — o valor base é calculado, não salvo */
    mpLimit?: number | null
    /** Nome da classe; decide o peso do limite */
    class?: unknown
    attributes?: { foc?: number | null } | null
    /** Fichas de sistemas customizados não usam Foco/ORM */
    systemId?: string | null
}

const toInt = (value: unknown): number => {
    const n = Number(value)
    return Number.isFinite(n) ? Math.floor(n) : 0
}

/** Peso de cada classe, em centésimos (inteiro: 20 × 0.35 em ponto flutuante passaria de 7 e o ⌈⌉ daria 8) */
export const MP_LIMIT_WEIGHT: Readonly<Record<string, number>> = {
    Arcano: 70, Feiticeiro: 65, Bruxo: 60, Druida: 50, Especialista: 50, Monge: 40, Ladino: 40, Combatente: 35
}
const DEFAULT_WEIGHT = 50

/** Parte calculada do limite: ⌈(Nível + Foco) × peso da classe⌉ + Nível de ORM */
export function calculateBaseMpLimit(level: unknown, foc: unknown, ormLevel: unknown, className?: unknown): number {
    const weight = MP_LIMIT_WEIGHT[String(className)] ?? DEFAULT_WEIGHT
    const lvl = Math.max(0, toInt(level))
    const focus = Math.max(0, toInt(foc))
    const orm = Math.max(0, toInt(ormLevel))
    return Math.ceil(((lvl + focus) * weight) / 100) + orm
}

/** Limite total por turno: parte calculada + bônus (`mpLimit`) */
export function getMpLimit(sheet: MpLimitSheet): number {
    const base = calculateBaseMpLimit(sheet.level, sheet.attributes?.foc, sheet.ORMLevel, sheet.class)
    return base + Math.max(0, toInt(sheet.mpLimit))
}

/**
 * Se o limite vale para esta ficha. Não vale no Roguelite (fichas nascem com nível,
 * ORM e Foco zerados), em sistemas customizados, nem em fichas ainda sem nível/ORM
 * (o cálculo daria 0 e bloquearia qualquer magia).
 */
export function isMpLimitEnforced(sheet: MpLimitSheet, campaignMode?: string | null): boolean {
    if (campaignMode === 'Roguelite') return false
    if (sheet.systemId) return false
    return calculateBaseMpLimit(sheet.level, sheet.attributes?.foc, sheet.ORMLevel, sheet.class) > 0
}

/** O que o limite de uma criatura usa: nível e Foco (a criatura não tem Nível de ORM) */
export interface MpLimitCreature {
    level?: number | null
    attributes?: { foc?: number | null } | null
}

/** Limite de MP por turno de uma criatura personalizada: ⌈(Nível + Foco) ÷ 2⌉, sem ORM */
export function getCreatureMpLimit(creature: MpLimitCreature): number {
    return calculateBaseMpLimit(creature.level, creature.attributes?.foc, 0)
}

/** Criatura também tem limite de MP por turno, menos no Roguelite e quando o cálculo daria 0 (criatura sem nível e sem Foco) */
export function isCreatureMpLimitEnforced(creature: MpLimitCreature, campaignMode?: string | null): boolean {
    if (campaignMode === 'Roguelite') return false
    return getCreatureMpLimit(creature) > 0
}

export interface MpSpendInput {
    /** MP já gasto nesta rodada */
    spent: number
    /** MP desta conjuração; negativo estorna (conjuração que falhou) */
    amount: number
    limit: number
    enforced: boolean
    /** Liberado pelo mestre até a rodada virar */
    override?: boolean
}

export type MpSpendResult =
    | { allowed: true; spent: number }
    | { allowed: false; spent: number; limit: number; message: string }

export function formatMpLimitExceeded(spent: number, amount: number, limit: number): string {
    const remaining = Math.max(0, limit - spent)
    return `Limite de MP por turno excedido: você já gastou ${spent} de ${limit} MP (restam ${remaining}) e esta conjuração custa ${amount} MP.`
}

/**
 * Decide se uma conjuração cabe no limite. Conta o gasto bruto: recuperar MP durante
 * o turno NÃO devolve limite (evita loops com magias de recuperação).
 */
export function evaluateMpSpend({ spent, amount, limit, enforced, override = false }: MpSpendInput): MpSpendResult {
    const current = Math.max(0, toInt(spent))
    const cost = toInt(amount)

    if (cost < 0) {
        return { allowed: true, spent: Math.max(0, current + cost) }
    }

    if (enforced && !override && current + cost > limit) {
        return { allowed: false, spent: current, limit, message: formatMpLimitExceeded(current, cost, limit) }
    }

    return { allowed: true, spent: current + cost }
}
