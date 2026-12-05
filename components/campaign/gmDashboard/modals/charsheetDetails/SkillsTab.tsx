'use client';

import { Delete } from '@mui/icons-material';
import { Box, Chip, IconButton, Tab, Tabs, TextField, Tooltip, Typography } from '@mui/material';
import { useState, type ReactElement } from 'react';
import { SKILL_MODE_LABEL, skillModeOf, skillModeTag } from '../../../../charsheet/subcomponents/SkillMode';
import { collectSkills, currentSkills, searchSkills, SKILL_LIST_LABEL, SKILL_TABS, skillsOfTab, type SkillEntry, type SkillTabKey } from './skillTabs';
import type { CharsheetTabProps } from './types';

/** "Classe · Nível 5", "Linhagem · <origem>" */
function subtitle({ list, skill }: SkillEntry): string {
    const level = skill.level === 0 ? 'Poder de Classe' : skill.level ? `Nível ${skill.level}` : '';
    return [ SKILL_LIST_LABEL[list], level, skill.origin ].filter(Boolean).join(' · ');
}

/** Aba "Habilidades": uma aba com todas e uma por tipo; a descrição usa a largura inteira */
export default function SkillsTab({ charsheet, editedData, isEditing, updateNestedField }: CharsheetTabProps): ReactElement {
    const [ tab, setTab ] = useState<SkillTabKey>('all');
    const [ query, setQuery ] = useState('');
    // As contagens das abas seguem a busca: dá para ver em qual tipo está o que se procura
    const entries = searchSkills(collectSkills(editedData.skills, charsheet.skills), query);
    const shown = skillsOfTab(entries, tab);
    const lists = { ...charsheet.skills, ...editedData.skills };

    const remove = ({ list, index }: SkillEntry): void => {
        const current = currentSkills(editedData.skills, charsheet.skills, list);
        updateNestedField(`skills.${list}`, current.filter((_, position) => position !== index));
    };

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0 }}>
            <TextField
                size="small"
                type="search"
                fullWidth
                label="Pesquisar habilidade"
                value={query}
                onChange={event => setQuery(event.target.value)}
            />

            <Tabs
                value={tab}
                onChange={(_, value: SkillTabKey) => setTab(value)}
                variant="scrollable"
                scrollButtons="auto"
                allowScrollButtonsMobile
                aria-label="Tipos de habilidade"
                sx={{ borderBottom: '1px solid', borderColor: 'divider', '& .MuiTab-root': { minWidth: 0, px: 1.25, textTransform: 'none' } }}
            >
                {SKILL_TABS.map(({ key, label }) => (
                    <Tab key={key} value={key} label={`${label} (${skillsOfTab(entries, key).length})`} />
                ))}
            </Tabs>

            {shown.length === 0 && <Typography variant="body2" color="text.secondary">{query.trim() ? 'Nenhuma habilidade encontrada.' : 'Nenhuma habilidade aqui.'}</Typography>}

            <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 1 }}>
                {shown.map(entry => {
                    const mode = skillModeOf(lists, charsheet.systemId, entry.skill.name);
                    const tag = skillModeTag(mode);
                    return (
                        <Box
                            component="li"
                            key={`${entry.list}-${entry.index}`}
                            data-testid="gm-skill"
                            sx={{ p: 1.5, bgcolor: 'background.raised', border: '1px solid', borderColor: 'divider', borderRadius: 2 }}
                        >
                            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                                <Box sx={{ flex: 1, minWidth: 0 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{entry.skill.name}</Typography>
                                    <Typography variant="caption" color="text.secondary">{subtitle(entry)}</Typography>
                                </Box>
                                {mode && tag && (
                                    <Tooltip title={SKILL_MODE_LABEL[mode.mode].hint}>
                                        <Chip size="small" variant="outlined" label={tag} />
                                    </Tooltip>
                                )}
                                {isEditing && (
                                    <IconButton size="small" color="error" aria-label={`Excluir ${entry.skill.name}`} onClick={() => remove(entry)}>
                                        <Delete fontSize="small" />
                                    </IconButton>
                                )}
                            </Box>
                            <Typography variant="body2" sx={{ mt: 0.75, color: 'text.secondary', whiteSpace: 'pre-wrap', lineHeight: 1.6, overflowWrap: 'anywhere' }}>
                                {entry.skill.description || 'Sem descrição.'}
                            </Typography>
                        </Box>
                    );
                })}
            </Box>
        </Box>
    );
}
