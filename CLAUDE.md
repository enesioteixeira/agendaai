# Mensvra Channel — CLAUDE.md (raiz)

SaaS **multi-tenant** de **atendimento e venda por conversa** (omnichannel: WhatsApp, Instagram, Messenger, webchat, Telegram, e-mail), operado por dois motores combináveis — **árvore de decisão** determinística e **IA conversacional** com agentes criados e treinados pelo próprio tenant —, com handoff humano, catálogo com fechamento de pedido na conversa e integrações nativas com ERPs (principalmente o **Mensvra ERP**) e CRMs.

> **Leia `docs/00-spec-mensvra-channel.md` antes de planejar qualquer trabalho novo** — é a especificação do produto e a fonte de verdade. O pivô que a originou está registrado em `docs/12-mensvra-channel.md` (2026-08-16, histórico).
> O produto se chama **Mensvra Channel** — grafia decidida (nome de trabalho "Instant Chanel" descartado por colisão de marca; "Instant Channel" em 2026-08-16; "Mensvra Channel" desde o rebrand do `instant-empresa/adr/0011`). Não é fork: este monorepo **é** o produto, o rebrand é progressivo.
> **O módulo `agenda` está CONGELADO**: continua funcionando e é mantido quanto a segurança/tenancy/LGPD, mas não recebe funcionalidade nova, não entra no caminho crítico e **não expõe tools de IA** no escopo inicial.
> **O roadmap é a régua E0–E8 da empresa** (`instant-empresa/adr/0007`), detalhada em `docs/00-spec-mensvra-channel.md` §25. Blocos (doc 04) e Fases A–I (doc 12) foram substituídos e só aparecem na tabela de tradução do §25.

**Status (2026-08-23) — não acredite em nenhuma afirmação de progresso que não tenha evidência.**

Esta seção já mentiu duas vezes (afirmou "transferência" que não existia; afirmou que o import de `prismaSemTenant` era barrado por lint quando não havia ESLint no repositório). Por isso ela deixou de listar o que está pronto: **quem responde essa pergunta agora é o §26 do spec, requisito a requisito, com caminho de arquivo como evidência** — e uma catraca (`node scripts/verificar-spec.mjs`) reprova se o spec e o catálogo da empresa divergirem.

O que se pode afirmar sem consultar nada:

- **Em produção** (`atende-ai-web.atende-ai.workers.dev`) roda o código da `main`, que é o produto anterior ao pivô. A branch `mensvra` não está publicada: o banco hospedado não recebeu as migrations e o build do Workers Builds não roda `migrate deploy`. A ordem é migration → conferir → código.
- **O worker nunca subiu numa VM.** Enquanto isso for verdade, o produto só responde com a máquina de quem desenvolve ligada — e não se agenda demonstração sem conferir isso.
- **A auditoria de 2026-08-22** conferiu os 142 requisitos do Channel contra o código: **1 entregue, 36 em andamento, 105 não iniciados**. Registro completo em `docs/auditoria/2026-08-22-requisitos-channel.md`.
- **O Channel autentica sozinho, e o ecossistema não.** O `mensvra-identidade` é artefato próprio, emite EdDSA com JWKS e o Mensvra CRM já o consome sem tabela de usuário. Aqui há `Usuario`, `Papel`, `Escopo` e `Vinculo` próprios e JWT HS256 de sete dias — a duplicação que o `adr/0008` proíbe. É dívida com gatilho (spec §27.1 #14), não estado aceito: **não construa identidade nova aqui sem ler o §3.2 e o §4.2 antes**.
- **Regressão aberta:** publicar uma versão de agente perdeu o gatilho na interface nova (`publicarVersaoAction` sem chamador), então nenhum tenant põe agente no ar e o `ia-turno` é inalcançável. É o primeiro item de E1 (spec §25.8).

Estágio corrente pela régua da empresa: **E1 — cobrável e vendável** (`instant-empresa/09-plano/estagios.md`). Antes de editar um módulo, leia o `AGENTS.md` dele.

## Mapa de documentação (ler antes de qualquer tarefa)

**A fonte de verdade do produto é `docs/00-spec-mensvra-channel.md`.** Ele reconcilia os documentos abaixo, o plano de negócio da empresa (`instant-empresa/`), o código e a auditoria. Divergência entre o spec e um doc antigo é erro do doc antigo; divergência entre o spec e o código está registrada no §27 do spec.

| Doc | Conteúdo | Status |
|---|---|---|
| **`docs/00-spec-mensvra-channel.md`** | **Especificação do produto: visão e ICP, fronteira e regras, arquitetura, modelo de dados, canais, motores, inbox, campanhas, venda na conversa, integrações, API, plataforma, LGPD, NFRs, roadmap E0–E8 e rastreabilidade dos requisitos** | **fonte de verdade** |
| `docs/auditoria/2026-08-22-requisitos-channel.md` | Evidência da auditoria, requisito a requisito | registro |
| `docs/contratos/erp-channel-v1.md` | Contrato de API com o Mensvra ERP (espelhado no repo do ERP) | vigente |
| `docs/11-adaptacoes-implementacao.md` | Onde a implementação divergiu do desenho, por quê e gatilho de reversão — divergência nova entra aqui no mesmo PR | vigente |
| `docs/05-omnichannel.md` | Conectores, capacidades e degradação, máquina de estados, árvore, propose-confirm | vigente em parte (§7 emendado — campanhas) |
| `docs/02-modelo-de-dados.md` | ER por domínio; referência de nível de detalhe | histórico (modelo vigente: spec §5) |
| `docs/01-arquitetura.md` · `docs/03-stack.md` · `docs/07-infra-free-tier.md` · `docs/08-reuso-ev-tracker.md` · `docs/09-estrutura-monorepo.md` · `docs/10-setup-contas.md` | Topologia, stack, free tier, reúso, árvore do monorepo, contas externas | histórico/operacional |
| `docs/04-roadmap.md` | Blocos 0–19 | substituído (spec §25) |
| `docs/06-precificacao.md` | Planos Basic/Pro/Premium | **descartado** (preços fora do piso; spec §17) |
| `docs/12-mensvra-channel.md` | Plano de ação do pivô omnichannel, com as Fases A–I | histórico (absorvido pelo spec) |
| `docs/superpowers/specs/2026-08-21-front-end-channel-design.md` | Desenho de front end entregue na branch | registro de entrega |

## Arquitetura em uma linha

`apps/web` (Next.js via OpenNext em **Cloudflare Workers**) + **Neon Postgres** (adapter `pg` via pooler, com transação; filas via **pg-boss**) + `apps/worker` (Node sempre-ativo em **Oracle Cloud Always Free**: sockets Baileys multi-tenant, consumidores pg-boss, hub SSE).

## Ambiente local — o produto roda inteiro sem nuvem

Banco, fila e armazenamento de mídia sobem em container. A troca para Neon e R2 na hora de comercializar é de endereço e credencial, não de código.

```bash
docker compose -f infra/docker-compose.yml up -d
export DATABASE_URL="postgresql://mensvra:devlocal@localhost:55432/mensvra_channel"

# Mídia de conversa. As MESMAS variáveis servem ao R2 (que fala S3) — a
# promoção do ambiente é de endereço e credencial, não de código.
#
# Estas valem para o WORKER, que é Node puro e lê o ambiente do shell. O PAINEL
# não as enxerga daqui: ele carrega `.env.local` (em `next dev`) e `.dev.vars`
# (no runtime do Workers), e sem as quatro linhas lá a rota `/api/midia`
# responde 503 enquanto a imagem já está guardada no bucket.
export S3_ENDPOINT="http://localhost:9000"
export S3_ACCESS_KEY_ID="mensvra"
export S3_SECRET_ACCESS_KEY="devlocal123"
export S3_BUCKET="mensvra-midia"

pnpm --filter @mensvra/db exec prisma migrate deploy
pnpm --filter @mensvra/db seed      # catálogo de planos + cenário de distribuidor
pnpm test                          # os e2e de isolamento rodam de verdade, num banco só deles

pnpm --filter @mensvra/web dev       # painel em http://localhost:3000
```

O seed cria o tenant de demonstração pelo mesmo caminho de um cliente real, então ele já vem com usuário, papéis e escopos: entre em `/login` com **ana@aurora.com.br** / **aurora-local-123**. Credencial escrita de propósito — é ambiente local e descartável, e o valor de estar aqui é ninguém precisar perguntar a senha.

Os testes de banco **não** escrevem no banco de desenvolvimento: eles usam o irmão `mensvra_channel_test`, criado e migrado sozinho na primeira rodada. Sem essa separação, cada `pnpm test` deixava dezenas de tenants no banco do painel e o worker passava a abrir um socket Baileys para cada canal de teste.

Duas armadilhas que já custaram tempo:

- **Os `.env` locais apontam para o Postgres local**, inclusive o do worker. As URLs do Neon ficaram guardadas em `.env.neon` ao lado de cada um (também fora do git). Mesmo assim, confira com `prisma migrate status` — ele imprime o host — antes de qualquer comando que escreva.
- **O build do Workers Builds não roda `migrate deploy`.** Migration é aplicada à mão contra o destino. Subir código que depende de coluna nova antes de aplicá-la quebra produção; a ordem é migration → conferir → código.

## Regras invioláveis

Estas regras valem para TODO código deste repositório. Nenhuma "otimização" ou refatoração pode violá-las.

### Tenancy
1. **Toda query passa pelo Prisma Client com extension de tenant** (injeta `where { empresaId }` via AsyncLocalStorage). O client cru (`prismaSemTenant`, em `packages/db/src/unsafe.ts`) só pode ser usado **dentro de `packages/db`** (migração/seed e o resolver `slug → empresaId` da booking) e nos **jobs de plataforma auditados do worker** (`apps/worker/src/consumers/plataforma.ts`) — uso fora disso é bug de segurança (allowlist idêntica: doc 01 §5.2, doc 02 §15.2, doc 09 §3.2).
2. Toda unicidade é **composta com o tenant**: `@@unique([empresaId, ...])`. Nunca `@unique` global em dado de tenant (exceção: `Usuario.email` e models de plataforma).
3. A identidade do tenant vem **sempre da sessão JWT** (`empresaId`/`unidadeId`/`papelId`) — nunca de input do cliente, de parâmetro de URL sem validação, ou de saída de modelo de IA.

### LGPD (herdadas do ev-tracker, adaptadas para multi-tenant)
4. Cada empresa (tenant) é **controladora**; a plataforma é **operadora**. Todos os models LGPD (`AuditLog`, `AccessLog`, `ConsentimentoLGPD`, `SolicitacaoLGPD`, `ConfigLgpd`) carregam `empresaId`; `ConfigLgpd` é por empresa.
5. **Auditoria ANTES de mutação destrutiva** (anonimização, exclusão, export).
6. Models LGPD **nunca referenciam Usuario/Cliente via `@relation`** — cascade delete não pode apagar trilha. IDs são `String?` puros de propósito.
7. **Consentimento é insert-only** — nunca update/upsert; revogação é um novo registro.
8. Export de dados **nunca inclui** hash de senha, tokens OAuth ou segredos cifrados.
9. Nunca remover ou "simplificar" os models LGPD, o cron de retenção ou o soft-delete (`deletedAt: null` em toda leitura de dados de titular).

### IA e atendimento
10. **Toda escrita disparada por IA passa por propose-confirm**: a tool cria `PropostaAcao` PENDENTE (TTL 15 min); a execução é determinística, sem LLM, com auditoria; a confirmação só vale vinda da **mesma conversa/identidade** que originou a proposta.
11. Contexto de tools de IA vem da sessão/conversa autenticada — **nunca do texto do modelo** (anti prompt-injection).
12. **Envio ativo é de dois tipos, com regras diferentes.** (a) **Proativo transacional** — lembrete, cobrança, régua, recibo, confirmação — só pela **API oficial do WhatsApp com template aprovado**, por e-mail, ou por Telegram depois do `/start`; **nunca por canal não oficial**. (b) **Campanha** — só pelo módulo de campanhas (spec §10), nos canais oficiais com template de marketing e, **no Baileys, somente sob todas estas travas ao mesmo tempo**: desligada por padrão, liberada por plano, teto diário por número, intervalo mínimo entre envios, janela horária, só contatos com opt-in registrado, termo de risco aceito pelo tenant, pausa automática por saúde do número e auditoria de cada envio. O conector Baileys **continua sem método proativo genérico** (restrição de interface, verificada por tipo e em execução), e **nunca há SLA sobre canal não oficial**. *(Emenda de 2026-08-23 — `instant-empresa/adr/0013`, em estado proposta; a recomendação técnica registrada era não abrir a exceção.)*

### Banco e código
13. **`prisma migrate` sempre** — `db push --accept-data-loss` é banido neste repo.
14. **Zod em toda borda**: webhooks, server actions, API pública (`/api/v1`), config JSON de nós de fluxo. Os schemas vivem em `packages/core` e são o contrato entre `apps/web` e `apps/worker`.
15. Segredos em repouso cifrados com AES-256-GCM (`packages/core/crypto`); nunca em texto puro no banco, nunca hardcoded.
16. Valores monetários em **centavos (Int)**; datas em UTC no banco, fuso da `Unidade` na apresentação.
17. Nomes de domínio em PT-BR **sem acentos** (`Agendamento`, `Cobranca`, `criarAgendamento`); infraestrutura em EN (`db`, `queue`, `connectors`).

### Fronteira entre produtos (regra da empresa — `instant-empresa/adr/0002`)

> Numeradas a partir de 18 de propósito: as regras 1–17 são citadas por número em dezenas de comentários e documentos, e renumerá-las quebraria todas as referências.

18. **Este produto é vendável SOZINHO.** Ele funciona ao lado do ERP que o cliente já tem — Winthor, Protheus, Sankhya — e nunca pressupõe o Mensvra ERP. Nenhum caminho de código pode assumir que o ERP conectado é o nosso: é essa neutralidade que abre a base instalada do concorrente, que é a estratégia comercial de entrada.
19. **A integração com outro produto Mensvra é contrato de API versionado.** Nunca acesso cruzado a banco, nunca dependência de código entre produtos, nunca correlação de tenants feita pela plataforma. O Mensvra ERP não é exceção — ele é o conector de **maior privilégio** (bidirecional, mesma região, reserva firme de estoque, margem em tempo real), e a vantagem do pacote é latência e uma tela só, não tabela compartilhada.
20. **Toda solução nova nasce respondendo a duas perguntas:** funciona sem as outras? conversa nativamente com as outras? Se qualquer resposta for não, o desenho está errado. Vale para módulo e feature, não só para produto.

### Plataforma e cobrança (acrescentadas em 2026-08-23 — spec §3.5, §17, §4.2)

21. **Portão de funcionalidade fail-closed.** Toda funcionalidade e todo limite condicionados a plano são decididos **no servidor**, pela **mesma função** que a tela e o endpoint consultam (Server Action e rota de API). Sem matriz de plano carregada ou sem assinatura válida, a resposta é "não liberado". A tela esconde o botão; o servidor recusa com a mensagem de upgrade. Esconder na interface e deixar a action aberta é o bug que já aconteceu duas vezes neste repositório — `"use server"` publica cada export como endpoint.
22. **`tenantId` em todo dado de tenant, quando a migração entrar.** O modelo tenant×empresa (spec §4.2) é **pré-requisito de publicar a API pública `/api/v1` e de ligar RLS**, não de E1. Depois dele, a extension injeta o par `(tenantId, empresaId)` em toda leitura e escrita, toda unicidade é composta com o par, e o teste de vazamento vira dois tenants × duas empresas × dois produtos. Até lá, nenhuma superfície pública nova vai ao ar.
23. **A medição de consumo é única e é a fonte da fatura.** Conversas de IA, mensagens ativas, campanhas, usuários, canais e demais eixos de limite são medidos uma vez, no contexto de tenancy e assinatura; a fatura, o alerta de 80%/100% e o portão de funcionalidade leem da mesma medição. Nenhum módulo mantém contador paralelo, e excedente é comunicado antes de virar fatura.

## Convenções para agentes de IA

- Cada package/app tem um `AGENTS.md` com propósito, contratos (apontando para schemas Zod), invariantes, o-que-nunca-fazer e comandos de teste. **Leia o AGENTS.md do módulo antes de editar o módulo.**
- Toda feature nova atualiza o `AGENTS.md` do módulo **no mesmo PR**.
- Server Actions para mutações do painel; route handlers para API pública (versionada em `/api/v1/...`) e webhooks. Lógica de domínio vive em `packages/core`, nunca em componente React.
- Eventos entre módulos via outbox (pg-boss), com consumidor idempotente por chave de negócio. Quem pode importar quem está no grafo de módulos do spec §3.2 — os seis contextos de núcleo (identidade e acesso, tenancy e assinatura, cadastros mestres, agentes de IA, integração e conectores, motor fiscal) têm fronteira rígida e não conhecem o produto que os chama (`instant-empresa/adr/0008` e `adr/0014`).
