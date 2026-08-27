# AGENTS.md — apps/web

> **Spec:** `docs/00-spec-mensvra-channel.md` §8 e §17 — a fonte de verdade do produto; este arquivo descreve o módulo e suas invariantes.

## Propósito

Next.js App Router (deploy: Cloudflare Workers via OpenNext — doc 01 §1.1). Três superfícies: **painel** `app.atende-ai.com.br` (rotas `(painel)/`, tenant SEMPRE da sessão JWT), **booking pública white-label** `{slug}.atende-ai.com.br` (rotas `(publico)/[slug]/` — única superfície host→tenant), e **API/webhooks** (`api/v1/` versionada; `api/webhooks/*` valida assinatura e SÓ enfileira).

## Contratos

Toda Server Action valida input com schema Zod de `@mensvra/core`, resolve tenant da sessão JWT e executa sob `runWithTenant` (doc 09 §3.3). Rotas finas em `src/app/`; componentes e actions em `src/modules/<dominio>/`.

## Invariantes

1. Identidade do tenant vem **sempre da sessão JWT** — nunca de URL, input ou saída de IA (regra inviolável 3).
2. Webhook **não processa**: valida assinatura (HMAC/token) e enfileira no pg-boss. Zero lógica de negócio na borda.
3. Lógica de domínio vive em `@mensvra/core` — se um `if` de negócio está num `.tsx`, está no lugar errado.
4. Mutação via GET não existe.

## O que NUNCA fazer

- Nunca importar `@mensvra/canais` (normalização roda no worker — doc 09 §3.2) nem `@mensvra/db/unsafe`.
- Nunca acessar o banco fora de `runWithTenant` (exceção única: `resolverEmpresaPorSlug` da booking, que é interna ao `@mensvra/db`).
- Nunca criar rota fora dos grupos `(painel)`/`(publico)`/`api`.

## Dependências

Importa: `@mensvra/core`, `@mensvra/db`, `@mensvra/ui`, `@mensvra/dinheiro`, `next`, `react`. Ninguém importa o web.

## Fundação visual (Fase A do doc 12)

Tailwind 4 (`postcss.config.mjs` + `@import 'tailwindcss'` no `globals.css`) e o chassi de `@mensvra/ui`. Três coisas que quebram de forma confusa se mexidas sem saber:

1. **Ordem das folhas no `layout.tsx`**: `./globals.css` **antes** de `@mensvra/ui/estilos.css`. O preflight do Tailwind zera borda e espaçamento; se vier por último, desfaz o chassi (mesma especificidade de classe) e a tela renderiza sem moldura — parece estilo faltando, não ordem trocada.
2. **`SCRIPT_DE_TEMA` no `<head>`** (`src/componentes/tema.ts`) roda antes da primeira pintura e escreve a classe `dark` no `<html>`. O tema **escuro é o padrão**, não a preferência do sistema: a identidade Mensvra é o navy, e abrir claro por causa de um ajuste do Windows faria o primeiro contato não parecer o mesmo produto. Daí o `suppressHydrationWarning` no `<html>` — o servidor não emite a classe.
3. **Os tokens de marca moram aqui**, em `src/app/globals.css`, e não no pacote: o chassi lê `var(--token-do-app, literal)`, então o app sempre vence. Os contrastes anotados nos comentários são **medidos** (WCAG AA); não subir luminosidade sem remedir.

Utilitárias Tailwind com nome de token (`bg-superficie`, `text-texto-suave`, `border-borda`, `rounded-2`) vêm do bloco `@theme inline` do `globals.css`.

## Comandos

```bash
pnpm --filter @mensvra/web typecheck
pnpm --filter @mensvra/web build
```

## Estado atual

- [x] Skeleton App Router (layout + landing)
- [x] Auth: `/cadastro` (onboarding cria empresa+admin), `/login`, cookie de sessão (`lib/sessao.ts` — wrapper de next/headers sobre o JWT puro do core), Server Actions em `modules/identidade/actions.ts`
- [x] `(painel)/` protegido: layout checa sessão e redireciona; `/agenda` placeholder mostra tenant+escopos ativos
- [x] Convites: `/configuracoes` (equipe + convites pendentes + gerar link, guard `config:usuarios`), `/convite/[token]` público (aceite cria conta/vínculo + sessão). Envio por e-mail pendente do módulo de e-mail (Fase D) — por ora o link é copiado manualmente
- [x] Deploy Cloudflare Workers via OpenNext (Workers Builds a cada push na main — `atende-ai-web.atende-ai.workers.dev`)
- [x] **Bloco 2 — CRUD da agenda** (`/agenda/*` com abas): serviços (preço em reais no form → centavos na action), profissionais + grade semanal (replace-all), salas/recursos, bloqueios (alvo único validado no Zod), horário de funcionamento por unidade (Json). Actions em `modules/agenda/actions.ts` — padrão sessão → `agenda:configurar` → Zod → `runWithTenant` → `revalidatePath`
- [x] **Bloco 2 — grade da agenda (B3)**: `/agenda` com visões dia (colunas por profissional) e semana (um profissional × 7 dias), slots de 30 min 07–21h no fuso da unidade; criação de agendamento pelo painel (cliente existente ou novo inline) com conflito arbitrado pelo banco (23P01 → mensagem de negócio) e revalidação transacional de bloqueio; concluir/cancelar na própria grade; `/clientes` mínimo (lista + cadastro). Conversão de parede⇄UTC SEMPRE via `paraUtc`/`horaNoFuso` de `@mensvra/core` — `new Date("YYYY-MM-DDTHH:mm")` cru no workerd interpreta como UTC e desloca -3h (bug corrigido no bloqueio)
- [x] **Bloco 2 — booking pública (B4)**: `(publico)/agendar/[slug]` — fluxo server-rendered por searchParams (serviço → profissional → dia → slot → nome/WhatsApp) + `/confirmado`. Slots calculados por `slotsLivres` (@mensvra/core, função pura: grade ∩ funcionamento − ocupados − bloqueios − passado) via `slotsBooking`/`criarAgendamentoBooking` (@mensvra/db, sob runWithTenant do slug). Cliente provisório com dedup por telefone NA transação; conflito = 23P01. Booking por PATH até ter domínio próprio (depois {slug}.dominio → mesma resolução por hostname/KV)
- [x] **Bloco 2 — GCal pull (B5)**: `worker.ts` (entry customizado: fetch do OpenNext + `scheduled` → POST interno em `/api/cron/gcal-pull` com Bearer CRON_SECRET); cron `*/10 * * * *` no wrangler.jsonc (critério ≤15 min). OAuth por profissional: `/api/gcal/conectar` (escopo Google MÍNIMO calendar.freebusy; state HMAC anti-CSRF em `modules/agenda/gcal-state.ts`) → `/api/gcal/callback` (troca code, grava refresh cifrado via `salvarConexaoGcal`, sync imediato). Sync = free/busy 30 dias → bloqueios `origemGcal` replace-all (`aplicarJanelasGcal` — nunca toca bloqueio manual). UI: coluna Google Calendar em /agenda/profissionais (conectar/reconectar/desconectar + última sync). Secrets: GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET/CRON_SECRET; var APP_BASE_URL. Testar cron local: `wrangler dev --test-scheduled` + GET `/cdn-cgi/handler/scheduled?cron=*/10+*+*+*+*`
- [x] **Bloco 3.4 — painel de atendimento**: `/atendimento` (inbox com abas Abertas/Fila/Minhas/Encerradas, assumir com claim atômico anti-corrida) e `/atendimento/[id]` (histórico estilo chat + responder + encerrar). Envio é OUTBOX: a action grava a `Mensagem` de saída como `pendente` na transação — o worker entrega (o web NUNCA toca socket/pg-boss). `/configuracoes/canais` (config:canais): criar canal WhatsApp Baileys, exibir QR de pareamento (decifra `Canal.configCifrada` quando `pareando`), remover (desativa + limpa auth-state). Tempo real = polling via `AutoRefresh` (router.refresh 3–5s) até o worker ter host público (doc 11)
- [x] **Fase A — fundação visual e rebrand** (doc 12 §10): Tailwind 4 + chassi `@mensvra/ui` + tokens de marca Mensvra em `globals.css` (tema escuro padrão, sem piscar); shell do painel reescrito (`(painel)/layout.tsx`) com a marca **Mensvra Channel** e a navegação do produto — Atender / Vender / Automatizar / Configurar, itens não entregues visíveis e esmaecidos; `/inbox` esqueleto em três colunas lendo `Conversa`/`Mensagem` reais (lista viva; timeline e contexto são molduras da Fase B). A rota `/atendimento` continua no ar e é ela que abre ao clicar numa conversa — trocar a fundação visual não pode derrubar a inbox em produção
- [x] **E1 — inbox como operação** (`modules/inbox/`): a lista passou a ler `listarInbox` (`@mensvra/db`) em vez de montar o próprio `findMany` — traz fila, "não lidas" e a situação do prazo já calculada por `situacaoDoPrazo` do núcleo, sem N+1. Filtros por fila/estado/atendente/prazo vivem na URL (`?de=&estado=&fila=&prazo=`), são server-rendered com `<a href>` (funcionam sem JS, sobrevivem ao link compartilhado) e são lidos/validados em `modules/inbox/filtros.ts` — que descarta um `?fila=` que não é do tenant. Com filtro de prazo ligado, a ordenação passa a ser pelo prazo mais apertado (regra do `listarInbox`). Etiquetas aplicadas/removidas na barra da conversa com os tons do chassi; **nota interna** com endpoint próprio (`criarNotaInternaAction` → `NotaConversa`, que não sabe enviar), formulário separado do de resposta, moldura tracejada âmbar no campo e na timeline; respostas rápidas por `/atalho` no composer; **encerrar exige motivo** (`EncerrarConversa` → `encerrarComMotivoAction` → `encerrarConversa`), e a versão sem motivo foi REMOVIDA de `modules/atendimento/actions.ts` — `"use server"` publica endpoint, e mantê-la deixaria o caminho aberto. Polling segue sendo o pulso condicional de `modules/inbox/pulso.ts` (não trocar por outra estratégia)
- [ ] Seletor de empresa no login (quando houver usuário com 2+ vínculos); edição de papéis/vínculos existentes
- [ ] `api/webhooks/{meta,asaas}` (Blocos 3/5), `api/v1/` (Fase 2)
- [x] **Revisão de front end (2026-08-22 — spec §11).** Três componentes de casca novos em `src/componentes/`: **`CabecalhoDaTela`** (título, descrição e o slot `acoes` — a escala do título é uma só, e a ação primária da lista mora no canto direito do cabeçalho); **`Revelavel`** + `GatilhoRevelavel` + `PainelRevelavel` (o formulário de criação nasce fechado atrás do botão do cabeçalho e abre sozinho quando a lista está vazia — por contexto, para o gatilho e o painel serem irmãos no layout e não pai e filho no DOM); **`MolduraDeEntrada`** (login, cadastro, convite: marca em curvas à esquerda a partir de `md`, formulário à direita — **sem régua**, que só aparece onde há o que medir). Sete listas usam o par cabeçalho+revelável (agentes, fluxos, contatos, canais, integrações, filas, respostas). Equipe, convite e aceite de convite saíram do CSS inline; `componentes/estilos-ponte.ts` só tem importador na agenda congelada agora. Ícones `sol`/`lua`/`sair`/`mais`/`seta` entraram no chassi no lugar dos glifos de texto (`⏻` renderizava como caixa vazia).
  ⚠️ **Dois bugs que as capturas de tela pegaram e o typecheck não.** (1) `BarraDaConversa`: título com `flex-1` sem base mínima numa linha `flex-wrap` cheia de botões colapsava a "+…" a 1440px — agora são duas linhas e o título tem `basis-[220px]`; a regra vale para qualquer cabeçalho com ações: **`flex-1` precisa de `basis` mínimo ou quebra de linha antes dele**. (2) Estúdio sem nome: a página de servidor lia `RASCUNHO_DE_EXEMPLO.nome` de um módulo `"use client"` — **propriedade lida no servidor de um export de módulo de cliente chega `undefined`** (o objeto passado inteiro como prop é resolvido no cliente e funciona). Nunca desestruturar no servidor um valor exportado por arquivo `"use client"`.
- [ ] Telas restantes migram para o chassi **oportunisticamente** — quando forem tocadas por outro motivo, não num big-bang. `src/componentes/estilos-ponte.ts` (objetos `CSSProperties` inline) é o que resta da fundação anterior; só a agenda congelada o importa, e ele morre junto com ela
- [x] **Construtor visual de fluxo** (`modules/fluxos/`, rotas `(estudio)/fluxos`): canvas sobre `@xyflow/react` — a biblioteca entra como MOTOR (viewport, arrasto, ligação) e nada mais; nó, aresta, régua, paleta e inspetor são deste repositório, porque a tela é o produto. `EditorDeFluxo` desenha, `Inspetor` edita, `FaixaDeValidacao` mostra o que impede publicar, e o botão de publicar consulta o MESMO `podePublicar` da faixa — não existe segunda opinião sobre o que é publicável. Salvar é explícito: o canvas muda a cada pixel de arraste, e gravar a cada mudança transformaria alinhar um nó em dezenas de transações.
  ⚠️ **Componente de cliente não importa o barril `@mensvra/core`**: ele reexporta `crypto`, e `node:crypto` no bundle do navegador quebra o build. O núcleo publica os subcaminhos `@mensvra/core/fluxo` e `@mensvra/core/registry`, que são puros. Isso já quebrou o build duas vezes.
- [x] **Plano e consumo** (`modules/plano/`, rota `(ajustes)/configuracoes/plano`, escopo `config:empresa`): medidores de uso contra o limite do plano, excedente do mês, e a vitrine com **a decisão calculada ANTES do clique** — cada cartão já sabe se leva a "Mudar agora", "Agendar para 10 de setembro" ou a uma recusa com a lista do que reduzir. Tela que só descobre isso depois do clique promete o que não cumpre. Toda formatação de data e dinheiro acontece no SERVIDOR: `toLocaleDateString` no cliente usa o fuso do navegador, e uma virada de ciclo que aparece dia 10 no servidor e dia 9 no cliente é divergência de hidratação em cima de um número que o cliente confere na fatura.
- [x] **Grupo de rotas `(ajustes)`**: `/configuracoes/*` e `/integracoes` passaram a dividir uma `ColunaContextual`, como o estúdio e o catálogo já faziam. Antes disso `/configuracoes` era a tela de equipe e mais nada aparecia na navegação — `/configuracoes/canais` e `/configuracoes/atendimento` só se alcançavam por link de outra tela. **O guard de escopo NÃO subiu para o layout**: os destinos respondem a escopos diferentes de propósito (`config:usuarios`, `config:canais`, `config:empresa`, `atendimento:configurar`), e um guard único teria de escolher o mais frouxo — que aqui dá acesso a dinheiro.
- [x] **Visão do supervisor**: `PainelDoTime` ocupa a coluna do meio de `/inbox` quando nenhuma conversa está aberta — o espaço que só dizia "selecione uma conversa" —, e só para quem tem `atendimento:supervisionar`; as duas agregações nem chegam a rodar para os demais. `TransferirConversa` é o botão na barra, com lista FECHADA de destinos vinda do servidor (membro ativo da fila daquela conversa) e a carga de cada um ao lado, porque a pergunta real não é "quem existe" e sim "quem aguenta mais uma". **Nada de rota nova, nada de item de menu, nada no pulso** — a atualização quase em tempo real sai de graça do `PulsoDaInbox`: transferir toca `Conversa.atualizadoEm`, a assinatura muda, o `router.refresh()` repinta os blocos.
  ⚠️ **DOIS BURACOS DE AUTORIZAÇÃO FECHADOS AQUI.** `devolverConversaAction` exigia só `atendimento:responder` e não conferia propriedade — a tela escondia o botão, o endpoint aceitava o POST de qualquer colega. E `responderConversaAction` gravava `atendenteUsuarioId` incondicionalmente em conversa `fila_humano`, roubando a que a distribuição por carteira tinha reservado. **A decisão agora vem de `@mensvra/core/atendimento/permissoes`** e é a MESMA consultada pela tela e pelo endpoint: a única defesa contra "os dois discordarem" é não haver duas respostas para consultar.

## Armadilha — Workers proíbe I/O entre requests

O pool `pg` global não pode reusar socket criado em outra request ("Worker's
code had hung..."). O fix vive em `packages/db/src/unsafe.ts`: `maxUses: 1`
no PrismaPg quando `navigator.userAgent === "Cloudflare-Workers"` (receita
OpenNext howtos/db). Em Node o pool reusa normalmente. Não "otimizar" isso.
