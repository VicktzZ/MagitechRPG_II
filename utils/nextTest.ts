/**
 * Buff ou debuff que o mestre põe só no **próximo teste** que o jogador rolar (`charsheet.nextTest`). Ao contrário de `tempReductions.ts`,
 * nada é aplicado no valor gravado: o número soma na rolagem e é apagado. Positivo é buff, negativo é debuff.
 * `all` vale no próximo teste de qualquer tipo; `expertises.<nome>` espera o próximo teste daquela perícia.
 */

export interface NextTest {
    all?: number;
    expertises?: Record<string, number>;
}

const MAX_BONUS = 9999;
const MAX_EXPERTISES = 100;

const asRecord = (value: unknown): Record<string, unknown> =>
    (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});

const isAmount = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && Math.abs(value) <= MAX_BONUS;

const clean = (all: unknown, expertises: unknown): NextTest => {
    const result: NextTest = {};
    if (isAmount(all) && all !== 0) result.all = all;
    const entries = Object.entries(asRecord(expertises)).filter(([ , amount ]) => isAmount(amount) && amount !== 0);
    if (entries.length > 0) result.expertises = Object.fromEntries(entries) as Record<string, number>;
    return result;
};

export function readNextTest(sheet: unknown): NextTest {
    const stored = asRecord(asRecord(sheet)['nextTest']);
    return clean(stored['all'], stored['expertises']);
}

/** O pedido do mestre (o total que deve ficar esperando); `null` se algo está fora do formato */
export function parseNextTest(body: unknown): NextTest | null {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    const source = asRecord(body);
    if (Object.keys(source).some(key => key !== 'all' && key !== 'expertises')) return null;
    if (source['all'] !== undefined && !isAmount(source['all'])) return null;
    const entries = Object.values(asRecord(source['expertises']));
    if (entries.length > MAX_EXPERTISES || !entries.every(isAmount)) return null;
    return clean(source['all'], source['expertises']);
}

/** Quanto este teste leva e o que continua esperando. Sem perícia (teste por atributo), só o `all` entra */
export function takeNextTest(sheet: unknown, expertise: string): { amount: number; rest: NextTest } {
    const { all = 0, expertises = {} } = readNextTest(sheet);
    const own = Object.prototype.hasOwnProperty.call(expertises, expertise) ? expertises[expertise]! : 0;
    const others = Object.fromEntries(Object.entries(expertises).filter(([ name ]) => name !== expertise));
    return { amount: all + own, rest: clean(0, others) };
}

/** "Qualquer teste +2", "Luta −1": o que está esperando, para a tela */
export function describeNextTest(next: NextTest): string[] {
    const signed = (amount: number): string => (amount > 0 ? `+${amount}` : `−${-amount}`);
    return [
        ...(next.all ? [ `Qualquer teste ${signed(next.all)}` ] : []),
        ...Object.entries(next.expertises ?? {}).map(([ name, amount ]) => `${name} ${signed(amount)}`)
    ];
}

/** A nota que vai ao chat junto da rolagem */
export const nextTestNote = (amount: number): string => `próximo teste ${amount > 0 ? '+' : '−'}${Math.abs(amount)}`;
