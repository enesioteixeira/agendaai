# Front-end do Mensvra Channel — desenho

**Data:** 2026-08-21 · **Estado:** entregue na branch `mensvra` (commit `73b5c55`).

> **Status (2026-08-23).** Este arquivo é o **registro da entrega de front end**, não a especificação vigente da interface. O desenho de tela do produto passou para `docs/00-spec-mensvra-channel.md` — inbox e operação em §8, editor de fluxo e estúdio de agentes em §7, plataforma e backoffice em §17. As decisões de identidade visual, tipografia, casca de 60px e a régua como dispositivo funcional continuam valendo e não foram repetidas lá. As pendências da §10 e da §11 estão reconciliadas no §27 do spec.

## 0. Decisões tomadas

| Eixo | Decisão |
|---|---|
| Semântica do fluxo | **Híbrido** — um canvas, nós determinísticos e nós de IA no mesmo grafo |
| Escopo | Tudo, incluindo Catálogo, Pedidos e Base de Conhecimento (hoje "em breve") |
| Dados | Ligado de verdade — migrations novas contra o Postgres local |
| Identidade | Mão livre dentro da família Mensvra |
| Canvas | `@xyflow/react` como motor de interação, **nós e arestas autorais** |
| Chassi | Nada portado do ERP — componentes escritos do zero, sob demanda de cada tela |
| Playground | Interface completa, execução simulada |

## 1. Tese

A marca é **medida** (*mensvra*, latim). O material comercial expressa isso com uma
régua física na borda da página. O produto não usa nada disso.

O desenho pega o dispositivo mais distintivo da identidade e o torna **funcional**:
a régua aparece onde medir é real, e em nenhum outro lugar.

## 2. Tokens

### 2.1 Cor

Paleta navy / azul-elétrico / roxo **intacta** — contrastes AA já medidos, parentesco
com o Mensvra ERP preservado.

**Adição:** `--latao` (#C98A2B), a segunda cor da marca no material comercial.
No deck ela marca onde o dinheiro vaza; no produto, onde o dinheiro se move.

**Eixo semântico do canvas** — cor por substância, nunca por enfeite:

| Família | Cor | Nós |
|---|---|---|
| determinístico | azul (`--acento`) | mensagem, pergunta, condição, ação, fim |
| inteligência | roxo (`--roxo`) | agente |
| humano | ciano (`--ciano`) | fila, handoff humano |
| dinheiro | latão (`--latao`) | cobrar, pedido |
| externo | cinza (`--texto-fraco`) | webhook, ERP |

Semânticas (`--perigo`, `--atencao`, `--sucesso`) ficam **fora** da paleta de nós:
um nó vermelho passaria a parecer erro.

### 2.2 Tipografia

| Face | Papel | Justificativa |
|---|---|---|
| **Archivo** 600/800, tracking −0.03em | Display: títulos, numerais de KPI, tipo do nó | Face da marca no material comercial |
| **IBM Plex Sans** | UI densa, 12–14px | Desenhada para interface técnica; Latin-Extended sólido (acentos, ç) |
| **IBM Plex Mono** | DSL de condição, variáveis, tools, IDs, chaves, tokens | Superfícies de dado literal |
| **Source Serif 4** | Prosa que o tenant escreve: persona, respostas rápidas, base | Único lugar onde um humano redige |

Mono e serifa carregam só nas rotas que as usam.

### 2.3 Assinatura — a régua

Três expressões, três quantidades reais:

1. **Coordenada** — réguas em latão no topo e à esquerda do canvas, ritmo mm/cm.
   Orientam ao arrastar e panoramizar. É o que régua faz em CAD e no Figma.
2. **Passos** — faixa sob o canvas medindo os caminhos críticos do fluxo:
   `até humano: 2 · até o pedido: 4 · caminho mais longo: 9`.
   É "do primeiro oi até o pedido faturado, medido" virando instrumento.
3. **Espera** — na inbox, medindo o tempo até a primeira resposta.
   Já é funcionalidade do produto e é o número que o material comercial usa para vender.

## 3. Casca

O token `--larg-lateral-min: 60px` já existe no `globals.css` e nunca foi usado.
Vira o padrão.

```
+----+--------------+--------------------------+--------------+
| 60 | contextual   |  superficie de trabalho  |  inspetor    |
+----+--------------+--------------------------+--------------+
| A  | conversas    |  timeline                |  contato     |  inbox
| B  | agentes      |  editor de versao        |  --          |  estudio
| C  | paleta de nos|  canvas                  |  no          |  fluxo
| D  | --           |  painel medido           |  --          |  painel
| E  | secoes       |  formulario              |  --          |  config
+----+--------------+--------------------------+--------------+
```

Devolve 172px à inbox (que já tinha 3 colunas) e dá tela cheia ao canvas.
Rótulos em hover/focus, atalho por seção, `title`. No celular, a espinha vira
barra inferior.

## 4. Editor de fluxo

### 4.1 Motor

`@xyflow/react` v12 para pan, zoom, arraste, conexão, seleção e minimapa.
Todos os nós e arestas são componentes autorais.

Componente cliente puro — não toca os 10 ms de CPU do Workers; o bundle vai como
asset estático.

### 4.2 Nós

Derivados do doc 05 §3.2, sem `agendar` (módulo congelado, doc 12 §5.5),
mais o nó de agente que o modelo híbrido exige.

| Nó | Família | Config |
|---|---|---|
| `inicio` | — | gatilho: canal, palavra-chave, horário |
| `mensagem` | azul | texto com interpolação, mídia |
| `pergunta` | azul | texto, variável, opções, validação, `maxTentativas` |
| `condicao` | azul | — (condições vivem nas arestas) |
| `acao` | azul | `salvar_variavel` · `marcar_tag` · `webhook_tenant` |
| `agente` | roxo | persona, provedor/modelo, tools, bases, guardrails — **inline** |
| `humano` | ciano | fila destino, motivo |
| `cobrar` | latão | valor, descrição |
| `fim` | azul | mensagem de despedida |

O nó `agente` carrega a própria configuração: dois nós `agente` no mesmo fluxo
podem ter personas, provedores, tools e bases diferentes. Um agente publicado no
estúdio vira **subgrafo reutilizável** arrastável para qualquer fluxo — o
equivalente da *service task* do Camunda.

### 4.3 Requisitos de edição

- Arraste com snap à grade, alinhamento e distribuição
- Conexão por alça com validação imediata
- Desfazer/refazer com histórico
- Inspetor por nó; DSL de condição em **editor guiado**, nunca JSON cru:
  `[variável] [operador] [valor]` — os oito operadores fechados do doc 05
  como `select`. A DSL é input de usuário e nunca passa por `eval` (RCE).
- **Validador de publicação** em faixa permanente: nó órfão, ciclo sem saída,
  variável usada antes de coletada, saída condicional sem aresta `padrao`.
  Sem `padrao` o fluxo **não publica** — conversa nunca pode ficar sem saída.
- Versionamento visível: `v3 rascunho` / `v2 no ar` / diff / rollback
- **Publicar = congelar**, com aviso de que conversas em andamento terminam na
  versão em que começaram

## 5. Estúdio de agentes

Cinco abas, contra o `textarea` + `select` de hoje:

| Aba | Conteúdo |
|---|---|
| Persona | Editor em serifa, contador, moldura anti-injection mostrada como o agente a recebe |
| Cérebro | Provedor/modelo com custo por 1k tokens; tools como toggles agrupados por domínio, cada uma declarando o que lê e o que escreve; bases vinculadas |
| Limites | Horário de atuação (grade semanal), handoff, modo PII, teto de tokens |
| Playground | Conversa de teste + painel do turno (nó aceso, tools chamadas, trechos recuperados, tokens, custo). Execução simulada |
| Desempenho | Resolução, handoffs, custo, conversas por dia |

## 6. Modelo de dados

`Conversa.fluxoVersaoId` já existe como FK lógica esperando estes modelos.

```prisma
FluxoArvore   empresaId, nome, ativo, versaoAtivaId, deletedAt
              @@unique([empresaId, nome])

VersaoFluxo   empresaId, fluxoId, numero, status(rascunho|publicada|arquivada),
              publicadaEm   @@unique([empresaId, fluxoId, numero])

NoFluxo       empresaId, versaoId, chave, tipo, config Json, x Int, y Int
              @@unique([empresaId, versaoId, chave])

ArestaFluxo   empresaId, versaoId, deNoId, paraNoId, ordem Int,
              condicoes Json, ehPadrao Boolean
```

Zod `discriminatedUnion('tipo')` em `packages/core/atendimento` — config inválida
não publica; validação na escrita, não na execução.

Ordem obrigatória: **migration → conferir → código** (`CLAUDE.md`).

## 7. Acréscimos aprovados

1. **Painel de entrada** — os três vazamentos do material comercial como
   instrumento vivo: contatos → atendidos → qualificados → pedidos, com a perda
   visível em cada emenda.
2. **Simulador no editor** — roda um cliente fictício pelo fluxo e acende os nós
   no caminho percorrido. O `bpmn.ts` do ERP já previa exatamente isto: o tipo
   `EstadoDoNoBpmn` com `pendente | aceso | concluido` existe porque "o mesmo
   grafo é desenhado em três lugares: desenho do processo, instância em
   andamento, trilha do que já passou".
3. **Trilha na inbox** — a terceira vista prevista pelo `bpmn.ts`: no painel do
   contato, o mini-diagrama do caminho que aquela conversa realmente percorreu.
4. **Diff entre versões** — v2 → v3 com nó adicionado, removido e alterado
   destacados. Publicar congela; ver o que mudou importa.
5. **Custo por caminho** — o editor sabe quais nós chamam o modelo e estima
   "este caminho custa ~R$ 0,12 por conversa". Amarra o editor ao modelo de
   preço do doc 06 e é medida de novo.
6. **Paleta de comando (Ctrl+K)** — saltar para conversa, contato, agente ou
   fluxo pelo nome. Quem vive no app o dia inteiro não navega por menu.
7. **Estados vazios que ensinam** — no primeiro dia quase toda tela está vazia;
   cada vazio carrega a próxima ação, não um encolher de ombros.

## 8. Ordem de entrega

| # | Entrega |
|---|---|
| 1 | Fundação: tokens, tipografia, casca de 60px, componentes autorais |
| 2 | Modelo + editor de fluxo: migration, Zod, actions, canvas |
| 3 | Estúdio de agentes: 5 abas + playground simulado |
| 4 | Inbox remigrada + régua de espera + trilha |
| 5 | Painel de entrada |
| 6 | Catálogo, Pedidos, Base de Conhecimento |
| 7 | Contatos, filas, motivos, respostas, canais, integrações, config, login |

## 9. Invioláveis que este desenho respeita

- **Regra 3** — tenant sempre da sessão JWT; nenhum seletor de empresa na UI
- **Regra 10** — escrita disparada por IA sempre via `PropostaAcao`
- **Regra 11** — contexto de tool da conversa autenticada, nunca do texto do modelo
- **Regra 13** — `prisma migrate`, nunca `db push`
- **Regra 14** — Zod em toda borda; schemas em `packages/core`
- **Regra 16** — dinheiro em centavos (`@mensvra/dinheiro`)
- **Regra 17** — domínio em pt-BR sem acentos; infraestrutura em EN
- **DSL nunca por `eval`** — operadores fechados em enum Zod

---

## 10. Estado da entrega — 2026-08-22

### Feito e verificado

| # | Entrega | O que entrou |
|---|---|---|
| 1 | Fundação | `--latao` medido (6,00:1 escuro · 4,96:1 claro), 5 famílias de nó como aliases, tokens de canvas; 4 faces via `next/font` (o app nunca havia carregado fonte — "Inter" era só string CSS e caía em Segoe UI); espinha de 60px com ícone + micro-rótulo; grupos de rota `(estudio)` e `(catalogo)`; `EmConstrucao` |
| 2 | Modelo + editor de fluxo | 4 models Prisma + enums; `packages/core/.../fluxo/` com schemas Zod, validador (interseção entre caminhos), avaliador da DSL sem `eval`, régua de passos em 0-1 BFS — **39 testes**; canvas React Flow com nós/arestas/inspetor/paleta/réguas autorais; server actions |
| 3 | Estúdio de agentes | Registry de 12 ferramentas + 8 modelos (**7 testes**); 5 abas (Persona com moldura anti-injeção visível, Cérebro, Limites, Playground simulado, Desempenho); gráficos SVG autorais |
| 4 | Inbox | Régua de espera contra o prazo da fila (**4 testes**), ligada na barra da conversa |
| 5 | Painel | Funil com os três vazamentos do material comercial, visíveis e nomeados |
| 6 | Telas "em breve" | Conhecimento, Catálogo, Pedidos |
| 7 | Telas antigas | Tipografia de display unificada em 8 arquivos |

**Verificação:** 396 testes (201 core · 79 canais · 67 web · 58 dinheiro · 34 ui · 18 integrações · 6 ia) · typecheck limpo em todos os pacotes · build de produção compila.

### Pendente, e por quê

| Pendência | Motivo |
|---|---|
| ~~**Migration não aplicada**~~ **RESOLVIDO em 2026-08-22** | A causa era mais funda que o serviço parado: `/c` não existia dentro da distro WSL `docker-desktop` (o C:\ estava montado em `/mnt/host/c`), então o `wsl-bootstrap` não achava a própria imagem base — sem `/usr`, sem `dockerd`, sem pipe no Windows. Resolvido com `ln -sfn /mnt/host/c /c` dentro da VM. ⚠️ O symlink mora na VM e se perde em `wsl --unregister` ou reset de fábrica. |
| **Fluxo, Painel, Conhecimento, Catálogo, Pedidos, Playground e Desempenho com dados de exemplo** | Cada um declara na tela que é demonstração. Ligar os que já têm model (fluxo) depende só da migration; os demais dependem das Fases D e F. |
| **Edição de condição de aresta pelo canvas** | O inspetor edita nó; a condição da aresta ainda se edita pelo modelo. O editor guiado (`[variável] [operador] [valor]`) está desenhado e o schema o suporta. |
| **Simulador, trilha na inbox, diff de versões, custo por caminho, ⌘K** | Acréscimos 2–6 da seção 7. O `bpmn.ts` do ERP e o campo `estadoDeSimulacao` já anteciparam o simulador. |

### Segunda entrega — 2026-08-22 (avaliação de usabilidade → roteiro aprovado)

A avaliação do projeto produziu um roteiro de cinco itens, aprovado pelo dono. Três estão fechados.

| # | Entrega | O que entrou |
|---|---|---|
| 1 | **Construtor ligado ao banco** | `packages/db/src/atendimento/fluxo.ts` — a tradução `chave↔id` num lugar só, com `gravarGrafo` em transação (substituição total, recusa versão publicada) e `publicarVersao` congelando e copiando em profundidade. **9 e2e** contra Postgres real |
| 2 | **Plano e consumo** | `core/plataforma/troca.ts` (**13 testes**), `db/plataforma/planos.ts` (**11 e2e**), migrations `troca_de_plano` e `plano_publico`, tela `/configuracoes/plano`, consumidor `trocas-de-plano` no worker, grupo de rotas `(ajustes)` com coluna contextual |
| 3 | **Alcance por largura** | Painel do contato por gaveta abaixo de `xl`; régua de espera devolvida ao celular; inspetor do fluxo vira folha inferior abaixo de `lg`; peças da paleta viram botões — acrescentar nó deixa de ser função exclusiva de quem usa mouse |

| 4 | **Visão do supervisor** | Escopo `atendimento:supervisionar` (**13 testes** de permissão no núcleo); `db/atendimento/supervisao.ts` com carga do time, semáforo de filas, destinos e transferência (**10 e2e**); migration `supervisao` (índice + escopo + backfill); `PainelDoTime` na coluna vazia da inbox e `TransferirConversa` na barra. **Dois buracos de autorização fechados** — ver abaixo |

**Verificação:** 581 testes · typecheck limpo nos 11 projetos · build de produção verde · migrations aplicadas no banco local (nenhuma no Neon).

Resta o item 5 (LGPD + chaves de API).

### O que o item 4 encontrou antes de construir

O mapeamento do terreno (cinco leituras paralelas do código existente) devolveu três fatos que mudaram a forma do trabalho:

1. **A transferência não existia.** O `CLAUDE.md` afirmava que a branch a entregava; não havia função, action nem botão em lugar nenhum. O caminho oficial era uma frase de erro — *"peça para ele devolver para a fila"* — que obriga o supervisor a pedir por fora do sistema um passo que deveria dar dentro dele. A linha do `CLAUDE.md` foi corrigida **e a correção ficou registrada**, porque planejar em cima de uma linha de status é planejar em cima do que ela afirma.

2. **`devolverConversaAction` não conferia de quem era a conversa.** Exigia só `atendimento:responder` e o claim filtrava apenas por `estado: "humano"`. A tela escondia o botão de quem não era o dono; `"use server"` publica cada export como ENDPOINT, e um POST montado à mão tirava a conversa da mão de qualquer colega. O próprio arquivo documenta esse raciocínio vinte linhas acima, ao explicar por que "encerrar sem motivo" foi removido em vez de mantido — aplicado tarde demais aqui.

3. **`responderConversaAction` roubava a conversa reservada pela carteira.** `fila_humano` não significa "sem dono": `rotearConversa` grava o atendente escolhido pela distribuição **sem tocar no estado** (decisão documentada). A conversa que a distribuição por CARTEIRA reservou para o vendedor daquele cliente fica em `fila_humano` já com dono — e o `update` incondicional deixava o primeiro colega que digitasse levar a conta, derrubando em silêncio a razão de existir da carteira.

Os três foram verificados por leitura direta do código antes de qualquer mudança. A correção dos dois últimos não foi um remendo em cada ponto: a regra saiu para `packages/core/src/atendimento/permissoes.ts` e passou a ser **consultada pela tela e pelo endpoint**. O bug existia porque havia duas respostas para a mesma pergunta; a defesa é não haver duas.

### Três erros meus que os próprios testes pegaram

Ficam registrados porque cada um é uma lição sobre onde este projeto vaza:

1. **O fluxo de exemplo não passava no próprio validador**, e o comentário do arquivo afirmava que passava. A cobrança usava `{{total_do_pedido}}`, que nó nenhum coletava. A causa é de modelagem: um nó `agente` não pode DECLARAR as variáveis que produz. Corrigido tornando a gravação explícita — e a limitação está escrita no arquivo, não silenciada.
2. **42 e2e passavam por não rodar.** O vitest não lê `.env`; sem `export DATABASE_URL` no shell, os 13 arquivos de banco pulavam calados — `isolamento.test.ts` incluído, que é a prova da regra 1. O `AGENTS.md` chegava a afirmar que os comandos funcionavam sem prefixo (verdade para o Prisma, falso para o teste). Fechado em `vitest.banco-de-teste.ts`.
3. **`centavosParaTexto` usada como se fosse o formatador.** Ela é a PONTE para `formatarMoeda`; sozinha, põe `1190.00` na tela onde deveria estar `R$ 1.190,00`. E `${n} ${rotulo}s` escrevia "1 canais" na vitrine de preços.

### Uma regra de produto que morava só num comentário

O plano **Fundador** trazia no seed a frase *"não aparece em tabela pública"* — e a primeira tela nova a violou, listando-o para todos os tenants. A regra virou coluna (`PlanoLicenca.publico`), com teste provando que ele some da vitrine **e** continua visível para quem já o contratou. Regra de preço em comentário é regra que a próxima tela quebra.

### Um erro que o próprio teste mascarou

Vale registrar porque a lição não é sobre supervisão, é sobre como escrever fixture.

`esperaPorFila` contava "esperando" como **aberta sem atendente**. Parecia certo e passou nos testes — porque o fixture derivava o estado do dono (`estado: dono ? "humano" : "fila_humano"`). Com estado e dono sempre alinhados, as duas definições coincidem e o teste não distingue uma da outra.

Fora do fixture elas divergem em dois pontos, ambos reais:

- `rotearConversa` grava o atendente escolhido pela distribuição **sem tocar no estado**, então existe conversa `fila_humano` já reservada — o cliente continua esperando, e a contagem por "sem dono" a perdia;
- conversa no **bot** não tem atendente e ninguém está esperando gente — a IA está atendendo —, e a contagem por "sem dono" a somava à fila humana, inflando o número em que o supervisor decide se chama reforço.

A correção foi contar por ESTADO e acrescentar uma quarta coluna, "no bot": fila sem ninguém esperando não é fila vazia, e sem essa coluna o gerente concluiria que a fila está parada e tiraria gente dela.

Um caso ficou como estava depois de examinado: conversa **no bot** com o prazo vencido **conta como atrasada**. O prazo é promessa ao cliente, não ao motor, e é a mesma régua do filtro "estourado" da inbox — um semáforo que discordasse dela faria o supervisor ver 3 e a lista mostrar 4.

### Decisões tomadas durante a construção

- **`@mensvra/core` ganhou dois subcaminhos puros** (`/fluxo` e `/registry`). O barril reexporta `crypto`, que usa `node:crypto` e derruba o build do webpack em componente de cliente. Toda tela nova que precisar do core passa pela pergunta: isso é puro?
- **Modo PII e teto de tokens saíram de "campo do agente" para "herdado da empresa"** — são de `ConfigIAEmpresa`, valem para todos os agentes. Editáveis por agente ensinariam que dá para ter um mascarando CPF e outro não.
- **Custo de modelo é faixa, não preço por 1k tokens.** Número de fornecedor envelhece calado e vira desinformação com cara de precisão. O custo real sai medido de `UsoIA`.
- **`centavosParaTexto`** em `lib/moeda.ts`: o chassi formata `Dinheiro | string`, e `valor / 100` no JSX é float (`43760/100` = 43.760000000000005). Aritmética inteira, com teste.

---

## 11. Revisão de front end — 2026-08-22 (terceira entrega)

Pedido: *"revise todo o front end e melhore, deixando o sistema mais bonito e funcional"*. O diagnóstico saiu de **46 capturas de tela** (desktop escuro e claro, celular) de todas as rotas, mais a leitura do código de cada tela. A fundação (tokens, quatro faces, espinha, chassi) está certa e **não muda**; o que esta rodada faz é fechar o que a fundação ainda não alcançava.

### 11.1 O que as capturas mostraram

| # | Achado | Onde | Gravidade |
|---|---|---|---|
| 1 | **Cabeçalho da conversa colapsa em 1440px**: o nome do cliente vira "+…" e a linha de canal/fila quebra palavra por palavra. Causa: `flex-1` sem base mínima numa linha `flex-wrap` com badges, régua (168px) e quatro botões — sobra ~20px para o título. | `inbox/BarraDaConversa` | bug visível na tela mais usada |
| 2 | **O nome do agente não aparece no cabeçalho do Estúdio.** A página (server) lia `RASCUNHO_DE_EXEMPLO.nome` de um módulo `"use client"`; atravessando a fronteira, o export vira referência de cliente e a propriedade chega `undefined`. O mesmo objeto passado inteiro como prop funciona (é resolvido no cliente) — por isso só o `nome` sumia. | `agentes/[id]/page` + `estudio/Estudio` | bug |
| 3 | **`R$ 41863,00`** no painel: `centavosParaTexto(...).replace(".", ",")` perde o separador de milhar. | `painel/Painel` | bug |
| 4 | **Glifos de texto como ícone** (`☀`, `☾`, `⏻`): dependem da fonte do sistema; o `⏻` renderiza como caixa vazia na captura do plano. | `AlternadorDeTema`, `(painel)/layout` | inconsistência |
| 5 | **Rótulos da espinha truncados** ("CONTAT…", "CATÁLO…"): 8 letras em 9px caixa alta não cabem em 52px. | `Espinha` | inconsistência |
| 6 | **Equipe, convite e aceite de convite fora do chassi**: CSS inline (`estilos-ponte`), tabela crua, `font-family: system-ui`. É a primeira tela que um membro novo da equipe vê. | `configuracoes/page`, `ConvidarForm`, `convite/[token]`, `AceitarConviteForm` | inconsistência forte |
| 7 | **Portas de entrada sem identidade**: login, cadastro e convite são um formulário solto no canto superior de uma tela vazia; nenhuma marca, nenhum logotipo. O 404 e o erro global idem, com cor crua e `system-ui` (`app/error.tsx` ainda devolvia `<html>` dentro do layout raiz — HTML aninhado). | `login`, `cadastro`, `convite`, `not-found`, `error` | identidade |
| 8 | **"Novo X" sempre no fim da página**: em sete listas o formulário de criação fica abaixo da dobra, e a ação primária não existe no topo. O `ColunaContextual` já previa um slot `acao` e ninguém o usava. | agentes, fluxos, contatos, canais, integrações, filas, respostas | funcional |
| 9 | **Status da assinatura em inglês** ("trial") no cabeçalho do plano. | `plano/TelaDoPlano` | texto |
| 10 | Títulos de página variam (19/20/22px, com e sem `text-texto`). | várias | consistência |

O que está **bem e fica como está**: inbox (lista, painel do time, composer, timeline), construtor de fluxo com as réguas, estúdio (abas), painel com o funil, plano e consumo, filas, tema claro, celular.

### 11.2 Decisões desta rodada

- **Nenhum token novo, nenhuma face nova.** A revisão usa o que já existe; o que faltava era alcance, não vocabulário.
- **A régua continua só onde medir é real** (§2.3). A porta de entrada NÃO ganha régua decorativa: ganha o logotipo em curvas, a frase do produto e o formulário num chassi — e nada mais.
- **Criar passa a ser ação do cabeçalho**: `CabecalhoDaTela` (título + descrição + ações) e `Revelavel` (gatilho no cabeçalho, painel abaixo, por contexto) substituem o "formulário no fim da página". Lista vazia abre o painel sozinha — no primeiro dia a tela convida; no centésimo, não atrapalha.
- **Ícone é SVG do chassi**, nunca glifo de fonte: `sol`, `lua`, `sair`, `mais`, `seta` entram em `@mensvra/ui`.
- **Cabeçalho da conversa em duas linhas**: identidade + ações em cima; estado, prazo, régua e etiquetas embaixo. O título ganha base mínima (`basis-[220px]`), que é o que o impede de colapsar.
- **`MolduraDeEntrada`** é a casca de login/cadastro/convite: painel de marca à esquerda a partir de `md` (logotipo, frase), formulário à direita; no celular, símbolo + formulário.

### 11.3 Entregas

1. `@mensvra/ui`: cinco ícones novos.
2. Casca: espinha sem truncar; tema/sair com ícone.
3. `componentes/`: `CabecalhoDaTela`, `Revelavel` (+ `GatilhoRevelavel`, `PainelRevelavel`), `MolduraDeEntrada`.
4. Inbox: `BarraDaConversa` em duas linhas (achado 1).
5. Estúdio: cabeçalho lê `rascunho.nome` (achado 2).
6. Painel: dinheiro por `formatarMoeda` (achado 3). Plano: status em português (achado 9).
7. Equipe + `ConvidarForm` + convite + `AceitarConviteForm` no chassi (achado 6). `estilos-ponte` deixa de ter importador fora da agenda congelada.
8. Login, cadastro, convite, landing, 404, erro com `MolduraDeEntrada`/tokens (achado 7).
9. Sete listas com `CabecalhoDaTela` + `Revelavel` (achado 8).
10. Documentação: `apps/web/AGENTS.md`, `packages/ui/AGENTS.md`, `CHANGELOG.md`.

Verificação: typecheck e testes de `@mensvra/ui` e `@mensvra/web`, e uma segunda rodada de capturas nas mesmas rotas para comparar.

### 11.4 Resultado

- Typecheck limpo em `@mensvra/ui` e `@mensvra/web`; 34 + 67 testes verdes; `pnpm lint` verde.
- Segunda rodada de capturas (45 telas: escuro, claro, celular, mais 8 listas com o painel de criação aberto): os dez achados fechados — cabeçalho da conversa em duas linhas a 1440px e no celular, nome do agente no estúdio, `R$ 41.863,00`, espinha com "CONTATOS"/"CATÁLOGO" inteiros (e com acento: `leading-none` + `overflow: hidden` cortava o agudo em caixa alta — virou `leading-[1.2]`), ícones SVG, equipe em chassi, portas de entrada com marca nos dois temas e no celular.
- O script de captura virou `apps/web/scripts/capturar-telas.cjs` (Chrome headless por CDP, sem dependência nova) para a próxima rodada não começar do zero.
- **Celular, fechado na mesma rodada:** o cabeçalho da conversa ocupava ~260px (quatro botões em duas linhas). Agora só "Assumir" fica à vista abaixo de `sm`; Contato, Transferir, Devolver e Encerrar abrem por "Mais" — um conjunto só de elementos, reordenado por CSS (`sm:order-last` na primária), para não duplicar formulários e modais por largura.
- As telas da agenda (módulo congelado, `CLAUDE.md`) não foram tocadas de propósito.
