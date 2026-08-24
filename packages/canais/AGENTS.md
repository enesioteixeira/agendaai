# AGENTS.md — packages/canais

> **Spec:** `docs/00-spec-mensvra-channel.md` §6 — a fonte de verdade do produto; este arquivo descreve o módulo e suas invariantes.

## Propósito

Camada **anticorrupção de canal**: cada canal (WhatsApp oficial, Baileys, Telegram, webchat, Instagram/Messenger, e-mail) é um conector que implementa a MESMA interface `Conector` e conversa com os motores só em formato canônico (`MensagemInboundNormalizada`/`MensagemOutbound`). Spec: doc 05 §1.

## Contratos

`src/tipos.ts` (interface `Conector`, capacidades) e `src/degradacao.ts` (botões → lista numerada + parser tolerante). Os schemas Zod das mensagens canônicas vivem em **`@mensvra/core/atendimento`** (contrato web↔worker: `mensagemInboundSchema`, `mensagemOutboundSchema`, `jobInboundSchema`, `jobEnviarSchema`) — `tipos.ts` deriva e reexporta os tipos (Bloco 3.2).

## Invariantes

1. **Único lugar do repo que importa SDK de canal** (Baileys, Graph API, grammY...).
2. `empresaId`/`canalId` vêm da rota/registro do webhook — **jamais do corpo do payload** (regra inviolável 3).
3. O conector **degrada**, o motor nunca se adapta (doc 05 §1.3): botões viram lista numerada, mídia sem suporte vira link.
4. Dedup por `(empresaId, canalId, idExterno)` — segunda entrega de webhook é descartada em silêncio.
5. **O endereço da conversa (`remoteJid`) decide a admissão ANTES de qualquer busca por telefone.** Ver `conversaDireta` em `baileys/conector.ts`: mensagem de status traz um telefone válido em `remoteJidAlt`, então procurar o telefone primeiro admite o story de todo contato da agenda como conversa nova. Preso por `baileys/conector.test.ts`, com payloads reais do worker.
6. **Recibo de entrega nunca retrocede** (`baileys/acks.ts`): o WhatsApp reentrega recibos fora de ordem, e um `entregue` atrasado não pode desfazer um `lida` na timeline.

## O que NUNCA fazer

- **Nunca** expor método de envio proativo no conector `whatsapp_baileys` — a restrição anti-ban é ESTRUTURAL (regra inviolável 12): template proativo só existe onde `capacidades.templates === true`.
  - **Emenda (2026-08-23, spec §3.5):** campanhas de disparo pelo canal não oficial existem SOMENTE pelo módulo de campanhas com limites (desligado por padrão, liberado por plano, teto diário por número, intervalo mínimo, janela horária, só contatos com opt-in registrado, termo de risco aceito pelo tenant, pausa por saúde do número); o conector continua sem método proativo genérico e régua ou lembrete nunca passam por ele.
- Nunca importar `@mensvra/db`, `apps/*` — só `@mensvra/core`.
- Nunca aceitar payload de webhook sem validação Zod.

## Dependências

Importa: `@mensvra/core`, `zod`. Importado por: `apps/worker` (exclusivamente — `apps/web` não importa canais; webhooks só enfileiram).

## Comandos

```bash
pnpm --filter @mensvra/canais typecheck
pnpm --filter @mensvra/canais test
```

## Estado atual

- [x] Interface `Conector` + formatos canônicos + degradação com parser tolerante (testado)
- [x] **Endereçamento `@lid` do WhatsApp novo**: `identidadeDeMensagem` prefere o telefone real (`remoteJidAlt`) e cai para o LID opaco (`lid:<id>`, que nunca colide com E.164) quando o WhatsApp não o revela
- [x] **Recibos de entrega** (`acks.ts` + evento `messages.update` no socket): ✓ → ✓✓ → lida, com regra de não-retrocesso
- [ ] Conector `whatsapp_oficial` (MVP — port de `ev-tracker/src/lib/whatsapp.ts`, doc 08 §3.1)
- [ ] Conector `whatsapp_baileys` (MVP — port de `ev-tracker/whatsapp-worker/`, doc 08 §3.2)
- [x] **Conector `telegram`** (Fase I): Bot API por HTTP puro, sem SDK. Único canal com **botão nativo confiável** — inline keyboard, uma coluna por botão (rótulo em duas colunas trunca no celular). Clique vira mensagem de texto com o payload, então o motor trata botão e digitação pelo mesmo caminho. Proativo recusado por construção: o Telegram só deixa o bot escrever para quem já deu `/start`, o que coincide com a regra 12
- [ ] `webchat`, `instagram`, `messenger`, `email` (Fase I / bloqueados por app review da Meta)
