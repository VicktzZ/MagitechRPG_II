import type { Skill } from '@models';
import { matchesSearch } from '@utils/searchText';
import { normalizeToArray } from './normalizeToArray';

export type SkillListKey = 'class' | 'subclass' | 'bonus' | 'lineage' | 'race' | 'powers';
export type SkillTabKey = 'all' | 'class' | 'subclass' | 'bonus' | 'lineage';

export const SKILL_TABS: ReadonlyArray<{ key: SkillTabKey; label: string }> = [
    { key: 'all', label: 'Todas' },
    { key: 'class', label: 'Classe' },
    { key: 'subclass', label: 'Subclasse' },
    { key: 'bonus', label: 'Bônus' },
    { key: 'lineage', label: 'Linhagem' }
];

/** Raça e poderes não têm aba própria: aparecem só em "Todas" */
export const SKILL_LIST_LABEL: Record<SkillListKey, string> = {
    class: 'Classe', subclass: 'Subclasse', bonus: 'Bônus', lineage: 'Linhagem', race: 'Raça', powers: 'Poder'
};

const LIST_ORDER = Object.keys(SKILL_LIST_LABEL) as SkillListKey[];

export interface SkillEntry {
    list: SkillListKey;
    /** Posição na lista de origem: é por ela que se exclui */
    index: number;
    skill: Skill;
}

type SkillLists = object | null | undefined;

const listOf = (lists: SkillLists, key: SkillListKey): unknown => (lists as Partial<Record<SkillListKey, unknown>> | null | undefined)?.[key];

/** A lista que vale: a editada, se há edição dela, senão a salva */
export const currentSkills = (edited: SkillLists, saved: SkillLists, key: SkillListKey): Skill[] =>
    normalizeToArray<Skill>(listOf(edited, key) || listOf(saved, key));

/** Todas as habilidades numa lista só */
export function collectSkills(edited: SkillLists, saved: SkillLists): SkillEntry[] {
    return LIST_ORDER.flatMap(list =>
        currentSkills(edited, saved, list)
            .map((skill, index) => ({ list, index, skill }))
            .filter(entry => entry.skill)
    );
}

/** Busca no nome, na descrição e na origem, sem acento nem caixa; vazia traz tudo */
export const searchSkills = (entries: readonly SkillEntry[], query: string): SkillEntry[] =>
    entries.filter(({ skill }) => matchesSearch(`${skill.name} ${skill.description ?? ''} ${skill.origin ?? ''}`, query));

export const skillsOfTab = (entries: readonly SkillEntry[], tab: SkillTabKey): SkillEntry[] =>
    entries.filter(entry => tab === 'all' || entry.list === tab);
