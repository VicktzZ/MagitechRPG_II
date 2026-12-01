import { MANA_RECOVERY_SPELLS } from '../../scripts/data/manaRecoverySpells'
import { REACTION_SPELLS } from '../../scripts/data/reactionSpells'
import { SHIELD_SPELLS } from '../../scripts/data/shieldSpells'
import { UTILITY_SUPPORT_MOVEMENT_SPELLS } from '../../scripts/data/utilitySupportMovementSpells'
import { getSpellCategories, SPELL_CATEGORIES, SPELL_TYPE_FILTER } from '../spellCategory'
import { grantsShield } from '../spellShield'

const gives = (text: string): boolean => grantsShield({ stages: [text] })
const OTHERS = [...MANA_RECOVERY_SPELLS, ...REACTION_SPELLS, ...UTILITY_SUPPORT_MOVEMENT_SPELLS]

describe('categoria Sobrescudo', () => {
    it('reconhece ganho de AP temporário e sobrescudo no texto', () => {
        for (const text of [
            'Você recebe +2 de AP temporário por 1 turno.',
            'Aliados ganham +1 de AP.',
            'O raio passa a 6m e o bônus de AP a +2.',
            'Concede um sobreescudo de 4.',
            'Você ganha 3 pontos de armadura.',
            'Aumenta o AP do aliado em 2.'
        ]) {
            expect([text, gives(text)]).toEqual([text, true])
        }
    })

    it('não conta quem só ignora, reduz ou recupera AP', () => {
        for (const text of [
            'Causa 1d6 de dano (ignora AP).',
            'O inimigo marcado sofre -1 de AP.',
            'O AP do alvo cai em 2.',
            'O ataque precisa superar o AP do alvo.',
            'Você recupera 2d6 de LP.'
        ]) {
            expect([text, gives(text)]).toEqual([text, false])
        }
    })

    it('o filtro "Tipo" oferece a categoria e acha a magia pelo texto, somada à categoria dela', () => {
        expect(SPELL_CATEGORIES).toContain('Sobrescudo')
        const old = { type: 'Defesa (imediato)', stages: ['Você recebe +2 de AP temporário.'] }
        expect(SPELL_TYPE_FILTER.getValue(old)).toEqual(['Defesa', 'Sobrescudo'])
        expect(SPELL_TYPE_FILTER.getValue({ type: 'Ataque (imediato)', stages: ['1d6 de dano.'] })).toEqual(['Ataque'])
        expect(SPELL_TYPE_FILTER.getValue({ type: 'Sobrescudo (contínuo)', stages: old.stages })).toEqual(['Sobrescudo'])
    })

    it('lote novo: ids e nomes sem repetir, todas na categoria, 3 estágios e no máximo uma rolagem por estágio', () => {
        expect(SHIELD_SPELLS).toHaveLength(20)
        for (const spell of SHIELD_SPELLS) expect(spell.type.includes('(sustentado')).toBe(spell.stages[0].includes('concentração'))
        const taken = new Set(OTHERS.flatMap(spell => [spell.id, spell.name.toLowerCase()]))
        expect(new Set(SHIELD_SPELLS.flatMap(spell => [spell.id, spell.name.toLowerCase()])).size).toBe(
            SHIELD_SPELLS.length * 2
        )
        for (const spell of SHIELD_SPELLS) {
            expect(taken.has(spell.id) || taken.has(spell.name.toLowerCase())).toBe(false)
            expect(getSpellCategories(spell.type)).toEqual(['Sobrescudo'])
            expect(grantsShield(spell)).toBe(true)
            expect(spell.stages).toHaveLength(3)
            for (const stage of spell.stages) expect((stage.match(/\dd\d/g) ?? []).length).toBeLessThanOrEqual(1)
        }
    })

    it('nos lotes que o repo tem, mapeia só as magias que dão AP', () => {
        expect(OTHERS.filter(grantsShield).map(spell => spell.name)).toEqual([
            'Núcleo Geotérmico',
            'Passo Guardião',
            'Couraça Adaptativa',
            'Último Suspiro',
            'Estandarte de Luz',
            'Estratégia Perfeita'
        ])
    })
})
