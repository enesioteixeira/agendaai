# 11 — Adaptações de implementação (registro de decisões pós-planejamento)

> **Status (2026-08-23): vigente.** A fonte de verdade do produto é `docs/00-spec-mensvra-channel.md` (§27). Este arquivo continua sendo o **registro de divergências de implementação**: divergência nova entra AQUI, no mesmo PR que a introduz. A visão consolidada — divergências mais decisões em aberto — está no spec §27.

**Sumário executivo.** A fonte de verdade do desenho é o spec (`docs/00-spec-mensvra-channel.md`); os docs 01–10 eram essa fonte quando este arquivo nasceu e hoje são referência histórica. Este documento registra onde a **implementação real divergiu** do desenho — sempre por restrição de ambiente descoberta em produção, nunca por preferência — com o porquê, o custo aceito e o gatilho de reversão. Regra da casa: toda divergência nova entra AQUI no mesmo PR que a introduz.

| # | Área | O desenho dizia | O que está implementado | Por quê | Gatilho p/ voltar ao desenho |
|---|---|---|---|---|---|
| 1 | Deploy do painel | CI GitHub Actions: teste → deploy Wrangler (doc 04 §2.1, doc 09 §6) | **Cloudflare Workers Builds** (Git integration) builda e deploya a cada push na `main`; workflow do Actions **desativado** (`gh workflow disable ci`) | Conta GitHub billing-locked; dono optou por não pagar Actions agora. Portão de qualidade: typecheck+testes podem entrar no build command do Workers Builds; E2E de tenant rodam manualmente contra o Neon antes de mudança de schema/tenancy | Regularizar billing → `gh workflow enable ci` (o `ci.yml` está pronto) |
| 2 | Prisma no Worker | Adapter `pg` com engine padrão (doc 03) | Adapter `pg` mantido, mas **`engineType = "client"`** (query compiler WASM, sem engine Rust) + patch pós-generate reordenando condições `workerd` (`packages/db/scripts/patch-prisma-workerd.mjs`) + `outputFileTracingIncludes` no next.config | Engine nativo tenta `fs.readdir` no workerd e quebra; o esbuild do OpenNext resolvia a condição `node` antes de `workerd` | Nenhum — é o modo recomendado p/ Workers; Node (testes/worker) usa o mesmo client |
| 3 | Pool de conexões | Pool `pg` global reutilizado | **`maxUses: 1`** no `PrismaPg` quando `navigator.userAgent === "Cloudflare-Workers"` (`packages/db/src/unsafe.ts`) | Workers proíbe reusar socket TCP entre requests ("Worker's code had hung") | Nenhum em Workers; em Node o pool reusa normalmente |
| 4 | Hash de senha | argon2id via hash-wasm (doc 08 §3.7) | **PBKDF2-SHA256 via WebCrypto** (100k iterações — teto do runtime CF), hash com formato versionado `$pbkdf2-sha256$i=...` | Workers proíbe `WebAssembly.compile()` dinâmico em produção; argon2id (19 MiB) estouraria o CPU do plano gratuito | Runtime sem teto (worker Node/plano pago) → migrar p/ argon2id com re-hash transparente no login (o formato versionado já prevê) |
| 5 | Booking pública | `{slug}.atende-ai.com.br` por hostname via KV (doc 02 §3, doc 04 §2.3) | **Path** `/agendar/{slug}` no domínio workers.dev | Domínio próprio ainda não registrado | Registrar domínio → custom domain no Worker + resolução por hostname ({slug} do Host header); `resolverEmpresaPorSlug` já serve os dois |
| 6 | GCal pull | Cron pg-boss no worker OCI (doc 02 §3.1) | **Cron Trigger do próprio Worker web** (`worker.ts` scheduled → rota interna `/api/cron/gcal-pull` com `CRON_SECRET`), a cada 10 min; sync free/busy 30 dias → bloqueios `origemGcal` replace-all | `apps/worker`/VM OCI só se torna necessário no Bloco 3 (Baileys/SSE); Cron Trigger cobre o caso a custo zero e sem infra nova | Bloco 3 provisiona o worker → avaliar mover o cron p/ pg-boss junto dos demais jobs (não obrigatório) |
| 7 | Escopo Google | — (doc não especificava escopo) | `calendar.freebusy` (mínimo: só janelas ocupado/livre, nunca conteúdo de evento) | Minimização LGPD | Sync bidirecional (Fase 2, Bloco 13) exigirá `calendar.events` — pedir upgrade de escopo na reconexão |
| 8 | Sync incremental GCal | `syncTokenGcal` incremental (doc 02 §3) | **free/busy stateless** (janela de 30 dias, replace-all idempotente); campo `syncTokenGcal` permanece no schema | free/busy é ~10× menos código, sem estado p/ corromper (410 GONE etc.); volume do MVP (poucas conexões × 1 chamada/10 min) é desprezível | Se o rate limit do Google apertar (muitos profissionais) → migrar p/ `events.list` incremental usando o campo já existente |
| 9 | Origem do design system | Portar o do ev-tracker (Tailwind 4 + 15 primitivos próprios), doc 12 §3.2 | **Cópia adaptada do chassi do Mensvra ERP** (`@mensvra-erp/ui` → `packages/ui`) + os tokens de marca do ERP (`globals.css`), com o vocabulário de ícones de atendimento acrescentado | O ERP já tinha a identidade da família Mensvra pronta e medida (navy / azul elétrico / roxo em oklch, com contrastes AA anotados linha a linha). Portar do ev-tracker significaria inventar uma paleta e deixar os dois produtos da família visualmente desconexos. Decisão do dono do produto | Nenhum previsto. Se o Channel divergir visualmente do ERP a ponto de a paleta atrapalhar, os tokens são um arquivo só (`apps/web/src/app/globals.css`) |
| 10 | Escopo da cópia do chassi | "Copiar `@mensvra-erp/ui` inteiro" | **Chassi + base + componentes + formato + status.** Ficaram de fora: `escopo/` (por segurança), `telas/`, `tabela/`, `consulta/`, `referencia/`, `Trilha` (dependem de `escopo/`), `formulario/` (arrasta `@mensvra-erp/contracts`, domínio fiscal) e `graficos/` (sem métrica para desenhar ainda) | `escopo/` é o **seletor de empresa/filial na interface** do ERP: no Channel o tenant vem sempre da sessão JWT e nunca de escolha na tela (**regra inviolável 3**), e não existe versão "só visual" disso que seja segura. O resto ou depende dele ou é anatomia de grid de ERP, que não é a forma de uma inbox | `formulario/` volta sem os campos fiscais quando o estúdio de agentes precisar; `graficos/` entra na Fase D. `escopo/` **não volta** |
| 11 | Nome do produto | — | **Mensvra Channel** no painel, na marca e nos textos. Prefixo técnico de chave de API: `ichl_` | O nome de trabalho era **"Instant Chanel"**, e "Chanel" colide com marca registrada de moda (SEO ruim, risco de marca): a **decisão de 2026-08-16** adotou a grafia inglesa **"Instant Channel"**, tomada antes da Fase A justamente porque é ela que renomeia o painel. O **rebrand de 2026-08-17** (ADR 0011, marca-mãe Mensvra) tornou o nome **"Mensvra Channel"**, grafia vigente | Nenhum. Os nomes técnicos de package (`@mensvra/*`) seguem inalterados por ora — ver nota abaixo |

| 14 | Como o painel alcança o bucket de mídia | Binding nativo de R2 no Worker (doc 12 §4, e o `wrangler.jsonc` guardava o binding comentado à espera de permissão no token) | **Driver S3 por `fetch` com SigV4 assinado à mão** (`packages/armazenamento`), com credencial em variável de ambiente. O mesmo driver serve o Node do worker e o workerd do painel | O R2 tem endpoint S3, então o binding nunca foi necessário — e era ele que estava listado como o bloqueio da mídia desde o Bloco 0. Binding só existe no Worker; o `apps/worker` precisaria de outro caminho de qualquer forma, e dois caminhos para o mesmo bucket é a duplicação que o driver evita. Além disso, o que trava a mídia passa a ser credencial (que o dono controla) e não permissão de token de nuvem | Nenhum previsto. Se o custo de saída do R2 pesar, o binding volta APENAS no painel, com o driver S3 continuando no worker |

| 13 | Onde mora a config do ESLint | "Cada workspace estende esta base" (doc 09 §3.2) | **Uma configuração só, na raiz** (`eslint.config.mjs`), com a allowlist expressa por caminho | A regra de fronteira é sobre CAMINHOS que cruzam pacotes: o que ela diz é "ninguém importa `unsafe`, exceto `packages/db` e `apps/worker/src/consumers/plataforma.ts`". Espalhar isso por nove configurações espalharia a allowlist por nove arquivos, e ler a fronteira inteira de uma vez deixaria de ser possível. Antes desta entrada não havia ESLint algum no repositório — a afirmação "lint-gated" do `CLAUDE.md` era falsa, e a única defesa automatizada da tenancy era o teste de isolamento | Nenhum previsto. Se algum workspace precisar de regra própria, ela entra como bloco `files:` na mesma configuração |

| 12 | Tempo real da inbox | SSE do hub no worker (doc 01, doc 12 §2.3) | **Polling condicional por assinatura** (`apps/web/src/modules/inbox/pulso.ts`): o tick pergunta `max(atualizadoEm) + count` das conversas do tenant e só chama `router.refresh()` quando a assinatura muda; pausa com a aba escondida e não empilha requisições | O hub SSE vive no `apps/worker`, que ainda roda local e **não tem host público** (mesma raiz da divergência 6). Servir o stream pelo próprio Next não resolve: o Worker teria de consultar o banco dentro da conexão aberta, contra o teto de 10 ms de CPU do plano gratuito | Worker na nuvem com host público → hub SSE, mantendo este polling como fallback (proxy corporativo derruba SSE, e a inbox não pode parar) |

> **Nota de numeração (2026-08-23):** as divergências **12, 13 e 14** aparecem fora de ordem crescente na tabela porque foram inseridas depois, cada uma em seu PR, e os números não foram trocados — eles são citados por número em outros documentos. Pela mesma razão, as duas seções em prosa que traziam os números 13 e 14 passaram a ser a **16** e a **17**: aqueles números já eram de linhas da tabela.

## Nota — bug do inbound corrigido na Fase B (vale como aviso permanente)

O `remoteJid` de uma mensagem de **status/story** vem como `status@broadcast`, mas o `remoteJidAlt` da mesma chave traz **um telefone válido**:

```json
{ "remoteJid": "status@broadcast", "remoteJidAlt": "5511911128569@s.whatsapp.net",
  "participant": "276927176822971@lid", "addressingMode": "lid" }
```

A versão anterior de `identidadeDeMensagem` procurava o telefone **antes** de checar o endereço da conversa: encontrava um em `remoteJidAlt` e admitia a mensagem. O filtro de `status@broadcast` existia, mas vinha depois e nunca era alcançado — **cada story postado por qualquer contato da agenda viraria uma conversa nova na inbox**, com nome e telefone de gente real.

A regra que ficou: **o endereço da conversa decide a admissão antes de qualquer busca por remetente** (`conversaDireta` recusa `status@broadcast`, `@g.us`, `@newsletter` e `@broadcast`). Presa por `packages/canais/src/baileys/conector.test.ts`, com payloads reais do `diag-inbound.log`.

## Divergência 18 — duas catracas deste repositório leem o acervo da empresa

**O desenho dizia:** o repositório do produto se verifica sozinho.

**O que está implementado:** `scripts/verificar-spec.mjs` tem **duas** verificações cuja fonte de verdade vive fora daqui, em `instant-empresa/`:

| Verificação | O que lê do acervo | Como resolve o caminho |
|---|---|---|
| Rastreabilidade de requisitos | `10-requisitos/catalogo.tsv` — status e estágio de cada código, e a evidência de cada `entregue` | `--catalogo`, ou `CATALOGO_REQUISITOS`, ou o padrão `../instant-empresa/10-requisitos/catalogo.tsv` |
| Transcrição de preço (§17.1 do spec) | `04-precificacao/README.md` — todo valor em reais que o spec transcreve precisa existir lá | derivado da pasta do catálogo (`../04-precificacao/README.md`) |

**Por quê:** as duas existem para impedir que este repositório afirme algo que a empresa não decidiu — é o defeito que a entrega de 2026-08-22 passou o dia corrigindo. Verificar contra a fonte é o ponto; copiar a fonte para cá recriaria a divergência que a catraca previne.

**O que isso custa, e é o que fica registrado:** as duas quebram juntas se o acervo mudar de nome, de lugar, ou se alguém clonar este repositório sem ele ao lado. Hoje isso não é problema — os dois vivem lado a lado e o rename de 2026-08-23 já as atravessou. Morde meses depois, quando alguém mexer na estrutura de pastas e não souber que existe um segundo repositório do outro lado da verificação.

**Gatilho para voltar ao desenho:** o dia em que este repositório for clonado sozinho (esteira em máquina limpa, contribuidor externo, CI sem o acervo). Aí a catraca precisa **degradar com aviso** em vez de reprovar — sem o acervo ao lado ela não pode afirmar nada, e reprovar por ausência de arquivo transformaria a proteção em obstáculo. O caminho já é configurável por variável de ambiente, que é metade do trabalho.

## Nota — os packages se chamavam `@atende/*`, e deixaram de se chamar em 2026-08-23

**Resolvido.** Durante quase todo o desenvolvimento os packages foram `@atende/core`, `@atende/db`, `@atende/ui`, enquanto o produto já era Mensvra Channel. Era dívida consciente, não esquecimento: renomear o escopo toca todo import do monorepo, os `paths` do tsconfig, o `transpilePackages` e o nome do repositório — churn grande, risco real de quebrar o deploy, e ganho zero para quem usa o produto, porque o nome do package não aparece em lugar nenhum da tela.

O gatilho registrado era "quando o repositório e o domínio forem renomeados, tudo na mesma leva". Ele **disparou pela metade**, a pedido do dono: o diretório passou a ser `mensvra-channel` e os 11 packages passaram a ser `@mensvra/*` (547 ocorrências em 194 arquivos, mais `tsconfig.base.json`, `eslint.config.mjs`, `apps/worker/build.mjs` e o `Dockerfile`).

**O que continua pendente, e por quê:**

| Pendência | Nome atual | Por que não foi junto |
|---|---|---|
| Repositório no GitHub | `enesioteixeira/agendaai` | Renomear reaponta o Workers Builds; é tarefa coordenada do E0, junto com a migração para a organização da empresa (`instant-empresa/adr/0011`). |
| Worker do Cloudflare | `atende-ai-web` em `atende-ai.workers.dev` | Trocar o `name` do `wrangler.jsonc` **cria um Worker novo** no próximo deploy, muda a URL de produção e derruba o webhook da Meta. Nunca se renomeia junto com o código. |
| Domínio | `*.atende-ai.com.br` | Espera o resultado da busca de anterioridade no INPI (`instant-empresa/07-juridico`). |

**Armadilha que a execução revelou, e que vale para qualquer repositório do ecossistema:** renomear a pasta quebra o `node_modules` do pnpm, porque os symlinks são absolutos e apontam para o caminho morto. O conserto é `pnpm install` (com `CI=true` em terminal sem TTY), e depois `pnpm generate`, porque o cliente do Prisma vai embora com o `node_modules` recriado — e é o `generate` que reaplica o patch do workerd.

## Notas de resolução de módulos (Bloco 3)

- **Um único regime de resolução no monorepo: `bundler`** (tsconfig.base). O `apps/web` consome `@mensvra/core`/`@mensvra/db` como **TS cru** via `transpilePackages`, e o webpack do Next **não** faz o rewrite `.js`→`.ts`. Se um package usar imports com extensão `.js` (exigência do `nodenext`), o build do web quebra com `Module not found: ./x.js`. Portanto: **nenhum package usa `.js` nos imports relativos** e o `apps/worker` **não** usa `nodenext` — herda `bundler` e roda via `tsx` (esbuild resolve extensionless). Um `.js` reintroduzido num package derruba o deploy inteiro (o Workers Builds falha silenciosamente e as rotas novas ficam 404).
- **Caveat do build de produção do worker**: `pnpm --filter @mensvra/worker build` (`tsc` emit) com resolução `bundler` **não** injeta `.js` no output — `node dist/index.js` sob ESM do Node falharia. Hoje o worker roda **local via `tsx`** (não usa o output), então não afeta nada. Quando for para a nuvem (Oracle/Docker), trocar o build por `tsup`/`esbuild` (bundle único) em vez de `tsc` emit.

## Notas de operação (Bloco 2)

- **Janela de eco do GCal**: até 10 minutos (cron `*/10 * * * *`). Documentada na UI da aba Profissionais.
- **Secrets do Worker** (produção): `DATABASE_URL`, `SESSION_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Var pública: `APP_BASE_URL`.
- **Redirect URI Google**: `{APP_BASE_URL}/api/gcal/callback` — atualizar no Google Cloud Console quando o domínio próprio entrar.
- **Cron local**: `wrangler dev --test-scheduled` + `GET /cdn-cgi/handler/scheduled?cron=*/10+*+*+*+*`.

## Divergência 16 — a agenda sai da superfície por variável de ambiente, não por coluna

**O desenho dizia:** sinalizador **por empresa**, desligado por padrão (plano de estágios, E0).

**O que está implementado:** `AGENDA_HABILITADA` nas vars do Worker (`src/lib/flags.ts`), desligada por padrão. Fecha o grupo do menu, as cinco rotas de `(painel)/agenda/*` — portão no layout, para que página nova nasça fechada — e a booking pública `/agendar/{slug}`, que é a face externa e sobrevive a qualquer mudança de menu.

**Por quê:** o sinalizador por empresa existe para diferenciar tenants, e hoje o conjunto de tenants que precisaria da agenda ligada está vazio: não há cliente pagante em nenhum produto, e o perfil decidido é distribuidor com entrega. Criar a coluna agora custaria migration aplicada à mão contra o Neon (o build do Workers Builds não roda `migrate deploy`) com deploy coordenado, para separar um conjunto vazio.

**Gatilho para voltar ao desenho:** o primeiro tenant que precise da agenda ligada. Aí vira `Empresa.agendaHabilitada` e a função passa a ler a sessão — troca barata porque o resto do código só conhece a função.

## Divergência 17 — o cadastro fecha até existir cobrança

**O desenho dizia:** onboarding self-service, com trial de 14 dias sem cartão (doc 06).

**O que está implementado:** `CADASTRO_ABERTO`, desligada por padrão. A action `cadastrarAction` recusa antes de qualquer validação — o portão é no servidor, porque esconder o formulário e deixar a action aberta é convite a quem sabe montar um POST. A página `/cadastro` explica em vez de dar 404 (o link circula em proposta e e-mail), e login e home trocam "Criar conta" por "Pedir acesso". Conta nova nasce por `/convite/{token}`, que já existia.

**Por quê:** não existe cobrança em produto nenhum — sem `PlanoLicenca`, sem assinatura, sem limite por plano, sem porta de pagamento. Cadastro aberto nesse estado é uma máquina ligada atraindo de graça justamente o público que o perfil de cliente manda recusar: o próprio formulário pede a vertical, e as opções são salão, barbearia, clínica e advocacia.

**Gatilho para voltar ao desenho:** a cobrança existir (E1 do plano de estágios). Autoatendimento com porta de pagamento é aquisição; sem ela é custo.

## Divergência 15 — a matriz de papéis é anterior ao pivô, e o "Vendedor" não atende

**Descoberto em 2026-08-22**, ao semear o time de demonstração.

**O desenho diz** (doc 12 §9): o **vendedor em campo** é uma das quatro personas do produto, e ele **atende pelo celular** — responde conversa, consulta cliente, fecha pedido.

**O que está implementado:** `ESCOPOS_POR_PAPEL.profissional` em `packages/core/src/identidade/papeis-padrao.ts` dá exatamente três escopos: `agenda:ler`, `agenda:criar`, `clientes:ler`. Não tem `atendimento:responder` nem `atendimento:assumir` nem `clientes:editar`. E é esse papel que aparece como **"Vendedor"** no distribuidor (`NOMES.profissional.distribuidor_alimentos`).

Ou seja: **a persona "vendedor em campo" não consegue atender**. O papel com o nome dela é o mais restrito dos quatro.

**Por quê:** a matriz é transcrição fiel do doc 02 §13, escrito quando a vertical era salão e clínica. Ali "profissional" é o cabeleireiro ou o dentista — quem executa o serviço e legitimamente não faz atendimento por conversa. O pivô trocou a vertical e herdou a matriz: só o **nome exibido** foi adaptado por vertical, os **escopos** não.

**Por que não foi corrigido junto com a descoberta:** mexer em `ESCOPOS_POR_PAPEL` muda o que todo tenant NOVO recebe no onboarding, e ampliar escopo de um papel é decisão de produto e de segurança — não de quem estava semeando dados. Os tenants já criados não seriam afetados (os papéis são copiados no cadastro e editáveis depois), o que torna a correção barata, mas não a torna automática.

O seed contorna nomeando os atendentes de demonstração como **"Televendas"** (`recepcionista`, que tem `atendimento:responder` e `atendimento:assumir`) — e o contorno está comentado lá, para ninguém concluir que é o desenho.

**Gatilho:** a primeira tela pensada para o vendedor em campo. Ela vai precisar de `atendimento:responder`, e aí a escolha é explícita: ou `profissional` ganha os escopos de atendimento, ou o distribuidor ganha um quinto papel canônico.

## Decisões do ecossistema que mudam este produto (2026-08-17)

Estas não são divergências de implementação: são decisões tomadas no nível da empresa, registradas em `instant-empresa/adr/`, que alteram o **desenho** deste produto. Ficam aqui porque quem lê os docs 01–12 precisa saber o que deixou de valer.

| Decisão | O que muda no Mensvra Channel | Onde está registrada |
|---|---|---|
| **Perfil de cliente do ecossistema** | O produto deixa de ser horizontal. O comprador passa a ser o **diretor comercial de distribuidora com entrega (R$ 50–150 M)**, e clínica, escola, advocacia e farmácia entram no descarte imediato — justamente o público para o qual o doc 06 precificou e o doc 02 §12 criou papéis padrão. Consequências: preço refeito, discurso refeito, e os requisitos de operação de atendimento (filas, prazo de primeira resposta com escalonamento, distribuição por carteira do vendedor, etiquetas obrigatórias) sobem para o MVP porque o comprador novo os exige | `adr/0001-beachhead-e-icp.md` |
| **Preço** | Basic R$ 149 / Pro R$ 349 / Premium R$ 749 ficam **inteiramente abaixo do piso** da faixa de entrada do ecossistema (R$ 400/mês) e são descartados junto com o público antigo. A tabela nova está em `instant-empresa/04-precificacao/`. Como não existe cliente pagante — não há modelo de plano, assinatura, período de teste nem porta de pagamento no código —, não há grandfathering a proteger | `instant-empresa/04-precificacao/` |
| **Canal oficial é o canal de produto** | O Baileys deixa de ser o canal do plano de entrada e o "funil comercial" descrito no doc 12 §11 não vale mais. Uso restrito: piloto, sem SLA em contrato, com o risco descrito por escrito. Consequência de sequência: o **app review da Meta é protocolado no Estágio E0**, antes de qualquer funcionalidade nova, porque é espera e não trabalho | `adr/0003-canal-oficial-como-padrao.md` |
| **Ordem dos conectores** | `totvs` se desdobra em `totvs_winthor` e `totvs_protheus` (`packages/integracoes/src/tipos.ts`), com meios de integração diferentes. **Winthor sobe para prioridade máxima** — leitura de estoque, preço e crédito no E2; escrita de pedido no E3 — e a Sankhya desce, porque é concorrente direto e a integração com ela é argumento de coexistência, não conquista de base | `adr/0006-conector-totvs-desdobrado.md` |
| **Fronteira entre produtos** | A regra do doc 12 §1.3 (bancos independentes, integração por contrato de API) **continua valendo e foi ratificada**. O que muda é o que falta construir para a promessa comercial ser verdadeira: identidade única entre os produtos, cadastro mestre com mapa de correspondência (o `MapeamentoEntidade` já implementado é a semente) e núcleo de venda exposto como serviço | `adr/0002-fronteira-entre-produtos.md` |
| **O núcleo compartilhado sai dos produtos** | Seis contextos que hoje vivem aqui passam a viver numa **plataforma própria**, consumidos por API interna e por evento: identidade e acesso, tenancy e assinatura, cadastros mestres, motor fiscal, agentes de IA, e integração e conectores — mais barramento de eventos e observabilidade. A regra do doc 12 §1.3 continua intacta (nunca acesso cruzado a banco, nunca dependência de código): a plataforma é dependência de **runtime por API**, não de código, e não é pré-requisito de valor — o cliente contrata um produto isolado e ela está atrás, invisível. O motivo é o custo de duplicação que já está sendo pago: duas autenticações, dois modelos de permissão, dois desenhos de conector, e uma medição de consumo que precisa ser única porque é a fonte da fatura | `adr/0008-nucleo-compartilhado.md` |
| **Régua de fases** | As Fases A–I deste documento e do doc 12 continuam legíveis, mas a régua da empresa passa a ser **Estágios E0–E8**. Os rótulos "Fase 0", "Fase 1.5", "Fase 2" e "ciclo 2" usados em commits recentes — que nunca existiram em documento nenhum — são descontinuados. Tradução: Fase A concluída · Fase B em E1 · Fase C majoritariamente feita, resto em E1 · Fase D com agentes feitos e conhecimento em E2 · Fase E em E2 · Fase F em E3 · Fase G com fundação feita e conectores em E2–E3 · Fase H em E3–E4 · Fase I em E2 (webchat) e E8 | `adr/0007-regua-unica-de-estagios.md` |
| **Medição de consumo de IA volta ao escopo** | A divergência registrada em comentário de schema — a chave de IA mora em `IntegracaoExterna` e por isso `ConfigIAEmpresa`/`UsoIA` ficaram de fora — deixa de ser aceitável: sem medição por tenant, com teto por plano e degradação, não existe plano cobrável nem o requisito não funcional de custo. Entra no **Estágio E1**, junto dos modelos de plano e assinatura | `instant-empresa/09-plano/estagios.md`, E1 |

**O que não muda:** as três regras invioláveis de tenancy, o congelamento do módulo de agenda (que agora também sai da superfície do produto por sinalizador, porque o menu de agendamento confunde um distribuidor), as guardas do motor de IA, e o contrato v1 com o Mensvra ERP.
