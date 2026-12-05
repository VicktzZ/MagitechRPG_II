'use client';

import { useCampaignContext, useCampaignCurrentCharsheetContext } from '@contexts';
import type { Item, Weapon } from '@models';
import type { SpellDTO } from '@models/dtos';
import { SportsKabaddi } from '@mui/icons-material';
import { Box, Button, Chip, Menu, MenuItem, Stack, Typography } from '@mui/material';
import { font } from '@themes/tokens';
import ActionBlocksNotice from '../../ActionBlocksNotice';
import { SHOW_REACTION_TILES_EVENT } from '../../reaction/events';
import ActionPips from '../../ActionPips';
import Section from '../../Section';
import { combatantPerRound } from '@utils/combat/actionBudgets';
import { actionBlocks, blockReason, effectiveBudget, isBlocked } from '@utils/combat/actionFlags';
import {
    buildActionTiles,
    countByExecution,
    filterTiles,
    groupTiles,
    isTileSpent,
    TILE_CATEGORIES,
    TILE_CATEGORY_LABEL,
    TILE_EXECUTIONS,
    type ActionTile,
    type TileExecution
} from '@utils/combat/actionTiles';
import { findAwaitingDamage } from '@utils/combat/pendingAttacks';
import { normalizeToArray } from '@utils/normalizeToArray';
import { abilityCost, castExecution, describeLimits, exhaustedLimit, limitStatuses, readAbilityDayUses, type PassiveDef } from '@utils/combat/passives';
import { areaCandidates, combatantSide, defaultAreaSelection } from '@utils/combat/sides';
import { getSpellProgress, spellStageLabel } from '@utils/spellStages';
import { useEffect, useMemo, useState, type MouseEvent as ReactMouseEvent, type ReactElement } from 'react';
import AttackTargetPicker from '../attacks/AttackTargetPicker';
import { collectEntries } from '../inventory/inventoryList';
import { useWeaponRolls } from '../inventory/useWeaponRolls';
import { usePassives } from '../passives/usePassives';
import CastModifiersPanel from '../spells/CastModifiersPanel';
import { useSpellCasting } from '../spells/SpellCastingContext';
import { command, confirmStep } from '../../search/commands';
import { scrollToId } from '../../search/navCommands';
import { SearchSource } from '../../search/SearchProvider';
import ActionTileButton, { type TileState } from './ActionTileButton';
import AreaTargetDialog from './AreaTargetDialog';
import { useAbilityUse } from './useAbilityUse';
import { useItemUse } from './useItemUse';

const spellKey = (spell: Pick<SpellDTO, 'id' | 'name'>): string => spell.id || spell.name;

/**
 * "Ações": no topo do painel do jogador, só em combate. As ações da rodada (Padrão, Bônus, Movimento, Reação) e tudo que o personagem pode fazer, em quadrados no estilo
 * hotbar separados em Ataque, Cura e Outros, com filtro pela ação que cada um gasta. **O alvo do ataque é escolhido aqui, uma vez só**, e vale para o teste de acerto da arma,
 * a conjuração de magia de ataque e os quadrados, tanto clicando neles quanto indo à arma ou à magia nas outras seções. Ao gastar uma ação, todo quadrado dela fica cinza e
 * desativado. Os quadrados usam os mesmos caminhos das outras seções (`useWeaponRolls`, `useSpellCasting`), então a regra do acerto, do MP e da ação gasta é uma só.
 */
export default function ActionsSection(): ReactElement | null {
    const { campaign } = useCampaignContext();
    const { charsheet } = useCampaignCurrentCharsheetContext();
    const { handleWeaponHit, handleWeaponDamage, isWeaponCritical, targeting } = useWeaponRolls();
    const casting = useSpellCasting();
    const { activateItem } = useItemUse();
    const { passives } = usePassives();
    const { busyKey: abilityBusy, activateAbility } = useAbilityUse();
    const [ filter, setFilter ] = useState<TileExecution | null>(null);
    const [ stageMenu, setStageMenu ] = useState<{ anchor: HTMLElement; spell: SpellDTO } | null>(null);
    const [ abilityMenu, setAbilityMenu ] = useState<{ anchor: HTMLElement; ability: PassiveDef } | null>(null);
    // Habilidade de área à espera de "quem foi atingido?" (e a variação já escolhida, se ela tem)
    const [ areaPick, setAreaPick ] = useState<{ ability: PassiveDef; choiceId?: string } | null>(null);

    // "Ver magias de Reação" (oferta de reação no card de combate): liga o filtro Reação e leva até aqui
    useEffect(() => {
        const show = (): void => {
            setFilter('Reação');
            document.getElementById('acoes')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };
        window.addEventListener(SHOW_REACTION_TILES_EVENT, show);
        return () => { window.removeEventListener(SHOW_REACTION_TILES_EVENT, show); };
    }, []);

    const combat = campaign?.session?.combat;
    const me = combat?.isActive ? combat.combatants?.find(candidate => candidate.id === charsheet?.id) : undefined;

    // Usos das habilidades: por dia (na ficha) e neste combate (no combatente); o MP que sobra vem da ficha
    const abilityUses = { day: readAbilityDayUses(charsheet), combat: me?.abilityUses ?? {} };
    const currentMp = Number(charsheet?.stats?.mp ?? 0);
    const abilities = useMemo(() => passives.filter(passive => passive.mode === 'ativada'), [ passives ]);

    const opportunityActive = targeting.opportunity.active;
    const counterSpec = targeting.opportunity.current?.counter;
    const counterAnyWeapon = counterSpec ? counterSpec.meleeOnly === false : null;
    const tiles = useMemo(() => {
        if (!charsheet) return [];
        const entries = collectEntries(charsheet.inventory);
        return buildActionTiles({
            weapons: entries.filter(entry => entry.type === 'weapon').map(entry => entry.item as Weapon),
            spells: normalizeToArray<SpellDTO>(charsheet.spells),
            items: entries.filter(entry => entry.type === 'item').map(entry => entry.item as Item),
            opportunityActive,
            counter: counterAnyWeapon === null ? null : { anyWeapon: counterAnyWeapon },
            abilities,
            abilityDetail: (ability) => {
                const activation = ability.activation;
                if (!activation) return '';
                if (activation.cost?.allMp) return 'todo o MP';
                return activation.cost?.mp ? `${activation.cost.mp} MP` : '';
            },
            spellExecution: (spell) => castExecution(passives, spell.execution),
            spellDetail: (spell) => {
                const unlocked = getSpellProgress(spell, charsheet, { enabled: casting.stageRule }).unlocked;
                const lowest = casting.spellCost(spell, 1);
                const highest = casting.spellCost(spell, unlocked);
                return lowest === highest ? `${highest} MP` : `${lowest} a ${highest} MP`;
            }
        });
    }, [ charsheet, casting.stageRule, opportunityActive, counterAnyWeapon, abilities, passives ]);

    if (!charsheet || !combat || !me) return null;

    // Efeitos que impedem agir (Paralisia: sem ações e sem magias) ou conjurar (Silenciamento): os quadrados ficam sem uso e dizem por quê. É aviso, o mestre remove o efeito para liberar
    const blocks = actionBlocks(me.effects);
    const noActions = isBlocked(blocks, 'no_actions');
    const budget = effectiveBudget(me);
    const acting = combat.phase === 'ACTION';
    const isMyTurn = acting && combat.combatants?.[combat.currentTurnIndex]?.id === me.id;
    const target = targeting.targets.find(candidate => candidate.id === targeting.targetId);

    const visible = filterTiles(tiles, filter);
    const groups = groupTiles(visible);
    const counts = countByExecution(tiles);

    /** O estado do quadrado e o texto da dica: o que ele faz, ou por que não dá para usar agora */
    const describe = (tile: ActionTile): { state: TileState; hint: string; active: boolean } => {
        const active = tile.kind === 'spell' && Boolean(casting.sustainedActive[spellKey(tile.spell)]);
        const cost = tile.execution
            ? `Gasta a ação ${tile.execution}.`
            : tile.kind === 'weapon' ? 'Contra-ataque: não gasta ação (a reação já gastou a sua Reação).' : tile.kind === 'ability' ? 'Não gasta ação.' : 'A execução desta magia não é reconhecida: nenhuma ação é gasta.';
        const doing = tile.kind === 'weapon' ? 'Teste de acerto.' : tile.kind === 'spell' ? 'Conjurar.' : tile.kind === 'ability' ? 'Usar a habilidade.' : 'Usar o item.';

        if (!acting) return { state: 'blocked', hint: 'As ações abrem quando a iniciativa estiver definida.', active };
        if (active) return { state: 'ready', hint: 'Magia sustentada ativa. Clique para desconjurar.', active };
        if (tile.kind === 'spell' && isBlocked(blocks, 'no_spells')) return { state: 'blocked', hint: `${blockReason(blocks, 'no_spells', 'Você')}.`, active };
        if (tile.kind === 'ability') {
            const activation = tile.ability.activation;
            const statuses = activation ? limitStatuses(activation, tile.ability.key, abilityUses) : [];
            const left = describeLimits(statuses);
            const exhausted = exhaustedLimit(statuses);
            const mpCost = activation ? abilityCost(activation, currentMp) : 0;
            if (exhausted) return { state: 'blocked', hint: `${tile.ability.name}: acabaram os usos ${exhausted.per === 'dia' ? 'do dia' : 'deste combate'}. O mestre renova no descanso.`, active };
            if (activation?.cost?.allMp ? currentMp <= 0 : mpCost > currentMp) {
                return { state: 'blocked', hint: `${tile.ability.name}: precisa de ${activation?.cost?.allMp ? 'algum' : mpCost} MP e você tem ${currentMp}.`, active };
            }
            if (!noActions && !isTileSpent(tile, budget)) {
                const spends = [ mpCost > 0 ? `${mpCost} MP` : '', tile.execution ? `a ação ${tile.execution}` : '' ].filter(Boolean).join(' e ');
                const parts = [ doing, spends ? `Gasta ${spends}.` : '', tile.execution ? '' : 'Não gasta ação.', left ? `Usos: ${left}.` : '' ];
                return { state: 'ready', hint: parts.filter(Boolean).join(' '), active };
            }
        }
        if (noActions) return { state: 'spent', hint: `${blockReason(blocks, 'no_actions', 'Você')}.`, active };
        // AVORM: a ação já foi gasta, mas ainda cabe a segunda magia dela
        const secondCast = tile.kind === 'spell' && casting.planFor(tile.spell, 1).secondCast;
        if (!secondCast && isTileSpent(tile, budget)) return { state: 'spent', hint: `Sem a ação ${tile.execution} nesta rodada.`, active };
        if (tile.category === 'attack' && !targeting.targetId) {
            return { state: 'blocked', hint: targeting.targets.length > 0 ? 'Defina o alvo do ataque no campo acima.' : 'Não há alvos no combate.', active };
        }
        if (tile.kind === 'spell' && casting.castingSpellId) return { state: 'blocked', hint: 'Conjurando outra magia...', active };
        if (tile.kind === 'ability' && abilityBusy) return { state: 'blocked', hint: 'Usando outra habilidade...', active };
        const second = `Conjurar. Segunda magia da ação ${tile.execution} no turno (AVORM)${tile.execution === 'Movimento' ? ': perde o Movimento do próximo turno e a esquiva até lá' : ''}.`;
        return { state: 'ready', hint: secondCast ? second : `${doing} ${cost}`, active };
    };

    const castFromTile = (spell: SpellDTO, anchor: HTMLElement): void => {
        if (casting.sustainedActive[spellKey(spell)]) {
            void casting.endSustained(spell);
            return;
        }
        // Mais de um estágio liberado (ou o estágio que a Fixação Mágica deixa conjurar): o jogador escolhe qual conjurar
        if (getSpellProgress(spell, charsheet, { enabled: casting.stageRule }).unlocked > 1 || casting.fixationStage(spell) !== null) {
            setStageMenu({ anchor, spell });
            return;
        }
        void casting.castSpell(spell, 1);
    };

    /** A área da variação escolhida ou a da habilidade */
    const areaOf = (ability: PassiveDef, choiceId?: string) => ability.activation?.choices?.find(choice => choice.id === choiceId)?.area ?? ability.activation?.area;

    /** Habilidade de área: abre "quem foi atingido?" antes de usar; as outras vão direto */
    const startAbility = (ability: PassiveDef, choiceId?: string): void => {
        if (areaOf(ability, choiceId)) setAreaPick({ ability, ...(choiceId ? { choiceId } : {}) });
        else void activateAbility(ability, choiceId);
    };

    const activate = (tile: ActionTile, event: ReactMouseEvent<HTMLElement>): void => {
        if (tile.kind === 'ability') {
            // Com variações (Postura Bestial) o jogador escolhe qual; senão usa direto, ou antes marca quem a área atinge
            if (tile.ability.activation?.choices?.length) setAbilityMenu({ anchor: event.currentTarget, ability: tile.ability });
            else startAbility(tile.ability);
            return;
        }
        if (tile.kind === 'weapon') void handleWeaponHit(tile.weapon, event);
        else if (tile.kind === 'spell') castFromTile(tile.spell, event.currentTarget);
        else if (tile.execution) void activateItem(tile.item, tile.execution, tile.category === 'attack' ? target?.name : undefined);
    };

    /** Dano e Crítico da arma que já acertou e espera o dano; Conjurar da magia e Efetuar quando conjurada com sucesso */
    const extrasOf = (tile: ActionTile): ReactElement | undefined => {
        if (tile.kind === 'weapon') {
            const awaitingDamage = Boolean(findAwaitingDamage(combat.pendingAttacks, me.id, tile.weapon.name, 'weapon'));
            // Ataque leve: gasta a Bônus, então continua disponível mesmo com o quadrado cinza (Padrão gasta). Não serve de ataque de oportunidade
            const canLight = acting && !noActions && Boolean(targeting.targetId) && !opportunityActive && !isTileSpent({ execution: 'Bônus' }, budget);
            if (!awaitingDamage && !canLight) return undefined;
            return (
                <>
                    {canLight && (
                        <Button
                            size="small"
                            variant="outlined"
                            color="secondary"
                            title="Ataque leve: gasta a ação Bônus e causa 25% do dano"
                            aria-label={`Ataque leve com ${tile.weapon.name}`}
                            onClick={(event) => { void handleWeaponHit(tile.weapon, event, true); }}
                            sx={{ textTransform: 'none', minWidth: 0, px: 1 }}
                        >
                            Leve
                        </Button>
                    )}
                    {awaitingDamage && (
                        <>
                    <Button
                        size="small"
                        variant={isWeaponCritical(tile.weapon) ? 'contained' : 'outlined'}
                        color={isWeaponCritical(tile.weapon) ? 'primary' : 'secondary'}
                        onClick={(event) => { void handleWeaponDamage(tile.weapon, false, event); }}
                        sx={{ textTransform: 'none', minWidth: 0, px: 1 }}
                    >
                        {isWeaponCritical(tile.weapon) ? 'Dano crítico' : 'Dano'}
                    </Button>
                    <Button
                        size="small"
                        variant="outlined"
                        color="primary"
                        onClick={(event) => { void handleWeaponDamage(tile.weapon, true, event); }}
                        sx={{ textTransform: 'none', minWidth: 0, px: 1 }}
                    >
                        Crítico
                    </Button>
                        </>
                    )}
                </>
            );
        }
        if (tile.kind === 'spell') {
            const stage = casting.pendingEffects[spellKey(tile.spell)];
            // Mesmo caminho do clique no quadrado (escolha de estágio, desconjurar sustentada), com botão à vista ao lado do Efetuar
            const { state, hint, active } = describe(tile);
            return (
                <>
                    <Button
                        size="small"
                        variant="outlined"
                        color="secondary"
                        title={hint}
                        disabled={state !== 'ready'}
                        onClick={(event) => { castFromTile(tile.spell, event.currentTarget); }}
                        aria-label={`${active ? 'Desconjurar' : 'Conjurar'} ${tile.spell.name}`}
                        sx={{ textTransform: 'none', minWidth: 0, px: 1 }}
                    >
                        {active ? 'Desconjurar' : 'Conjurar'}
                    </Button>
                    {stage && (
                        <Button
                            size="small"
                            variant="outlined"
                            color="primary"
                            disabled={casting.effectingSpellId === spellKey(tile.spell)}
                            onClick={() => { void casting.effectSpell(tile.spell, stage); }}
                            aria-label={`Efetuar ${tile.spell.name}`}
                            sx={{ textTransform: 'none', minWidth: 0, px: 1 }}
                        >
                            Efetuar
                        </Button>
                    )}
                </>
            );
        }
        return undefined;
    };

    return (
        <Section id="acoes" title="Ações" icon={<SportsKabaddi sx={{ color: 'text.secondary' }} />}>
            {/* Busca (Ctrl+K): habilidades e itens (armas e magias vêm do Inventário e das Magias) e o filtro por ação */}
            <SearchSource
                source="player:actions"
                build={() => [
                    ...tiles.flatMap(tile => {
                        if (tile.kind !== 'ability' && tile.kind !== 'item') return [];
                        const { state, hint } = describe(tile);
                        const id = `player:tile:${tile.id}`;
                        const group = tile.kind === 'ability' ? 'Habilidades' : 'Usar item';
                        if (state !== 'ready') return [ command(id, group, tile.name, () => undefined, { disabled: true, detail: hint }) ];
                        if (tile.kind === 'item') {
                            const { item, execution, category } = tile;
                            if (!execution) return [];
                            return [ confirmStep(id, group, `Usar ${tile.name}`, () => { void activateItem(item, execution, category === 'attack' ? target?.name : undefined); }, { detail: `Gasta a ação ${execution}` }) ];
                        }
                        const choices = tile.ability.activation?.choices;
                        if (!choices?.length) return [ confirmStep(id, group, tile.name, () => { startAbility(tile.ability); }, { detail: hint }) ];
                        return [ {
                            id,
                            group,
                            title: tile.name,
                            children: () => choices.map(choice => command(`${id}:${choice.id}`, tile.name, choice.label, () => { startAbility(tile.ability, choice.id); }))
                        } ];
                    }),
                    ...TILE_EXECUTIONS.map(execution => command(`player:filter:${execution}`, 'Ações', `Ver ações: ${execution}`, () => {
                        setFilter(execution);
                        scrollToId('acoes');
                    }, { keywords: 'filtro' }))
                ]}
            />
            <Stack spacing={2} data-testid="actions-section">
                <ActionBlocksNotice blocks={blocks} who="Você" />
                <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
                    <ActionPips budget={budget} perRound={combatantPerRound(me)} />
                    {isMyTurn && <Chip size="small" color="primary" label="Sua vez" />}
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        {acting ? 'Quadrado cinza: a ação dele já foi gasta nesta rodada.' : 'As ações abrem quando a iniciativa estiver definida.'}
                    </Typography>
                </Box>

                <Box role="group" aria-label="Filtrar pela ação" sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }} data-testid="actions-filter">
                    <Chip
                        size="small"
                        clickable
                        variant={filter === null ? 'filled' : 'outlined'}
                        color={filter === null ? 'primary' : 'default'}
                        label={`Tudo (${tiles.length})`}
                        onClick={() => { setFilter(null); }}
                    />
                    {TILE_EXECUTIONS.map(execution => (
                        <Chip
                            key={execution}
                            size="small"
                            clickable
                            variant={filter === execution ? 'filled' : 'outlined'}
                            color={filter === execution ? 'primary' : 'default'}
                            label={`${execution} (${counts[execution]})`}
                            aria-pressed={filter === execution}
                            onClick={() => { setFilter(current => (current === execution ? null : execution)); }}
                        />
                    ))}
                </Box>

                {/* Metamagia, Teia da Realidade, Fixação Mágica: o que vale para a próxima conjuração (some sem essas habilidades) */}
                <CastModifiersPanel />

                {TILE_CATEGORIES.map(category => (
                    <Box key={category} data-testid={`actions-group-${category}`}>
                        <Typography component="h3" sx={{ fontFamily: font.display, fontWeight: 600, fontSize: 15, mb: 1 }}>
                            {TILE_CATEGORY_LABEL[category]}
                            <Typography component="span" variant="caption" sx={{ color: 'text.secondary', ml: 1 }}>{groups[category].length}</Typography>
                        </Typography>

                        {category === 'attack' && (
                            targeting.enabled
                                ? <Box sx={{ mb: 1.5 }}><AttackTargetPicker targeting={targeting} /></Box>
                                : <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mb: 1 }}>O alvo do ataque é escolhido quando a fase de ação começar.</Typography>
                        )}

                        {groups[category].length === 0 ? (
                            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                                {filter ? `Nada de ${TILE_CATEGORY_LABEL[category].toLowerCase()} gasta a ação ${filter}.` : 'Nada por aqui.'}
                            </Typography>
                        ) : (
                            <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(auto-fill, minmax(124px, 1fr))' }}>
                                {groups[category].map(tile => {
                                    const { state, hint, active } = describe(tile);
                                    return (
                                        <ActionTileButton
                                            key={tile.id}
                                            tile={tile}
                                            state={state}
                                            hint={hint}
                                            active={active}
                                            onActivate={(event) => { activate(tile, event); }}
                                            extras={extrasOf(tile)}
                                        />
                                    );
                                })}
                            </Box>
                        )}
                    </Box>
                ))}
            </Stack>

            <Menu anchorEl={abilityMenu?.anchor} open={Boolean(abilityMenu)} onClose={() => { setAbilityMenu(null); }}>
                {abilityMenu?.ability.activation?.choices?.map(choice => (
                    <MenuItem
                        key={choice.id}
                        onClick={() => {
                            const { ability } = abilityMenu;
                            setAbilityMenu(null);
                            startAbility(ability, choice.id);
                        }}
                    >
                        {choice.label}
                    </MenuItem>
                ))}
            </Menu>

            {areaPick && me && (() => {
                const spec = areaOf(areaPick.ability, areaPick.choiceId);
                if (!spec) return null;
                const candidates = areaCandidates(combat.combatants, me.id, spec).map(candidate => ({ id: candidate.id, name: candidate.name, side: combatantSide(candidate), self: candidate.id === me.id }));
                return (
                    <AreaTargetDialog
                        open
                        abilityName={areaPick.ability.name}
                        spec={spec}
                        candidates={candidates}
                        defaultSelected={defaultAreaSelection(combat.combatants, me.id, spec)}
                        onClose={() => { setAreaPick(null); }}
                        onConfirm={(ids) => {
                            const { ability, choiceId } = areaPick;
                            setAreaPick(null);
                            void activateAbility(ability, choiceId, ids);
                        }}
                    />
                );
            })()}

            <Menu anchorEl={stageMenu?.anchor} open={Boolean(stageMenu)} onClose={() => { setStageMenu(null); }}>
                {stageMenu && getSpellProgress(stageMenu.spell, charsheet, { enabled: casting.stageRule }).stages
                    .filter(info => info.status === 'unlocked' || casting.fixationStage(stageMenu.spell) === info.stage)
                    .map(info => (
                        <MenuItem
                            key={info.stage}
                            onClick={() => {
                                const { spell } = stageMenu;
                                setStageMenu(null);
                                void casting.castSpell(spell, info.stage);
                            }}
                        >
                            {spellStageLabel(stageMenu.spell.level, info.stage, stageMenu.spell.element)} · {casting.planFor(stageMenu.spell, info.stage).cost} MP{info.status === 'unlocked' ? '' : ' · Fixação Mágica'}
                        </MenuItem>
                    ))}
            </Menu>
        </Section>
    );
}
