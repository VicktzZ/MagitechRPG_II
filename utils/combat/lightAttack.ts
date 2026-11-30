/**
 * Ataque leve (regra do dono): um ataque com a arma como ação **Bônus** que causa **25% do dano**. O dano é rolado inteiro (dados,
 * acréscimos, crítico e Furtivo) e só o total é cortado, para baixo, com mínimo 1.
 */

export const LIGHT_ATTACK_RATIO = 0.25

export const lightDamage = (total: number): number => Math.max(1, Math.floor(total * LIGHT_ATTACK_RATIO))
