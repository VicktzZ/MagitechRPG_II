# Busca na tela de campanha (Ctrl+K): plano

Data: 30/11/2026. Estado: **aprovado pelo dono com as respostas padrão** das perguntas do fim. Fase 1 conferida num navegador contra os emuladores (sem combate ativo); fases 2 a 6 implementadas sem teste nem conferência na tela, a pedido do dono.

## Objetivo

Com Ctrl+K ou o botão "Pesquisar", mestre e jogador digitam o nome de uma seção, ação, parte da ficha ou dado e vão até lá ou acionam.

**Fora do escopo:** buscar no histórico do chat, no catálogo global de magias e poderes, no texto das regras; atalhos configuráveis; busca no servidor.

## Como a tela é hoje (o que importa)

- Jogador: as seções têm âncora (`acoes`, `passivas`, `inventario`, `habilidades`, `recursos`, `magias`, `sistema`, `pericias`, `dados`, `anotacoes`) e ficam todas montadas. `acoes` só existe em combate.
- Mestre: `GMWindowProvider.openWindow(kind, id)` abre qualquer seção de ficha ou criatura. O painel `#combate` só existe em combate e a aba dele é estado local. `GMActions` guarda cerca de 16 estados de diálogo.
- As ações moram em hooks e estado de componentes: `useWeaponRolls`, `useSpellCasting`, `useAbilityUse`, `useItemUse`, `useCustomDices` (abre modal próprio e depende do formulário), `handleExpertiseClick` (dentro de `ExpertiseSection`), `usePlayerActions` (os diálogos são renderizados por quem usa), `useCreatureDiceRoll`.
- Não achei atalho global de teclado no projeto.
- **O contexto da campanha no navegador do jogador contém mais do que a tela mostra:** todas as fichas e as criaturas personalizadas (nomes, magias, atributos).

## Abordagens consideradas

1. **Índice central** montado a partir de `campaign` e `charsheets`, com filtro por papel. Fica em um só lugar, mas precisaria tirar de dentro dos componentes os handlers e os estados de diálogo, e um filtro esquecido vazaria criaturas ou fichas alheias.
2. **Registro de comandos (recomendada):** cada componente montado declara os próprios comandos, usando os handlers que já tem. Não duplica regra de combate, MP ou dado, e o que não está na tela do papel não entra no índice. Custo: tocar em vários componentes, com poucas linhas em cada.
3. **Só navegação por DOM** (varrer âncoras e rótulos e clicar). Barata e frágil; não sabe estágio, custo nem motivo de bloqueio.

Biblioteca (`cmdk`, `kbar`): desnecessária. `Dialog` e `Autocomplete` do MUI já dão grupos, setas, Enter, Esc e leitor de tela.

## Arquitetura

```ts
interface SearchCommand {
    id: string;                 // estável: "player:expertise:Atletismo"
    group: string;              // "Ir para", "Ações", "Perícias", "Dados", "Mestre", "Combate"...
    title: string;
    detail?: string;            // custo de MP, "Alvo: Orc"
    keywords?: string;          // sinônimos
    disabled?: string;          // motivo; aparece apagado
    run?: () => void;
    children?: () => SearchCommand[]; // segundo passo: estágios, variações, "qual perícia?"
}

useSearchCommands(source: string, build: () => SearchCommand[]): void;
```

- O provedor guarda um `Map<source, ref para build>`. Registrar não gera render, e `build` só é chamado **quando a busca abre**, então digitar e jogar não pagam nada.
- Sem provedor, o hook não faz nada (testes e a página da ficha, que compartilha `CustomDices`).
- O provedor envolve, em `CampaignComponent`, o corpo, o chat e o dock.
- Filtro com `matchesSearch` (`utils/searchText.ts`) sobre título, grupo e palavras-chave. Ordem: título que começa com a busca, depois início de palavra, depois o resto. Até cerca de 50 resultados.
- Busca vazia: seções ("Ir para") e, em combate, as ações primeiro.
- `run` roda **depois** de o diálogo fechar (`TransitionProps.onExited`, com `disableRestoreFocus` quando há comando), senão a devolução de foco pode desfazer a rolagem da página ou roubar o foco do diálogo recém-aberto.
- Arquivos já grandes (`ExpertiseSection`, `useSpellCasting`, `GMActions`) recebem só uma chamada; a lista de comandos fica em um hook ao lado.

## Segredos do mestre

1. **O índice nunca é derivado do contexto da campanha em código compartilhado.** Só componentes montados registram. A árvore do jogador não monta `GMActions`, `CampaignGMDashboard`, janelas nem painel de combate, então esses comandos não existem para ele.
2. Fontes da árvore do jogador leem apenas a própria ficha e o que o componente já desenha. Não leem `campaign.custom.creatures` nem outras fichas.
3. Nomes de combatentes não viram comando para o jogador (o seletor de alvo continua na seção Ações).
4. Texto de estágio de magia **não é indexado**, só nomes. Assim o bloqueio de estágios não muda.
5. Loja: a fonte fica em `ShopDrawer` e devolve lista vazia quando `canSeeShop` é falso. O hook vem antes do `return null`.
6. Elementos secundários e catálogo não entram: a busca só vê o que a ficha já tem.
7. "Ver como jogador" (modo dev) herda a regra, porque monta a árvore do jogador. O card de combate do canto aparece nele e continua com as próprias regras.
8. Teste: renderizar as fontes do jogador com uma campanha que tem uma criatura de nome marcador e outra ficha, e conferir que nenhum comando contém esses nomes.

A busca não cria proteção nova no banco; ela só não mostra mais do que a tela já mostra.

## Itens do jogador

| Item | Ao escolher |
|---|---|
| Seções da ficha, pontos vitais, chat, widgets | Rola até a âncora ou abre o painel |
| Perícia | Segundo passo: **Rolar** (primeira opção) ou **Ver na ficha** |
| Atributos, passivas, habilidades, recursos, anotações | Vai até a seção (e até o item, quando houver como filtrar ou ancorar) |
| Item do inventário | Preenche a busca do inventário e rola até ele. Item usável em combate também oferece **Usar** |
| Arma | **Teste de acerto**, **Ataque leve** (em combate), **Dano** e **Crítico**, **Ver no inventário**. O detalhe mostra "Alvo: X" ou "sem alvo" |
| Magia | Segundo passo com os estágios que podem ser conjurados, com custo; **Efetuar** e **Desconjurar** quando valem; **Ver magia** |
| Habilidade ativada | **Usar**; variações no segundo passo; habilidade de área abre "quem foi atingido?" |
| Filtro de ação (Padrão, Bônus, Reação...) | Liga o filtro da seção Ações (generalizar `SHOW_REACTION_TILES_EVENT`) |
| Dado personalizado | **Rolar** pelo próprio `CustomDices` (o modal de resultado continua). Dado com efeito variável: vai até o dado. Dado que altera LP, MP ou munição: segundo passo com o efeito descrito |
| Loja (se visível) | Abre a vitrine |
| Passar turno, iniciativa, dano e cura | Abre o mesmo controle do card de combate, só quando o card o oferece |

Regra de confirmação: **o que gasta MP, ação ou uso, ou altera a ficha, nunca dispara no primeiro Enter**; passa pelo segundo passo, que mostra o custo. Rolagem de perícia está a dois Enter por causa da escolha "rolar ou ver". Dado personalizado sem efeito rola no primeiro.

Armas e magias são registradas pelo Inventário e pelas Magias, que existem dentro e fora de combate. A seção Ações registra só habilidades, itens usáveis e filtros, para não duplicar. Vale a regra atual de "aviso, nunca trava".

## Itens do mestre

| Item | Ao escolher |
|---|---|
| Barra e menu de `GMActions` (combate, loja, ver loja, vantagens, nota, nível, item, criatura, widgets, efeitos, ações em massa, estatísticas, finalizar ou reabrir) | O mesmo handler do botão (abre o diálogo; reabrir campanha executa e passa pelo segundo passo) |
| Revelar estágios | Alterna; o título diz o estado de agora |
| Jogador + seção (as 8 de `SHEET_WINDOW_KINDS`) | `openWindow(kind, fichaId)` |
| Ações do jogador (item, ponto de evolução, notificar, reduções, remover) | `usePlayerActions`, registrado pelo `PlayerCard`. Remover mantém a confirmação; ponto de evolução passa pelo segundo passo |
| Rolar perícia por um jogador | Segundo passo com as perícias, pela regra de `utils/sheetRoll` |
| Criatura | Abrir ficha em janela, editar, duplicar, adicionar ao combate, rolar dado dela (`useCreatureDiceRoll`). Excluir fica só no cartão |
| Combatente | Abrir a janela `combatant` |
| Painel de combate | Ir para uma aba, passar turno ou definir ordem, abrir Dano e Cura, aplicar efeito, encerrar (com a confirmação) |
| Ataques e ambiente | Ataque manual, furtividade, abrir reação, saída de alcance (abrem o diálogo ou formulário); luz |
| Seções do dashboard, notas, chat, "Solicitar teste" | Rola até lá ou abre |

Em jogador + seção, a busca "aria magias" funciona porque cada palavra precisa aparecer, em qualquer ordem.

## Teclado

- Ctrl+K e Cmd+K abrem e fecham, com `preventDefault` (no Chrome e no Edge o atalho leva à busca da barra de endereço).
- Vale mesmo com o foco em um campo de texto. **Não** abre por cima de outro diálogo modal.
- Setas navegam, Enter escolhe, Esc volta um passo e depois fecha. Backspace com a busca vazia também volta.
- Esc dentro da busca não pode fechar uma janela flutuante do mestre.
- O foco vai para o campo ao abrir; sem comando escolhido, volta para onde estava.
- Itens desativados aparecem com o motivo.

## Celular

- Um botão "Pesquisar" no `FloatingDock`, para os dois papéis. Fica visível em qualquer ponto da rolagem; o mestre no celular não tem a barra do grupo. Só ícone no celular (alvo de 44px, com `aria-label`); com rótulo e dica "Ctrl+K" no desktop.
- Busca em tela cheia (`Dialog fullScreen` abaixo de `sm`), campo no topo, linhas de 48px ou mais e botão visível de voltar e de fechar.
- Conferir que o botão não cobre o botão flutuante da loja (`bottom: 80`) nem o card de combate, e o que acontece com o chat em tela cheia aberto.

## Arquivos

**Criar** em `components/campaign/search/`:
- `types.ts`, `rankCommands.ts` (puro) e `__tests__/rankCommands.test.ts`;
- `SearchProvider.tsx` (registro, estado, atalho) e `useSearchCommands.ts`;
- `SearchDialog.tsx` (carregado só no navegador) e `SearchButton.tsx`;
- `__tests__/playerSources.test.tsx` (vazamento);
- hooks de fonte, um por área: `sources/usePlayerNavCommands.ts`, `useExpertiseCommands.ts`, `useInventoryCommands.ts`, `useSpellCommands.ts`, `useActionCommands.ts`, `useDiceCommands.ts`, `useGmBarCommands.ts`, `useGmWindowCommands.ts`, `useGmCombatCommands.ts`, `useGmCreatureCommands.ts`.

**Alterar:**
- geral: `CampaignComponent.tsx` (provedor e botão no dock), `SessionChat.tsx`, `CampaignNotes.tsx`, `widget/CampaignWidgetPanel.tsx`;
- jogador: `CampaignPlayerDashboard.tsx`, `ExpertiseSection.tsx` (também extrair a rolagem para `useExpertiseRoll`, o que reduz o arquivo), `InventorySection.tsx`, `SpellsSection.tsx`, `actions/ActionsSection.tsx`, `reaction/events.ts`, `ShopDrawer.tsx`, `CombatStatus.tsx`, `components/charsheet/CustomDices.tsx`;
- mestre: `GMActions.tsx`, `PlayerCard.tsx`, um componente filho de `GMWindowProvider` (janelas), `combatPanel/GMCombatPanel.tsx`, `combatPanel/CombatPanelHeader.tsx`, `attacks/PendingAttacksPanel.tsx`, `environment/EnvironmentPanel.tsx`, `dashboard/CustomCreaturesSection.tsx`;
- `CLAUDE.md`: um bloco curto, com a regra "fonte do jogador só lê o que a tela dele mostra".

Sem mudança prevista em rota de API, regras do Firestore ou dados.

A conferir na implementação: o teste de acerto, o dano da arma e o `activate` recebem um evento de mouse (ver o que usam dele e torná-lo opcional); como cada diálogo das abas Ataques e Ambiente é aberto; se Inventário e Magias permitem focar um item.

## Fases

1. **Esqueleto e navegação:** registro, diálogo, atalho, botão, teclado e celular; "Ir para" do jogador; mestre abre janelas de ficha, criatura e combatente. Já é útil sozinha. Inclui os testes de ordenação e de vazamento.
2. **Rolagens:** perícias, dados do jogador, dados das criaturas, mestre rolando perícia por jogador.
3. **Barra e fichas do mestre:** `GMActions` e ações do jogador.
4. **Ações do jogador:** armas, magias, habilidades, itens, filtros, loja e controles do card de combate.
5. **Combate do mestre:** painel, abas, turno, dano e cura, ataques, reações, ambiente.
6. **Acabamento, só se pedido:** recentes e favoritos, item destacado ao chegar, rolagem livre ("2d6+3").

O segundo passo (`children`) nasce na fase 2. Um PR por fase. Verificação leve: só o jest dos arquivos novos e dos tocados, mais uma conferência no navegador com os emuladores (mestre e jogador, desktop e celular). Sem `tsc` completo nem a suíte inteira.

**Limite conhecido:** o que não está montado não registra (aba fechada de um painel, por exemplo). Comandos que precisam existir sempre são registrados no componente pai que fica montado, que também troca a aba.

## Perguntas para o dono

1. **Conjurar e atacar direto da busca**, com um segundo passo mostrando o custo (padrão), ou a busca só leva até a magia ou arma?
2. **Rolagens:** na perícia, oferecer "Rolar" e "Ver na ficha" (padrão) ou rolar já no primeiro Enter? E o dado personalizado sem efeito pode rolar no primeiro Enter (padrão)?
3. **Catálogo:** a busca deve achar também o que a ficha **não** tem (catálogo de magias, poderes, itens)? Padrão: não.
4. **Texto das descrições:** buscar só por nome (padrão) ou também no texto das magias liberadas, habilidades, itens e notas da campanha?
5. **Mestre:** entram ações que mudam o jogo na hora (passar turno, luz, revelar estágios, ponto de evolução), ou a busca do mestre só abre telas? Padrão: entram, e o que já tem confirmação a mantém.
6. **Rolagem livre** ("2d6+3" na busca vai ao chat): vale a pena? Padrão: fica para o fim.
7. **Botão no dock** do canto inferior direito está bom, ou prefere no cabeçalho ou na barra do mestre?
8. **Fora da campanha:** a busca deve existir depois na página da ficha? Padrão: não agora.
