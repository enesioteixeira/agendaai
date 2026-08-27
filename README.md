# Mensvra Channel

> O diretório passou a se chamar `mensvra-channel` e os packages, `@mensvra/*`, em 2026-08-23. **O repositório no GitHub ainda é `agendaai`** e o Worker do Cloudflare ainda é `atende-ai-web` — é de propósito: renomear arrasta o Workers Builds junto, e a troca acontece quando o código sair da conta pessoal para a organização da empresa (`instant-empresa/adr/0011`). Detalhe em `docs/11-adaptacoes-implementacao.md`.

SaaS **multi-tenant** de **atendimento e venda por conversa** — WhatsApp, Instagram, Messenger, webchat, Telegram e e-mail numa caixa só, com agente de IA que atende, qualifica e entrega o lead pronto.

O comprador é o **distribuidor com entrega** (`instant-empresa/adr/0001`). O público antigo de horário marcado — salão, barbearia, clínica, advocacia — foi descartado junto com a precificação que o atendia; o módulo de agenda continua no código, **desligado por sinalizador**.

## Status

O que está no ar é o produto **anterior** ao pivô. A branch `mensvra` não está publicada: o banco hospedado não recebeu as migrations e o worker nunca subiu numa VM — enquanto isso for verdade, o produto só responde com a máquina de quem desenvolve ligada.

Estágio corrente: **E1 — cobrável e vendável**. Nada é cobrável ainda: não há plano aplicado, assinatura, período de teste nem porta de pagamento.

**Quanto do produto existe, requisito a requisito:** a auditoria de 2026-08-22 conferiu os 142 requisitos do Channel contra o código — **1 entregue, 36 em andamento, 105 não iniciados**. Não acredite em afirmação de progresso sem evidência: a resposta com caminho de arquivo está no §26 de [`docs/00-spec-mensvra-channel.md`](docs/00-spec-mensvra-channel.md), o registro completo em [`docs/auditoria/2026-08-22-requisitos-channel.md`](docs/auditoria/2026-08-22-requisitos-channel.md), e `node scripts/verificar-spec.mjs` reprova se o spec e o catálogo da empresa divergirem.

Régua completa em `instant-empresa/09-plano/estagios.md`; o que dá para demonstrar hoje, sem pedir licença, está em `instant-empresa/03-portfolio/estoque-vendavel.md`.

## Documentação

**A fonte de verdade do produto é o spec consolidado.** Os documentos numerados vieram antes dele e continuam no repositório com banner de status — divergência entre eles e o spec é erro deles.

| Doc | Conteúdo | Status |
|---|---|---|
| [`docs/00-spec-mensvra-channel.md`](docs/00-spec-mensvra-channel.md) | **Especificação do produto: visão e ICP, fronteira e regras, arquitetura, modelo de dados, canais, motores, inbox, campanhas, venda na conversa, integrações, API, plataforma, LGPD, NFRs, roadmap E0–E8 e rastreabilidade** | **fonte de verdade** |
| [`CLAUDE.md`](CLAUDE.md) | Regras invioláveis globais (tenancy, LGPD, propose-confirm) e convenções para agentes de IA | vigente |
| [`docs/auditoria/2026-08-22-requisitos-channel.md`](docs/auditoria/2026-08-22-requisitos-channel.md) | Evidência da auditoria, requisito a requisito | registro |
| [`docs/contratos/erp-channel-v1.md`](docs/contratos/erp-channel-v1.md) | Contrato de API com o Mensvra ERP | vigente |
| [`docs/11-adaptacoes-implementacao.md`](docs/11-adaptacoes-implementacao.md) | Divergências de implementação, com motivo e gatilho de reversão | vigente |
| [`docs/05-omnichannel.md`](docs/05-omnichannel.md) | Conectores, capacidades, máquina de estados, árvore, propose-confirm | vigente em parte |
| [`docs/02-modelo-de-dados.md`](docs/02-modelo-de-dados.md) | ER por domínio (referência de detalhe) | histórico |
| [`docs/01-arquitetura.md`](docs/01-arquitetura.md) · [`docs/03-stack.md`](docs/03-stack.md) · [`docs/07-infra-free-tier.md`](docs/07-infra-free-tier.md) · [`docs/08-reuso-ev-tracker.md`](docs/08-reuso-ev-tracker.md) · [`docs/09-estrutura-monorepo.md`](docs/09-estrutura-monorepo.md) · [`docs/10-setup-contas.md`](docs/10-setup-contas.md) | Topologia, stack, free tier, reúso, monorepo, contas externas | histórico/operacional |
| [`docs/04-roadmap.md`](docs/04-roadmap.md) | Blocos 0–19 | substituído (spec §25) |
| [`docs/06-precificacao.md`](docs/06-precificacao.md) | Planos Basic/Pro/Premium | descartado (spec §17) |
| [`docs/12-mensvra-channel.md`](docs/12-mensvra-channel.md) | Plano de ação do pivô, com as Fases A–I | histórico |

## Arquitetura em uma linha

`apps/web` (Next.js via OpenNext em **Cloudflare Workers**) + **Neon Postgres** (adapter `pg` via pooler; filas via **pg-boss**) + `apps/worker` (Node sempre-ativo em **Oracle Cloud Always Free**: sockets Baileys multi-tenant, consumidores pg-boss, hub SSE).

## Princípios

- **Orçamento zero**: free tiers permanentes e comercialmente permitidos; únicos custos do dia 1 são domínio, IA por uso e gateway por transação.
- **Isolamento de tenant inviolável**: shared schema + `empresaId` pervasivo via Prisma Client Extension; RLS na Fase 2.
- **LGPD por construção**: cada empresa é controladora, a plataforma é operadora.
- **Executável por agentes de IA**: `AGENTS.md` por módulo, contratos Zod, convenções documentadas.
