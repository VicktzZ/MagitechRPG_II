# Habilidades de classe e subclasse no combate assistido

> Arquivo gerado por `scripts/generatePassivesDoc.ts` a partir de `utils/combat/passives/catalog.ts`. Não edite à mão.

Total: **120** habilidades (48 de classe e 72 de subclasse).
**45** automáticas · **64** ativadas · **11** só texto.

- **Automática**: vale sozinha (dano a mais, custo de MP, AP, resistência, iniciativa, regeneração...), sem o jogador acionar.
- **Ativada**: o jogador aciona pela seção Ações (quadrado da habilidade): o app confere MP e usos, gasta a ação (aviso, nunca trava), cura ou põe o efeito sobre o personagem. As de **reação a ataque** (Barreira de Ki, Metamorfose Adaptativa, Resposta Tática, Reflexos Táticos, Xeque-Mate) não têm quadrado: usam-se em "Reagir", no cartão do ataque recebido, antes de o mestre resolver; a armada só se paga se a condição se cumprir.
- **Só texto**: o app mostra a descrição; quem aplica é o mestre. O motivo (decisão do dono ou pergunta pendente) está na última coluna.

A coluna "Fora do automático" lista o que da descrição o app **não** faz sozinho; nas de só texto, o motivo.

## Classe

### Combatente

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Bom de Briga | Automática |  |  |
| Reflexos Aumentados | Automática |  | Testes de Agilidade fora da iniciativa: o +1 dado é na mão. |
| Regeneração Furiosa | Automática |  |  |
| Armado | Automática |  |  |
| Não-Elementalista | Automática |  |  |
| Muralha | Automática |  | Vale enquanto o LP está em 10% ou menos; a regra dura até a vida voltar a 50%, e essa memória é do mestre. |

### Especialista

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Treinado | Ativada | sem gastar ação · 1 MP · 3 de 3 por dia · 1 de 1 por combate | O app cobra o MP e conta o uso ("uma vez por cena" = uma vez por combate); rolar o dado de novo e escolher é na mão. |
| Esforço | Ativada | sem gastar ação · 2 MP | Vale em todo teste de perícia até o começo do seu próximo turno, menos esquiva e resistência ("bloqueio de ataque"); o texto fala de um teste: tire o efeito depois dele. Acerto, dano e testes fora de combate são na mão. |
| Perspectiva | Ativada | sem gastar ação · sem MP · 1 de 1 por combate | Sai quando o mestre resolve o próximo ataque assistido; fora dele, tire o efeito na mão. |
| Afluência | Só texto |  | Só texto por decisão do dono. |
| Preferência | Só texto |  | Só texto por enquanto (decisão do dono, 04/12/2026). |
| Sucessão | Só texto |  | Só texto por enquanto (decisão do dono, 04/12/2026). |

### Feiticeiro

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Feitiçaria | Automática |  | Escolher a magia de nível 1 ao adquirir a habilidade é na ficha. |
| Prevenção Mágica | Automática |  | Vale no ataque assistido de magia em área ou com vários alvos (os aliados marcados saem). Dano em área fora desse fluxo é do mestre. |
| Magia Guiada | Automática |  | O texto ("+1d4 para cada acerto, sucessivamente; não é cumulativo; limite de três") é lido como +1d4 por acerto consecutivo anterior, até 3d4 (premissa minha). A sequência zera quando o personagem sofre dano ou ataca outro alvo, outra magia ou com arma, e quando um ataque erra. |
| Fixação Mágica | Automática |  | Escolher a magia fixada é na ficha (o painel de conjuração tem o seletor). A magia vale um estágio à frente só para conjurar (não para evoluir). A invulnerabilidade a ela vale só contra magia atacando o personagem: o cartão do mestre faz a magia fixada errar sozinha; dano de área ou efeito que não passa pelo ataque assistido é do mestre. |
| Imunidade Mágica | Automática |  |  |
| Magismo Total | Automática |  |  |

### Bruxo

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Fazer Poção | Só texto |  | Só texto por decisão do dono. |
| Inverter Polaridades | Ativada | sem gastar ação · sem MP · 1 de 1 por dia | Vale só em combate, por 5 turnos (decisão do dono, por enquanto); "uma rodada ou uma hora" fica para implementar depois. O ajuste rápido de vida do mestre não é invertido. |
| Maldição | Só texto |  | Só texto por enquanto (decisão do dono, 04/12/2026). |
| Recobro Maldito | Ativada | sem gastar ação · sem MP · 3 de 3 por dia | A cura de quem causa o dano é do mestre (botão Cura). |
| Anátema Elemental | Ativada | sem gastar ação · sem MP · 5 de 5 por dia | A duração (o texto não diz) é o fim do combate. "Cura o atacante ao usá-lo" fica com o mestre por enquanto (decisão do dono). |
| Contato Astral | Só texto |  | Só texto por decisão do dono. |

### Monge

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Autoconsciência | Automática |  | Calma entra ao esquivar de um ataque; Fúria ao derrubar um alvo ou começar o turno abaixo de 50% do LP (uma vez até se curar); Divino depois de três entradas. O contra-ataque da Calma abre quando um ataque corpo a corpo é resolvido: usar arma leve de uma mão ou a magia permitida é do jogador. |
| Cura Interior | Ativada | Bônus · sem MP · 3 de 3 por dia · 1 de 1 por combate |  |
| Reflexos | Ativada | Bônus · sem MP | Dura até o próximo turno (o texto não diz). |
| Meditação | Ativada | Completa · sem MP · 1 de 1 por combate | Não atacar é do jogador. A projeção da consciência (uma vez por dia) é narrativa. Passar um estado a quem se toca é pelo botão "Vínculos" do painel do mestre. |
| Força Vital | Automática |  |  |
| Aura Efêmera | Ativada | sem gastar ação · sem MP · 1 de 1 por dia | Quem está no raio de 5m é você que marca. Encerrar a aura é tirar o efeito de custo e os dos aliados; ela acaba sozinha quando você cai. |

### Druida

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Retaguarda | Ativada | Bônus · sem MP · 1 de 1 por combate | São os 3 orbes de um aliado fortalecido ou curado, somados num dano só em cada inimigo marcado; mais aliados, dividir os orbes entre alvos e os elementos são do mestre. |
| Cura Reveladora | Só texto |  | Só texto por enquanto (decisão do dono, 04/12/2026). |
| Plano de Recuperação | Ativada | sem gastar ação · sem MP · 3 de 3 por dia | Quem está na área é você que marca. Impedir estados negativos e os 2d4 de dano em inimigos que entram são do mestre. |
| Vínculo Druídico | Ativada | sem gastar ação · sem MP | A absorção é do mestre, no botão "Vínculos" do painel (Transferir LP do druida à criatura), com o +1 MP à mão: o app não propaga dano. |
| Peripécia | Automática |  | O raio de 9m e os +2 MP por teste bem-sucedido na área são do mestre. |
| Fraternidade | Ativada | sem gastar ação · sem MP · 3 de 3 por dia | Os +2 LP e +1 MP ao sofrer ataque são do mestre. |

### Arcano

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Magia Simbólica | Automática |  | Quando o símbolo dispara é do mestre. |
| Concentração | Ativada | Completa · sem MP · 1 de 1 por combate | O limite é "uma vez por cena": o app conta uma vez por combate. |
| Magia Furtiva | Automática |  |  |
| Magia Resiliente | Automática |  | Forçar novo teste de resistência (3 MP) é na mão. |
| Adiar Magia | Automática |  |  |
| Ascensão Arcana | Automática |  |  |

### Ladino

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Disfarce | Automática |  | Vale quando o efeito Furtivo é aplicado no turno dele. |
| Ligeireza | Automática |  | Andar sem alertar criaturas é do mestre. |
| Ataque Duplo | Automática |  | A ação Padrão extra vem quando o mestre resolve um ataque como erro, uma vez por rodada. Ataques silenciosos são do mestre. |
| Sempre Distante | Automática |  |  |
| Abscondido | Automática |  | Sentidos aguçados e +1 MP por turno enquanto furtivo são do mestre. |
| Prejuízo | Automática |  | O ×3 só vale onde o crítico é multiplicador (magia e arma sem fórmula própria de crítico) e acumula com o ×2 do Furtivo do ladino na arma. |

## Subclasse

### Polimorfo

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Metamorfose Adaptativa | Ativada | Reação · 3 MP · 3 de 3 por combate · reação a ataque, armada | A ação é premissa minha (o texto só diz "sempre que você sofre dano"): o app a trata como Reação; só se paga se o ataque causar dano. |
| Pele Resistente | Automática |  |  |
| Forma Primordial | Ativada | Bônus · todo o MP · 1 de 1 por dia | A ação gasta é premissa minha (o texto não diz). |

### Comandante

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Liderar | Ativada | sem gastar ação · sem MP | Marque o inimigo que você atacou no turno anterior (o app não confere); vale até o segundo começo de turno de cada aliado. |
| Postura Defensiva | Ativada | Bônus · 5 MP · 3 de 3 por dia | Os aliados a 6m recebem o mesmo efeito pelo mestre; +3 de Agilidade e −1d8 nos seus ataques são na mão; a ação gasta é premissa minha. |
| Chamado à Glória | Ativada | Padrão · 12 MP · 3 de 3 por dia · 1 de 1 por combate | Os aliados são os que você marca (o app não mede os 15m); o +2 nas resistências e os +1d4 MP por turno são na mão; a cura vem no começo do turno de cada um; a ação é premissa minha. |

### Aniquilador

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Força Implacável | Ativada | sem gastar ação · 7 MP | Vale em todo ataque seu contra ele (o texto fala de corpo a corpo). |
| Frenesi de Batalha | Automática |  | O atordoamento do golpe é do mestre. |
| Avatar da Destruição | Ativada | Completa · 20 MP · 1 de 1 por dia | A imunidade a Medo, Atordoado e Paralisado é do mestre; o dobro vale para todo ataque (o texto diz corpo a corpo). |

### Forasteiro

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Perspicácia | Só texto |  | Só texto por decisão do dono. |
| Espírito da Caçada | Só texto |  | Só texto por decisão do dono. |
| Caminho do Ermo | Só texto |  | Só texto por decisão do dono. |

### Errante

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Trilheiro | Automática |  | +3 em Sobrevivência e Percepção e o mesmo para os aliados são do mestre. |
| Resiliência Inata | Automática |  | O dado é rolado pelo mestre. |
| Trilha da Fortuna | Ativada | Bônus · sem MP · 1 de 1 por combate | Testes automaticamente bem-sucedidos e o efeito nos aliados são do mestre; a ação gasta é premissa minha. |

### Duelista

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Analisar Oponente | Ativada | Padrão · 8 MP | Revelar a resistência ou vulnerabilidade do alvo é do mestre; o d20 vale para todo ataque, não só contra o alvo analisado. |
| Resposta Tática | Ativada | Reação · sem MP · reação a ataque, armada | "Uma vez por rodada" é a própria Reação (uma por rodada); só se paga se o ataque corpo a corpo errar. |
| Xeque-Mate | Ativada | Reação · 20 MP · 1 de 1 por dia · reação a ataque | A duração do choque (até o fim do próximo turno de quem o aplicou) é de 1 rodada: premissa minha. |

### Conjurador

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Conjuração | Automática |  | Ignorar 3 de resistência mágica e +1 turno de conjuração são do mestre. |
| Sequela Perfeita | Ativada | sem gastar ação · sem MP | Use depois de uma magia de dano de mais de 10 MP (o app não confere). O texto acaba no fim do seu próximo turno: tire o efeito se sobrar. |
| Carga Rúnica | Ativada | sem gastar ação · sem MP | Use quando a runa detonar (até 3 turnos depois da magia) e marque quem estava a 10m; a runa em si é do mestre. |

### Elementalista

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Domínio Elemental | Automática |  | O elemento escolhido é o da maestria elemental da ficha (premissa minha: a ficha não guarda outra escolha). |
| Fúria Elemental | Ativada | sem gastar ação · sem MP | Use depois de acertar com uma magia. Os testes que negam são do mestre; a duração do efeito de Água é premissa minha. |
| Manifestação Elemental | Ativada | sem gastar ação · sem MP · 3 de 3 por dia · 1 de 1 por combate | Do mestre: a aura de 3d6 (fogo), a resistência física (água: o texto não diz quanto) e a lentidão, a imunidade a atordoamento e o empurrão (terra), a vantagem nos testes de destreza (ar). |

### Caoticista

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Magia Instável | Automática |  | Ligue só em magia de dano. A desvantagem na resistência do alvo e a escolha entre Trevas e Luz (o ataque segue com o elemento da magia) são do mestre. |
| Absorção Entrópica | Automática |  | Vale quando o mestre resolve um ataque mágico inimigo como erro ou resistido, uma vez por rodada. |
| Zona de Anomalia Arcana | Ativada | Completa · 20 MP · 1 de 1 por dia | A tabela de 1d6 no começo de cada turno é do mestre; quem entra depois também. |

### Discípulo

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Ecos de Raiva | Automática |  | A Fúria vem no turno seguinte. Conta ataques resolvidos e o botão Dano; dano de efeito por turno e o ajuste rápido não contam. |
| Impacto Devastador | Automática |  | O +1d20 sai no primeiro ataque com arma branca ao entrar em Fúria. |
| Fúria Implacável | Automática |  | Abaixo de 50% do LP a Fúria não acaba até você se curar. |

### Protetor

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Presença Tranquilizante | Ativada | sem gastar ação · sem MP | Aperte ao entrar em Calma e marque quem está no raio de 5m. A cura de 1d4 vem no começo do turno de cada aliado. |
| Aura Serena | Ativada | sem gastar ação · sem MP | Quem está a 10m é você que marca; se você cair, o mestre tira os efeitos. |
| Harmonia | Ativada | sem gastar ação · sem MP | Você entra sozinho na terceira Calma seguida; aperte para marcar os aliados no raio de 10m. No fim, todos curam 3d8 e perdem as condições debilitantes. O +2d8 vale nas curas por magia e por habilidade; o botão Cura é do mestre. |

### Mestre

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Golpe de Ki | Ativada | Bônus · 4 MP | O alcance de 3m do ataque desarmado é do mestre; o dano vale para arma branca (o ataque desarmado do Monge entra na ficha como arma); a ação gasta é premissa minha. |
| Barreira de Ki | Ativada | Reação · 8 MP · reação a ataque | O empurrão de 3m é do mestre (o app não move ninguém). |
| Canhão de Ki Devastador | Ativada | Completa · sem MP · 1 de 1 por dia | O empurrão (Resistência Física) e não poder gastar MP no próximo turno são do mestre. |

### Necromante

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Aura Decadente | Automática |  | Impedir ressurreição, −2 de resistência física e 1d4 de dano por turno nos inimigos a 5m são do mestre. |
| Legião Profana | Ativada | sem gastar ação · 10 MP · invoca 6× Lacaio Morto-Vivo | Entram os 6 lacaios (o mestre tira os que não quiser). Quando a duração acaba o log avisa: tirar do combate e devolver 1d6 MP por lacaio restante são do mestre. |
| Vínculo Obscuro | Ativada | sem gastar ação · sem MP | Transferir 1d6 LP é no botão "Vínculos" do painel do mestre; o reforço dos mortos-vivos é dele, à mão. |

### Espiritista

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Aliança Espectral | Ativada | Bônus · sem MP · 1 de 1 por combate · invoca Espírito de Cura ou Espírito de Ataque | A cura e o dano do espírito saem dos dados dele, em "Seus invocados"; quem os recebe é do mestre. |
| Sustento Espiritual | Ativada | sem gastar ação · sem MP | Aperte quando um espírito curar um aliado ou ferir um inimigo (o app não detecta). |
| Chamado dos Ancestrais | Ativada | sem gastar ação · sem MP · invoca Espírito Protetor ou Espírito Guerreiro ou Espírito da Morte | O dano do guerreiro e o da morte saem dos dados deles, em "Seus invocados". Os 2 LP por turno do Espírito da Morte e tirar o +2 AP se o protetor cair são do mestre. |

### Arauto

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Maldição Debilitante | Ativada | Padrão · 8 MP | O alvo precisa estar visível (é do mestre); só uma criatura de cada vez (o app tira a maldição do alvo anterior). |
| Vínculo Doloroso | Ativada | Completa · 12 MP | A propagação do dano é do mestre, no botão "Vínculos" do painel (Propagar metade): o app não propaga sozinho. |
| Ceifar a Essência | Ativada | sem gastar ação · 18 MP · 1 de 1 por dia | A explosão de 10d8 quando o marcado cai é do mestre. |

### Animante

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Ciclo Vital | Ativada | sem gastar ação · 10 MP | Use quando um aliado cair a 0 LP (o app não confere). |
| Fraternidade | Ativada | sem gastar ação · sem MP · 3 de 3 por dia · 1 de 1 por combate | Os +3 LP e +2 MP ao sofrer ataque são do mestre; doar até 25 LP é no botão "Vínculos" do painel dele. |
| Animação | Ativada | sem gastar ação · 15 MP · invoca Magia-Viva | Combatente e Curadora rolam o dado em "Seus invocados"; o que cada tipo faz além disso e tirar a magia-viva quando a duração acaba são do mestre. |

### Naturomante

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Vanguarda | Ativada | sem gastar ação · sem MP · 1 de 1 por combate | São os 5 orbes de um aliado fortalecido ou curado, somados num dano só em cada inimigo marcado; os elementos, mais aliados e o +1d4 deles são do mestre. |
| Vínculo Florido | Ativada | sem gastar ação · sem MP | Transferir 1d6 LP é no botão "Vínculos" do painel do mestre; reviver o aliado que caiu é na Cura dele. |
| Força da Vida | Ativada | sem gastar ação · 10 MP · 1 de 1 por combate | O dano e a cura vêm no começo do turno de cada um; a desvantagem nos ataques dos inimigos nesse turno, o +2d8 dos invocados e os +10 MP e LP do final são do mestre. |

### Guardião

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Postura Bestial | Ativada | Bônus · sem MP | Os +3 de RES e os 5 LP temporários do Urso, o passo de 3m do Lobo e ignorar cobertura da Águia são na mão; a ação é "livre" (Bônus). |
| Mimetismo Feral | Só texto |  | Só texto por decisão do dono. |
| Fúria da Natureza | Ativada | sem gastar ação · 18 MP · 1 de 1 por dia | O app cobra o MP e marca a forma; os números são na mão. |

### Arquimago

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Teia da Realidade | Automática |  | As duas conjurações gastam uma ação só (a da primeira) e cada uma paga +1 MP e o limite de MP por turno; o par pendente só vale na tela atual (recarregar a página o esquece). |
| Anulação Mágica | Ativada | sem gastar ação · 8 MP | O app cobra o MP; o teste de FOC contra a RES Mágica e cancelar a magia são do mestre. |
| Manipulação Elemental | Automática |  | Trocar o elemento da magia antes de lançar é na mão. |

### Metamágico

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Intensificação Mágica | Automática |  | O jogador liga a opção a cada conjuração; só entra se o estágio tem dano ou cura. |
| Conjuração Rápida | Automática |  | A ação Bônus só se gasta se ela estiver disponível; vale uma vez por turno (rodada, para quem age uma vez por rodada). Magia de Reação ou de Movimento não muda. |
| Estágio Quatro | Automática |  | Vale sobre o último estágio da magia (premissa minha: o texto não diz qual estágio recebe os efeitos); a DT é a desse estágio. Área ×2 e a duração maior das sustentadas são do mestre. |

### Glifomante

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Glifo de Proteção | Ativada | sem gastar ação · 8 MP | O app cobra quando você usa (inscrever ou disparar é um uso só); o elemento do explosivo e o teste de Reflexos são do mestre. |
| Sentinela Rúnica | Ativada | Completa · 12 MP · invoca Golem Arcano | Quando a duração acaba o log avisa: tirar o golem do combate é do mestre. |
| Selo do Arcanista Supremo | Ativada | Completa · 20 MP · 1 de 1 por dia | Quem está no círculo é você que marca; barrar magias de nível 3 ou mais é do mestre. |

### Espectro

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Desvanecer | Ativada | Bônus · 6 MP | A desvantagem dos ataques contra ele é do mestre; fora de combate dura 15 minutos; a ação gasta é premissa minha. |
| Sombras Penetrantes | Automática |  | Desvantagem do alvo nas resistências e o dano ao errar são do mestre. |
| Assassino Etéreo | Ativada | sem gastar ação · 8 MP | Use antes de um ataque furtivo; trocar o dano para mágico (resistências) é do mestre. |

### Estrategista

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Ataque Calculado | Automática |  | Vale só na primeira rodada, contra o alvo escolhido que ainda não agiu. |
| Reflexos Táticos | Ativada | Reação · sem MP · 1 de 1 por combate · reação a ataque, armada | A esquiva em si é a de sempre (Reflexos); a habilidade dá o contra-ataque quando ela anula o dano e a Retaliação quando o personagem leva dano corpo a corpo sem esquivar. O texto limita só a esquiva ("um primeiro ataque, uma vez por combate"); o app conta os dois no mesmo uso por combate (premissa minha). |
| Ritmo da Batalha | Ativada | Bônus · 10 MP · 1 de 1 por combate | Dois ataques numa só ação e a desvantagem dos inimigos no turno seguinte são do mestre; a ação gasta é premissa minha. |

### Embusteiro

| Habilidade | Modo | Ativação | Fora do automático |
| --- | --- | --- | --- |
| Imagem Espelhada | Ativada | Padrão · 6 MP · invoca Imagem Espelhada | O teste de Percepção (DT 15) e tirar a duplicata quando atingida ou depois de 1 minuto são do mestre. |
| Passo do Enganador | Ativada | Movimento · 8 MP | Trocar de lugar e o teste de Resistência Mental do alvo são do mestre. |
| Fantasma da Traição | Ativada | Completa · 18 MP · 1 de 1 por dia | O teste de Resistência Mental (se passar, tire o efeito) e quem ele ataca são do mestre. |
