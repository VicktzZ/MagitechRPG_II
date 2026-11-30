import type { ExtraSpec } from './passives/rolls'

/**
 * Ataque leve (regra do dono): um ataque com a arma como ação **Bônus**, com **metade dos dados e do dano adicional**.
 * De cada `NdF` sai metade da quantidade; sobrando um dado (N ímpar), ele entra com metade das faces (1d8 vira 1d4,
 * 3d6 vira 1d6+1d3). Valor fixo cai pela metade, arredondado para baixo.
 */

const SIMPLE_FORMULA = /^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/i

/** A fórmula pela metade; `null` quando ela não é uma soma simples de dados e números (aí quem rola corta o total) */
export function halveDiceFormula(formula: string): string | null {
    const clean = formula.replace(/\s+/g, '')
    if (!SIMPLE_FORMULA.test(clean)) return null

    const parts: string[] = []
    for (const term of clean.match(/[+-]?[^+-]+/g) ?? []) {
        const sign = term.startsWith('-') ? '-' : '+'
        const body = term.replace(/^[+-]/, '')
        const dice = /^(\d*)d(\d+)$/i.exec(body)

        if (!dice) {
            const flat = Math.floor(Number(body) / 2)
            if (flat > 0) parts.push(`${sign}${flat}`)
            continue
        }

        const count = Number(dice[1] || 1)
        const faces = Number(dice[2])
        if (count >= 2) parts.push(`${sign}${Math.floor(count / 2)}d${faces}`)
        if (count % 2 === 1) parts.push(`${sign}1d${Math.max(1, Math.floor(faces / 2))}`)
    }

    return parts.join('').replace(/^\+/, '') || '0'
}

/** O dano adicional (passivas, habilidades) também vai pela metade */
export const halveExtraSpec = (spec: ExtraSpec): ExtraSpec => ({
    source: spec.source,
    dice: spec.dice.map(dice => halveDiceFormula(dice) ?? dice).filter(dice => dice !== '0'),
    flat: Math.trunc(spec.flat / 2),
    sameDie: Math.floor(spec.sameDie / 2)
})
