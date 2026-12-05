/**
 * Buffs e debuffs temporários que o mestre põe numa ficha: LP, MP e AP máximos e perícias.
 *
 * O ajuste é aplicado **no próprio valor gravado** (máximo e perícia), então barras, cura, combate e rolagens já o respeitam
 * sem saber dele. `reductions` guarda quanto está **tirado** de cada coisa (positivo = debuff, **negativo = buff**), para devolver
 * depois. O pedido diz o **total** (não uma variação): repetir o mesmo pedido não aplica duas vezes, e 0 desfaz.
 *
 * LP e MP atuais não sobem com buff nem cura; quando o máximo cai, são cortados para caber nele, mas o que já passava do máximo
 * (Sobrecura, Sobremana) continua. O AP é armadura: o atual anda junto com o máximo, na ida e na volta.
 */

export const REDUCIBLE_STATS = [
    { key: 'maxLp', current: 'lp', label: 'LP máximo' },
    { key: 'maxMp', current: 'mp', label: 'MP máximo' },
    { key: 'maxAp', current: 'ap', label: 'AP máximo' }
] as const;

export type ReducibleStat = typeof REDUCIBLE_STATS[number]['key'];

export type TempReductions = Partial<Record<ReducibleStat, number>> & { expertises?: Record<string, number> };

const MAX_REDUCTION = 9999;
const MAX_EXPERTISES = 100;

const asRecord = (value: unknown): Record<string, unknown> =>
    (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});

const isAmount = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && Math.abs(value) <= MAX_REDUCTION;

const toNumber = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

/** O que está tirado (positivo) ou somado (negativo) na ficha agora; zeros ficam de fora */
export function readReductions(sheet: unknown): TempReductions {
    const stored = asRecord(asRecord(sheet)['reductions']);
    const result: TempReductions = {};

    for (const { key } of REDUCIBLE_STATS) {
        const amount = toNumber(stored[key]);
        if (amount !== 0) result[key] = amount;
    }

    const expertises = Object.entries(asRecord(stored['expertises'])).filter(([ , amount ]) => toNumber(amount) !== 0);
    if (expertises.length > 0) result.expertises = Object.fromEntries(expertises) as Record<string, number>;

    return result;
}

/** O pedido do cliente, conferido; `null` se algo está fora do formato (inteiros de -9999 a 9999) */
export function parseReductionRequest(body: unknown): TempReductions | null {
    const source = asRecord(body);
    const allowed: string[] = [ ...REDUCIBLE_STATS.map(stat => stat.key), 'expertises' ];
    const keys = Object.keys(source);
    if (keys.length === 0 || keys.some(key => !allowed.includes(key))) return null;

    const result: TempReductions = {};
    for (const { key } of REDUCIBLE_STATS) {
        const amount = source[key];
        if (amount === undefined) continue;
        if (!isAmount(amount)) return null;
        result[key] = amount;
    }

    if (source['expertises'] !== undefined) {
        const entries = Object.entries(asRecord(source['expertises']));
        if (entries.length > MAX_EXPERTISES || entries.some(([ , amount ]) => !isAmount(amount))) return null;
        result.expertises = Object.fromEntries(entries) as Record<string, number>;
    }

    return result;
}

export interface ReductionPlan {
    /** Os campos da ficha a gravar (caminhos de campo) */
    fields: Record<string, unknown>;
    /** Como ficam as reduções depois do pedido */
    reductions: TempReductions;
}

/** Leva a ficha do que está reduzido agora para o que o pedido quer. O que o pedido não cita fica como está */
export function planReductions(sheet: unknown, wanted: TempReductions): ReductionPlan {
    const source = asRecord(sheet);
    const stats = asRecord(source['stats']);
    const reductions = readReductions(sheet);
    const fields: Record<string, unknown> = {};

    for (const { key, current } of REDUCIBLE_STATS) {
        const target = wanted[key];
        if (target === undefined) continue;

        const have = reductions[key] ?? 0;
        // Não tira mais do que a ficha tem: assim a devolução volta exatamente ao número de antes
        const original = toNumber(stats[key]) + have;
        const next = Math.min(target, Math.max(0, original));
        if (next === have) continue;

        const max = original - next;
        const before = toNumber(stats[current]);
        const over = Math.max(0, before - toNumber(stats[key]));
        const after = current === 'ap'
            ? Math.max(0, before - (next - have))
            : next > have ? Math.min(before, Math.max(0, max) + over) : before;

        fields[`stats.${key}`] = max;
        if (after !== before) fields[`stats.${current}`] = after;

        if (next !== 0) reductions[key] = next;
        else delete reductions[key];
    }

    if (wanted.expertises) {
        const expertises = { ...asRecord(source['expertises']) };
        const taken = { ...reductions.expertises };
        let changed = false;

        for (const [ name, next ] of Object.entries(wanted.expertises)) {
            const expertise = expertises[name];
            const have = taken[name] ?? 0;
            if (!expertise || next === have) continue;

            const record = asRecord(expertise);
            expertises[name] = { ...record, value: toNumber(record['value']) + have - next };
            if (next !== 0) taken[name] = next;
            else delete taken[name];
            changed = true;
        }

        if (changed) {
            fields['expertises'] = expertises;
            if (Object.keys(taken).length > 0) reductions.expertises = taken;
            else delete reductions.expertises;
        }
    }

    if (Object.keys(fields).length > 0) fields['reductions'] = reductions;

    return { fields, reductions };
}

/** "LP máximo −10", "Luta +2": o que está mexido, para mostrar na tela */
export function describeReductions(reductions: TempReductions): string[] {
    const signed = (amount: number): string => (amount > 0 ? `−${amount}` : `+${-amount}`);
    return [
        ...REDUCIBLE_STATS.flatMap(({ key, label }) => (reductions[key] ? [ `${label} ${signed(reductions[key]!)}` ] : [])),
        ...Object.entries(reductions.expertises ?? {}).map(([ name, amount ]) => `${name} ${signed(amount)}`)
    ];
}
