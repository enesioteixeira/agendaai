# AGENTS.md — packages/db

> **Spec:** `docs/00-spec-mensvra-channel.md` §5 e §4.2 — a fonte de verdade do produto; este arquivo descreve o módulo e suas invariantes.

## Propósito

A **única porta para o banco** (Neon Postgres). Exporta o Prisma Client com a extension de tenancy (injeta `empresaId` em toda query/escrita via AsyncLocalStorage), o `runWithTenant` e o resolver `slug → empresaId` da booking. Schema e migrations vivem aqui.

## Contratos

- `prisma` (client com tenancy), `runWithTenant(ctx, fn)`, `contextoTenantAtual()` — `src/index.ts`.
- `prismaSemTenant` — **só** via `@mensvra/db/unsafe`, sob allowlist de lint (doc 09 §3.2).
- O desenho canônico do schema é `docs/02-modelo-de-dados.md` — o `schema.prisma` o materializa por bloco do roadmap.

## Invariantes

1. Toda query de dado de tenant roda **dentro de `runWithTenant`** — fora dele a extension lança erro (fail-closed).
2. Toda unicidade de dado de tenant é composta: `@@unique([empresaId, ...])` (exceções documentadas: `Usuario.email`, `Empresa.slug`, `Escopo.chave`).
3. `empresaId` divergente do contexto (em where ou data) é **erro**, nunca silenciosamente sobrescrito.
4. Models globais (sem `empresaId`) entram na allowlist `MODELS_GLOBAIS` de `src/client.ts` **no mesmo PR** que os cria no schema.
5. Constraints que o Prisma não expressa (exclusion da agenda, unique parcial de convite) vivem em **migration SQL manual** (`prisma migrate dev --create-only` + edição do `.sql`).

## O que NUNCA fazer

- **Nunca** `db push` — `prisma migrate` sempre (regra inviolável 13).
- **Nunca** exportar `prismaSemTenant` pelo `index.ts`.
- **Nunca** escrever `where: { empresaId }` à mão em código de app — a extension injeta.
- **Nunca** importar `./unsafe` fora da allowlist: interno a `packages/db` e `apps/worker/src/consumers/plataforma.ts`.

## Dependências

Importa: `@prisma/client`, `@prisma/adapter-pg`, `pg`. Importado por: `apps/web`, `apps/worker`. **Não** importa nenhum outro package do repo.

## Comandos

```bash
pnpm --filter @mensvra/db generate    # prisma generate
pnpm --filter @mensvra/db migrate     # prisma migrate dev
pnpm --filter @mensvra/db test        # vitest (isolamento exige DATABASE_URL_TEST)
pnpm --filter @mensvra/db typecheck
```

## Armadilha crítica — AsyncLocalStorage + PrismaPromise lazy

`runWithTenant` faz `await fn()` DENTRO do `storage.run` de propósito: a PrismaPromise é lazy (a query e a extension só disparam no `.then()`). Se o `.then()` acontecer fora do `run`, o `empresaId` se perde e a query vaza entre tenants. **Nunca** simplifique `runWithTenant` para `return storage.run(ctx, fn)` cru — o teste de isolamento pega, mas o custo é um vazamento de tenant. Fluxos pré-tenant (onboarding, login) usam `prismaSemTenant` e carimbam `empresaId` à mão.

## ⚠️ A suíte deste pacote passa por vacuidade se você deixar

Os 13 arquivos de teste abrem com `describe.skipIf(!DATABASE_URL_TEST)`. Sem a variável, `pnpm test` reporta **verde tendo pulado 100% da camada de banco** — incluindo `isolamento.test.ts`, que é a prova da regra inviolável 1. Teste ausente é visível; teste pulado parece cobertura.

**Isto ACONTECEU, e o conserto está em `vitest.banco-de-teste.ts`.** O vitest, diferente do CLI do Prisma, não lê `.env`. Quem rodava `pnpm test` sem `export DATABASE_URL=...` no shell via a suíte fechar verde com os 13 arquivos pulados — e este documento afirmava, logo abaixo, que os comandos "funcionam sem prefixo", o que valia para `prisma migrate` e não valia para o teste. `lerDatabaseUrl()` fecha o elo: ambiente primeiro, `.env` deste package depois. O `exigencia.test.ts` continua cobrindo a máquina que não tem banco nenhum.

**Antes de mexer em `client.ts`, `tenancy.ts` ou no schema:**

```bash
EXIGIR_DB_TEST=1 pnpm --filter @mensvra/db test
```

`src/exigencia.test.ts` transforma a ausência da variável em falha vermelha, e recusa `DATABASE_URL_TEST` apontando para o banco de desenvolvimento — os testes criam e apagam tenants, e este projeto já teve um incidente de banco resetado por comando rodado no lugar errado.

Use um **branch descartável do Neon**, nunca o banco principal — ou um **Postgres local em container**, que é mais barato e não depende de rede:

```bash
docker run -d --name mensvra-pg-local -e POSTGRES_PASSWORD=devlocal   -e POSTGRES_USER=mensvra -e POSTGRES_DB=mensvra_channel -p 55432:5432 postgres:17-alpine
DATABASE_URL="postgresql://mensvra:devlocal@localhost:55432/mensvra_channel" npx prisma migrate deploy
DATABASE_URL="postgresql://mensvra:devlocal@localhost:55432/mensvra_channel" pnpm test
```

A porta é 55432 de propósito, para não colidir com um Postgres de sistema em 5432. **O `.env` deste package aponta para o banco local**, então os comandos acima funcionam sem prefixo — a URL do Neon ficou guardada em `.env.neon`, fora do git, para quando alguém decidir apontar para lá de propósito. De qualquer forma, `prisma migrate status` imprime o host: confira antes de rodar qualquer coisa que escreva.

## ⚠️ Migrations pendentes de aplicação no Neon

**Nenhuma migration desta branch foi aplicada no banco hospedado.** A lista, em ordem — e a ordem importa, porque `plano_publico` e `supervisao` dependem de tabelas criadas antes delas:

| Migration | O que faz | Risco de subir código antes |
|---|---|---|
| `20260817210000_icp_distribuidor` | vertical do ICP + PJ e carteira no `Cliente` | quebra cadastro e leitura de clientes |
| `20260822154333_construtor_de_fluxo` | 4 models do construtor visual | `/fluxos` responde 500 |
| `20260822164207_troca_de_plano` | model `TrocaDePlano` + enum | `/configuracoes/plano` responde 500 |
| `20260822165833_plano_publico` | `PlanoLicenca.publico` | o plano negociado aparece na vitrine de todos os tenants |
| `20260822173924_supervisao` | índice de carga + **escopo `atendimento:supervisionar` no catálogo global + backfill de `PapelEscopo`** | a supervisão some da tela e `transferirConversa` recusa tudo (FK do escopo) |

⚠️ **`supervisao` é a única com migration de DADOS.** Ela insere o escopo no catálogo `Escopo` (global) e faz o backfill em `PapelEscopo` para os tenants que já existem. Sem ela, o escopo existe no código e não no banco. E como escopos viajam **congelados no JWT de 7 dias**, mesmo depois de aplicada ninguém ganha supervisão até sair e entrar de novo — o "refresh forçado por versão de vínculo" prometido no doc 02 ainda não existe.

### Detalhe da primeira

`20260817210000_icp_distribuidor` está **no repositório e aplicada só no banco local**. O build do Workers Builds **não roda `migrate deploy`**, então subir o código que depende dela antes de aplicá-la quebra o cadastro e a leitura de clientes em produção.

**Ordem obrigatória:** aplicar a migration no Neon → conferir → só então subir o código.

O que ela faz, e por que o SQL é manual:
- troca os valores de `VerticalEmpresa` (`salao`, `barbearia`, `clinica_estetica`, `clinica_medica`, `advocacia` → `distribuidor_alimentos`, `distribuidor_geral`, `outro`). O SQL que o Prisma gera converte com `USING vertical::text::novo_tipo`, que **estoura** em qualquer linha com valor removido — e existem tenants de desenvolvimento com esses valores. A migration mapeia explicitamente: o que não for distribuidor vira `outro`;
- acrescenta ao `Cliente` a identidade de pessoa jurídica (`cnpj`, `razaoSocial`, `tipoPessoa` com default `juridica`) e a carteira (`vendedorId` → `Usuario`), porque no atacado o contato é uma empresa com comprador e vendedor responsável — e `vendedorId` é o que permite distribuir conversa por carteira, requisito de MVP do atendimento;
- marca como `fisica` quem já tinha CPF preenchido, para o default não reescrever o passado.

## Estado atual

- [x] Extension de tenancy (`client.ts`), `runWithTenant` (com fix do AsyncLocalStorage), `unsafe.ts`, `resolver-slug.ts`
- [x] Schema + **migration inicial aplicada no Neon**: domínio `identidade` (doc 02 §2)
- [x] Serviços de identidade: `onboarding.ts` (cadastro transacional empresa+admin+papéis+escopos), `autenticacao.ts` (login + montar sessão com escopos), `convites.ts` (token 32 bytes com SHA-256 no banco, aceite transacional idempotente, reenvio revoga anterior)
- [x] Unique parcial de `ConviteUsuario` (migration SQL manual `convite_unique_parcial`)
- [x] Teste de isolamento + E2E de identidade e convites **passando contra o Neon real** (7/7)
- [x] **Bloco 2 (schema)**: domínio `agenda` completo (doc 02 §3), `Cliente` mínimo (§4) e os **5 models LGPD** (§11 — devidos desde o Bloco 0). Migration `agenda_clientes_lgpd` com SQL manual: `btree_gist` + 2 exclusion constraints anti-sobreposição (profissional e recurso, predicado por status) + índice parcial de busca de clientes. E2E `src/agenda/agenda.e2e.test.ts`: isolamento da cadeia, corrida de double-booking (23P01 do banco) e encaixe `[)` — passando contra o Neon real.
- [x] **B4 (booking)**: `src/agenda/booking.ts` — `catalogoBooking`/`slotsBooking`/`criarAgendamentoBooking`, todos partindo de `resolverEmpresaPorSlug` e rodando sob `runWithTenant`. E2E `booking.e2e.test.ts` (isolamento entre slugs, fluxo completo com dedup de cliente provisório, corrida 23P01) contra o Neon real.
- [x] **Bloco 3.1 (schema)**: clientes completo (`IdentidadeCanal` — pivô do inbound com `@@unique([empresaId, tipo, valor])` —, `NotaCliente`, `Tag`, `TagCliente`) e atendimento (`Canal`, `Conversa` com máquina de estados, `Mensagem` com dedup `@@unique([empresaId, canalId, idExterno])` e índice `(conversaId, criadoEm)` sem prefixo de tenant [exceção deliberada doc 02 §14.1], `AuthStateBaileys`). Migration `atendimento_clientes_completo` + índice parcial SQL manual do arquivamento. `Conversa.fluxoVersaoId`/`noAtualId` são Strings puras até o Bloco 4 criar as tabelas de fluxo. E2E `src/atendimento/atendimento.e2e.test.ts` (isolamento da cadeia, dedup de webhook, identidade por tenant).
- [x] **Supervisão (`src/atendimento/supervisao.ts`)**: `cargaDoTime`, `esperaPorFila`, `destinosDeTransferencia`, `transferirConversa`. Arquivo separado de `filas.ts` porque a natureza é outra — tudo em `filas.ts` é alguém agindo sobre a PRÓPRIA fila; aqui é um terceiro mexendo no que já está na mão de alguém, e um bug não atrapalha quem clicou, atrapalha quem nem estava na tela. **Invariantes da transferência**: o relógio do cliente não zera (`prazoPrimeiraRespostaEm` e `criadoEm` intocados — senão a fila mais atrasada vira a mais pontual bastando transferir tudo uma vez), a fila não muda, o destino é validado contra os membros ativos da fila DAQUELA conversa (regra 3), e a auditoria vem ANTES da mutação (regra 5). Migration `supervisao`: índice `(empresaId, atendenteUsuarioId, estado)` + INSERT do escopo no catálogo global + **backfill por critério, não por nome** — ganha supervisão quem já tem `atendimento:configurar`, porque papéis são renomeáveis por tenant e casar por nome erraria em toda empresa que renomeou. E2E `supervisao.e2e.test.ts`.
- [x] **Construtor de fluxo (`src/atendimento/fluxo.ts`)**: `listarFluxos`, `carregarVersao`, `gravarGrafo`, `criarFluxo`, `publicarVersao`. Ele existe para que a tradução **chave↔id** aconteça UMA vez: o banco liga aresta por `id` de nó, o domínio fala por `chave`, e é o único ponto do construtor onde um erro não quebra nada — grava, lê, e desenha um fluxo torto que só aparece quando um cliente real percorre o caminho errado. `gravarGrafo` substitui o desenho inteiro numa transação (merge incremental teria de reconciliar nó removido com aresta pendurada) e **recusa versão publicada**. `publicarVersao` congela e copia em profundidade para o rascunho seguinte, refazendo a tradução contra os nós NOVOS. E2E `fluxo.e2e.test.ts`: ida-e-volta, ordem das arestas (é ela que decide o roteamento), independência entre publicada e rascunho, e isolamento.
- [x] **Plano e consumo (`src/plataforma/planos.ts`)**: `catalogoDePlanos`, `resumoDoPlano`, `solicitarTrocaDePlano`, `cancelarTrocaPendente`, `aplicarTrocasVencidas`. Migration `troca_de_plano` (model `TrocaDePlano` — histórico de trocas, com `solicitadaPorUsuarioId` como String pura pela mesma razão do `DpaAceite`: trilha de dinheiro não some em cascade). **O catálogo é lido com `prismaSemTenant`** e `PlanoLicenca` continua FORA de `MODELS_GLOBAIS` de propósito: pô-la na allowlist abriria a escrita, e mudar preço de todos os tenants não é assunto de tenant. `aplicarTrocasVencidas` é job de plataforma (varre todos os tenants), idempotente por construção — a condição de status vai dentro do `updateMany`, então duas passadas do cron não aplicam a mesma troca duas vezes. E2E `planos.e2e.test.ts`, com o caso que mais importa: **descer NÃO muda a assinatura hoje**.
- [x] **Fase C (schema)**: `PropostaAcao` (+ **unique parcial `PENDENTE`**), `ResumoConversa`, `FeedbackIA` e os enums `TipoProposta`/`StatusProposta`/`TipoResumo`/`OrigemFeedback`. Migration `20260816210000_motor_ia_propose_confirm` — **escrita à mão** (não havia banco de sombra para `migrate diff`) e **AINDA NÃO APLICADA**: ver o aviso abaixo
- [ ] `FluxoArvore`/`VersaoFluxo` (árvore de decisão); `AgenteIA`/`VersaoAgente`/`BaseConhecimento`/`Chunk` + pgvector (Fase D); `financeiro` (Fase F); superfície LGPD self-service (Bloco 6)

## ⚠️ Migration pendente de aplicação — ordem obrigatória

`20260816210000_motor_ia_propose_confirm` está no repositório e **não foi aplicada no Neon**.

O build do Workers Builds **não roda `migrate deploy`**: as migrations são aplicadas à mão. Subir código que usa `PropostaAcao` antes de a tabela existir quebra o caminho em produção. Portanto:

1. Aplicar a migration contra o Neon e confirmar que as três tabelas e o índice parcial existem.
2. Só então mergear/subir o código que as usa.

A migration é **aditiva** (só `CREATE TYPE`, `CREATE TABLE`, `CREATE INDEX`, `ADD CONSTRAINT`): não altera nem remove nada existente, então não há efeito sobre linha já gravada e o rollback é `DROP` das quatro coisas criadas.

**O índice parcial não vem do Prisma.** `PropostaAcao_uma_pendente_por_conversa` garante "uma proposta PENDENTE por conversa" com `WHERE status = 'PENDENTE'`, que o schema não expressa — mesmo padrão do unique parcial de `ConviteUsuario` e das exclusion constraints da agenda. Ele é o que impede que um "sim" solto fique ambíguo entre duas propostas abertas e execute a que o cliente **não** quis.

## Armadilha — `prisma migrate dev` desfaz o patch workerd

O `generate` do package roda `prisma generate` **e** `scripts/patch-prisma-workerd.mjs` (reordena as condições de exports/imports do client gerado — sem isso o bundle do OpenNext pega o entry Node e quebra no Worker com `fs.readFileSync is not implemented`). O `prisma migrate dev` regenera o client por conta própria **sem o patch** — depois de qualquer migrate, rode `pnpm generate` (ou o script do patch) antes de `cf:build`. O build do Workers Builds sempre roda `pnpm -w db:generate`, então o deploy nunca sai sem o patch.

## Pendências conscientes (revisão adversarial do Bloco 1)

- **Invalidação de JWT (7 dias)**: vínculo desativado/papel trocado só surte efeito no próximo login. Estratégia documentada (doc 02 §13: versão de vínculo força refresh) — implementar junto com o middleware de sessão do Bloco 2.
- **Posse do e-mail em convite de conta NOVA**: sem módulo de e-mail, o link é entregue ao convidador — quem aceita define a senha. Conta EXISTENTE já exige a senha do dono (corrigido). A prova de posse do e-mail chega com o envio automático (Fase D).
