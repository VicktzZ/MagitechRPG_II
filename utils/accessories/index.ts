/**
 * Regras dos acessórios: onde cabem, quantos cabem, como mudam a arma ou a armadura e o que dão à ficha. Puro.
 * Premissas (o livro não diz): arma de energia corpo a corpo vale como branca, as demais como de fogo; arma mágica ou especial
 * só aceita os acessórios de "qualquer arma".
 */
import { accessoriesFor, findAccessory, type AccessoryDef, type AccessoryTarget, type ArmorBonus, type WeaponUse } from './catalog'

export * from './catalog'

export const NO_ACCESSORIES_LABEL = 'Não possui acessórios'

const text = (value: unknown): string => String(value ?? '')
const plain = (value: unknown): string => text(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const num = (value: unknown): number => (Number.isFinite(Number(value)) ? Number(value) : 0)
const round = (value: number): number => Math.round(value * 100) / 100

export function weaponUse(weapon: Record<string, any>): WeaponUse | null {
    const categ = plain(weapon['categ'])
    if (categ.includes('branca')) return 'melee'
    if (categ.includes('fogo')) return 'firearm'
    if (categ.includes('longo alcance')) return 'longrange'
    if (categ.includes('energia')) return plain(weapon['range']).includes('corpo') ? 'melee' : 'firearm'
    return null
}

/** O acessório serve nesta peça? (armadura aceita todos os de armadura) */
export function fitsItem(target: AccessoryTarget, def: AccessoryDef, item: Record<string, any>): boolean {
    if (target === 'armor' || !def.uses) return true
    const use = weaponUse(item)
    return use !== null && def.uses.includes(use)
}

/** Quantos científicos e mágicos cabem, dado o que já foi escolhido; devolve o motivo da recusa ou `null` */
function slotError(target: AccessoryTarget, names: readonly string[]): string | null {
    const defs = names.map(name => findAccessory(target, name)!)
    const scientific = defs.filter(def => def.school === 'scientific').length
    const magical = defs.length - scientific

    if (names.some(name => plain(name) === 'espacos adicionais')) {
        const limit = target === 'weapon' ? 5 : 3
        if (magical > 1) return 'Com Espaços Adicionais não cabe outro acessório mágico'
        return scientific > limit ? `Com Espaços Adicionais cabem no máximo ${limit} científicos` : null
    }
    if (target === 'weapon' && names.includes('CNT')) {
        if (magical > 1) return 'Com o CNT não cabe outro acessório mágico'
        return scientific > 1 ? 'Com o CNT cabe só 1 acessório científico' : null
    }

    // Arma: 3 científicos, ou 2 e 1 mágico, ou 2 mágicos. Armadura: 2 científicos, ou 1 e 1 mágico
    const limits = target === 'weapon' ? [3, 2, 0] : [2, 1]
    const limit = limits[magical]
    if (limit === undefined) return target === 'weapon' ? 'Cabem no máximo 2 acessórios mágicos' : 'Armadura aceita só 1 acessório mágico'
    return scientific > limit ? `Com ${magical} mágico(s) cabem no máximo ${limit} científico(s)` : null
}

/** Confere a lista inteira: acessório conhecido, que serve na peça, sem repetir além do permitido e dentro dos espaços */
export function validateAccessories(target: AccessoryTarget, names: readonly string[], item: Record<string, any>): string | null {
    for (const name of names) {
        const def = findAccessory(target, name)
        if (!def) return `Acessório desconhecido: ${name}`
        if (!fitsItem(target, def, item)) return `${def.name} não pode ser colocado nesta arma`
        if (names.filter(each => each === name).length > (def.copies ?? 1)) return `${def.name} não pode ser repetido assim`
    }
    if (names.includes('Revestimento de Tungstênio') && names.includes('Exoesqueleto mecânico'))
        return 'O Exoesqueleto não acumula com o Revestimento de Tungstênio'
    return slotError(target, names)
}

/** A lista como a ficha grava, sem o marcador "Não possui acessórios" */
export function accessoryNames(value: unknown): string[] {
    const list = Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value) : value ? [value] : []
    return list.map(String).filter(name => name && name !== NO_ACCESSORIES_LABEL)
}

// ─── Fórmulas de dano ─────────────────────────────────────────────────────────────────────────────────────────────

export interface Formula {
    dice: Array<{ count: number; faces: number }>
    flat: number
}

export function parseFormula(formula: unknown): Formula | null {
    const clean = text(formula).replace(/\s+/g, '')
    if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/i.test(clean)) return null
    const result: Formula = { dice: [], flat: 0 }
    for (const term of clean.match(/[+-]?[^+-]+/g) ?? []) {
        const sign = term.startsWith('-') ? -1 : 1
        const body = term.replace(/^[+-]/, '')
        const dice = /^(\d*)d(\d+)$/i.exec(body)
        if (dice) result.dice.push({ count: Number(dice[1] || 1) * sign, faces: Number(dice[2]) })
        else result.flat += sign * Number(body)
    }
    return result
}

/** Junta dados iguais, na ordem em que aparecem: 2d10 + 1d10 = 3d10 */
export function formatFormula({ dice, flat }: Formula): string {
    const merged: Formula['dice'] = []
    for (const each of dice) {
        const same = merged.find(other => other.faces === each.faces)
        if (same) same.count += each.count
        else merged.push({ ...each })
    }
    const body = merged
        .filter(each => each.count !== 0)
        .map((each, index) => `${each.count < 0 ? '-' : index > 0 ? '+' : ''}${Math.abs(each.count)}d${each.faces}`)
        .join('')
    if (!body) return String(flat)
    return flat === 0 ? body : `${body}${flat > 0 ? '+' : '-'}${Math.abs(flat)}`
}

const LADDER = [4, 6, 8, 10, 12, 20]

function stepDie(faces: number, steps: 1 | -1): number {
    const index = LADDER.indexOf(faces)
    if (index === -1) return faces
    return LADDER[Math.min(LADDER.length - 1, Math.max(0, index + steps))]!
}

/** As regras que mexem no dado da própria arma, na ordem: estriada, ponta de tungstênio e munição teleguiada */
function transformDice(formula: Formula, names: readonly string[]): Formula {
    const dice = formula.dice.map(each => ({ ...each }))
    let flat = formula.flat

    const grooves = names.filter(name => findAccessory('weapon', name)?.special === 'die-up').length
    for (let copy = 0; copy < grooves; copy++) {
        // d12 para d20 só com a segunda cópia
        for (const each of dice) if (!(copy === 0 && each.faces === 12)) each.faces = stepDie(each.faces, 1)
    }
    const has = (special: AccessoryDef['special']): boolean => names.some(name => findAccessory('weapon', name)?.special === special)
    if (has('extra-die') && dice[0]) dice[0].count += 1
    if (has('guided') && dice[0]) {
        dice[0].count = Math.max(1, dice[0].count - 1)
        for (const each of dice) each.faces = stepDie(each.faces, -1)
        flat -= 5
    }
    return { dice, flat }
}

/**
 * O dano e o crítico da arma depois das regras de dado dos acessórios (os dados somados, como +3d6, entram à parte).
 * Fórmula que não é uma soma simples fica como está
 */
export function transformDamage(damage: string, critical: string, names: readonly string[]): { damage: string; critical: string; critMultiplierBonus: number } {
    const parsedDamage = parseFormula(damage)
    const parsedCritical = parseFormula(critical)
    const nextDamage = parsedDamage ? transformDice(parsedDamage, names) : null
    let nextCritical = parsedCritical ? transformDice(parsedCritical, names) : null
    const hollow = names.some(name => findAccessory('weapon', name)?.special === 'hollow-point')

    if (hollow && nextCritical && nextDamage) nextCritical = { dice: [...nextCritical.dice, ...nextDamage.dice], flat: nextCritical.flat }

    return {
        damage: nextDamage ? formatFormula(nextDamage) : damage,
        critical: nextCritical ? formatFormula(nextCritical) : critical,
        critMultiplierBonus: hollow && !critical.trim() ? 1 : 0
    }
}

// ─── Arma ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const RANGES = ['Corpo-a-corpo', 'Curto (3m)', 'Padrão (9m)', 'Médio (18m)', 'Longo (30m)', 'Ampliado (90m)', 'Visível']

export const rangeUp = (range: unknown): string => {
    const index = RANGES.indexOf(text(range))
    return index === -1 ? text(range) : RANGES[Math.min(RANGES.length - 1, index + 1)]!
}

/** Balas a mais do Pente estendido, pelo tipo (ou pelo nome) da arma */
export function magazineBonus(weapon: Record<string, any>): number {
    const kind = plain(weapon['weaponKind'] || weapon['name'])
    if (kind.includes('revolver')) return 2
    if (kind.includes('submetralhadora')) return 8
    if (kind.includes('escopeta')) return 3
    if (kind.includes('precisao') || kind.includes('carabina')) return 2
    if (kind.includes('fuzil')) return 8
    if (kind.includes('rifle')) return 2
    return kind.includes('pistola') ? 6 : 0
}

/**
 * As mudanças dos acessórios que não são dano, acerto, margem nem peso (essas vão em `AccessoryMod`). Parte sempre dos valores
 * originais da arma (`base`), para tirar um acessório desfazer o que ele fez
 */
export function weaponTraits(base: Record<string, any>, names: readonly string[], element?: string): Record<string, any> {
    const defs = names.flatMap(name => findAccessory('weapon', name) ?? [])
    const has = (special: AccessoryDef['special']): boolean => defs.some(def => def.special === special)
    const shotgun = plain(base['weaponKind'] || base['name']).includes('escopeta')
    const hitExpertise = has('magic-hit') ? 'Magia' : has('guided') ? 'Tecnologia' : ''

    return {
        range: has('range-up') ? rangeUp(base['range']) : base['range'],
        categ: has('short-barrel') ? text(base['categ']).replace('(Pesada)', '(Leve)') : base['categ'],
        kind: has('short-barrel') && shotgun && base['kind'] === 'Duas mãos' ? 'Padrão' : base['kind'],
        magazineSize: has('magazine') && num(base['magazineSize']) > 0 ? num(base['magazineSize']) + magazineBonus(base) : base['magazineSize'],
        effectType: has('element') && element ? element : base['effectType'],
        bonus: hitExpertise || base['bonus'],
        hitExpertise,
        autoHit: has('guided'),
        paralyzing: defs.some(def => def.name === 'Paralisante'),
        onHitNotes: defs.flatMap(def => def.onHit ?? [])
    }
}

/** A redução da margem de crítico da Munição perfurante */
export const piercingMargin = (weapon: Record<string, any>): number => (weaponUse(weapon) === 'longrange' ? 2 : 1)

/** Os avisos que vão ao chat quando o dano da arma é rolado; o Paralisante rola o 1d4 aqui */
export function accessoryHitLines(weapon: Record<string, any>, random: () => number = Math.random): string[] {
    const lines: string[] = [...(Array.isArray(weapon['onHitNotes']) ? (weapon['onHitNotes'] as string[]) : [])]
    if (weapon['paralyzing']) {
        const roll = Math.floor(random() * 4) + 1
        lines.push(`Paralisante: 1d4 = ${roll}, ${roll % 2 === 0 ? 'o alvo fica paralisado por 1 turno' : 'sem efeito'}`)
    }
    return lines
}

// ─── Armadura e ficha ─────────────────────────────────────────────────────────────────────────────────────────────

export function armorBonusOf(names: readonly string[]): ArmorBonus {
    const total: ArmorBonus = { ap: 0, maxLp: 0, maxMp: 0, displacement: 0, capacity: 0, expertises: {} }
    for (const name of names) {
        const bonus = findAccessory('armor', name)?.bonus
        if (!bonus) continue
        for (const key of ['ap', 'maxLp', 'maxMp', 'displacement', 'capacity'] as const) total[key] = num(total[key]) + num(bonus[key])
        for (const [expertise, value] of Object.entries(bonus.expertises ?? {}))
            total.expertises![expertise] = num(total.expertises![expertise]) + value
    }
    return total
}

const listLine = (target: AccessoryTarget, name: string, element?: string): string => {
    const def = findAccessory(target, name)
    const chosen = element && (def?.special === 'element' || def?.combat === 'element-resistance') ? ` (${element})` : ''
    return `• ${name}${chosen}: ${def?.summary ?? ''}`
}

/** A armadura com os acessórios: AP e peso somados, e o que ela dá à ficha guardado em `accessoryBonus` */
export function equipArmor(armor: Record<string, any>, names: readonly string[], element?: string): Record<string, any> {
    if (names.length === 0) return { ...armor, accessories: [] }
    const bonus = armorBonusOf(names)
    const baseAp = num(armor['ap'] ?? armor['value'])
    const weight = names.reduce((sum, name) => sum + num(findAccessory('armor', name)?.weight), num(armor['weight']))

    return {
        ...armor,
        ap: baseAp + num(bonus.ap),
        // `value` é o AP nas armaduras do catálogo; quando é outra coisa (preço), fica
        ...(num(armor['value']) === baseAp ? { value: baseAp + num(bonus.ap) } : {}),
        weight: round(weight),
        accessories: [...names],
        accessoryBonus: bonus,
        ...(element ? { accessoryElement: element } : {}),
        description: [text(armor['description']).trim(), `Acessórios:\n${names.map(name => listLine('armor', name, element)).join('\n')}`]
            .filter(Boolean)
            .join('\n\n')
    }
}

/** O caminho de volta de `equipArmor`, para usar uma armadura já montada como modelo de outra sem somar os acessórios duas vezes */
export function unequipArmor(armor: Record<string, any>): Record<string, any> {
    if (!armor['accessoryBonus']) return armor
    const names = accessoryNames(armor['accessories'])
    const ap = num(armorBonusOf(names).ap)
    const baseAp = num(armor['ap'] ?? armor['value']) - ap
    const weight = names.reduce((sum, name) => sum - num(findAccessory('armor', name)?.weight), num(armor['weight']))
    const { accessoryBonus, accessoryElement, ...rest } = armor

    return {
        ...rest,
        ap: baseAp,
        ...(num(armor['value']) === baseAp + ap ? { value: baseAp } : {}),
        weight: Math.max(0, round(weight)),
        description: text(armor['description']).split('Acessórios:\n')[0]!.trim()
    }
}

/**
 * Os campos da ficha a gravar quando a armadura entra (`sign` 1) ou sai (−1). `ap` só entra onde o AP da armadura não é somado
 * por outro caminho (na compra e na remoção da campanha ele já vai pelo AP da peça). LP e MP atuais sobem junto no ganho e, na
 * perda, são só cortados para caber no máximo
 */
export function armorBonusUpdate(
    sheet: Record<string, any> | null | undefined,
    armor: Record<string, any> | null | undefined,
    sign: 1 | -1,
    { ap = false }: { ap?: boolean } = {}
): Record<string, unknown> {
    // `accessoryBonus` marca a armadura montada pelo catálogo (a antiga, só com nomes, não dá nada). Os números saem sempre
    // do catálogo, não do que veio gravado ou do navegador
    if (!armor?.['accessoryBonus']) return {}
    const bonus = armorBonusOf(accessoryNames(armor['accessories']))
    const update: Record<string, unknown> = {}

    for (const [maxKey, currentKey] of [['maxLp', 'lp'], ['maxMp', 'mp']] as const) {
        const amount = num(bonus[maxKey]) * sign
        if (!amount) continue
        const max = Math.max(0, num(sheet?.['stats']?.[maxKey]) + amount)
        const current = num(sheet?.['stats']?.[currentKey])
        update[`stats.${maxKey}`] = max
        update[`stats.${currentKey}`] = sign > 0 ? current + amount : Math.min(current, max)
    }
    if (ap && num(bonus.ap)) {
        update['stats.ap'] = Math.max(0, num(sheet?.['stats']?.['ap']) + num(bonus.ap) * sign)
        update['stats.maxAp'] = Math.max(0, num(sheet?.['stats']?.['maxAp']) + num(bonus.ap) * sign)
    }
    if (num(bonus.displacement)) update['displacement'] = Math.max(0, num(sheet?.['displacement']) + num(bonus.displacement) * sign)
    if (num(bonus.capacity)) update['capacity.max'] = Math.max(0, round(num(sheet?.['capacity']?.['max']) + num(bonus.capacity) * sign))
    for (const [expertise, value] of Object.entries(bonus.expertises ?? {})) {
        if (!sheet?.['expertises']?.[expertise]) continue
        update[`expertises.${expertise}.value`] = num(sheet['expertises'][expertise].value) + value * sign
    }
    return update
}

/** Cópia do objeto com os caminhos ("stats.maxLp") trocados; só o que está no caminho é copiado */
export function withPaths<T>(source: T, update: Record<string, unknown>): T {
    const copy: Record<string, any> = { ...(source as Record<string, any>) }
    for (const [path, value] of Object.entries(update)) {
        const keys = path.split('.')
        const last = keys.pop()!
        let node = copy
        for (const key of keys) {
            node[key] = { ...node[key] }
            node = node[key]
        }
        node[last] = value
    }
    return copy as T
}

// ─── Loja ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export const accessoriesPrice = (target: AccessoryTarget, names: readonly string[]): number =>
    names.reduce((sum, name) => sum + num(findAccessory(target, name)?.price), 0)

/** Sorteia de 1 a 3 acessórios que cabem na peça (1 é o mais comum: 60%, 2: 30%, 3: 10%) */
export function rollAccessories(target: AccessoryTarget, item: Record<string, any>, random: () => number = Math.random): string[] {
    const roll = random()
    const wanted = roll < 0.6 ? 1 : roll < 0.9 ? 2 : 3
    const pool = accessoriesFor(target).filter(def => !def.notForSale && fitsItem(target, def, item))
    const chosen: string[] = []

    for (let tries = 0; tries < 40 && chosen.length < wanted && pool.length > 0; tries++) {
        const def = pool[Math.floor(random() * pool.length)]!
        if (validateAccessories(target, [...chosen, def.name], item) === null) chosen.push(def.name)
    }
    return chosen
}
