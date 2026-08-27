# AGENTS.md — packages/armazenamento

> **Spec:** `docs/00-spec-mensvra-channel.md` §4.5 — a fonte de verdade do produto; este arquivo descreve o módulo e suas invariantes.

## Propósito

O **driver de armazenamento de mídia de conversa**: guarda, lê de volta e remove o arquivo que o cliente do nosso cliente mandou pelo canal. Fala S3 por `fetch` com assinatura **SigV4 escrita à mão** (`src/assinatura.ts`), porque o mesmo código precisa rodar no Node do `apps/worker` e no workerd do `apps/web`, onde o SDK da AWS não cabe. Um driver só para os dois destinos: **MinIO** no ambiente local e **R2** quando houver cliente — os dois falam S3, então a promoção do ambiente é trocar endereço e credencial, não código (doc 11, divergência 14: o binding nativo de R2 nunca foi necessário, e era ele que constava como o bloqueio da mídia). Ficam **fora** daqui: a interface `Armazenamento`, a montagem da chave e a autorização de leitura, que são domínio e moram em `@mensvra/core/armazenamento`; a decisão de quando baixar o arquivo, que é do `apps/worker`; e a autorização por sessão, que é da rota `/api/midia` do `apps/web`.

## Contratos

Este pacote não define contrato próprio — ele **implementa** o do núcleo. Não duplique shape aqui.

| Contrato | Onde vive |
|---|---|
| `Armazenamento`, `ArquivoParaGuardar`, `ArquivoGuardado` | `packages/core/src/armazenamento/tipos.ts` |
| `chaveDeMidia`, `autorizarLeituraDeMidia`, `podeExibirNoNavegador` | `packages/core/src/armazenamento/tipos.ts` |
| `ConfigS3`, `CredenciaisS3`, `TAMANHO_MAXIMO_BYTES`, `ErroDeArmazenamento` | `packages/armazenamento/src/s3.ts` e `src/assinatura.ts` |

Variáveis de ambiente (as mesmas para MinIO e R2): `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`; opcionais `S3_REGIAO` (padrão `auto`) e `S3_BASE_LEITURA`.

## Invariantes

1. **A chave leva o tenant no primeiro segmento.** Ela vem sempre de `chaveDeMidia(empresaId, conversaId, idMensagem)` — nunca montada pelo chamador. Política de acesso por prefixo só existe se o prefixo for o tenant, e listar o bucket de um cliente nunca pode devolver arquivo de outro.
2. **A leitura pelo painel confere o tenant por segmento, não por `startsWith`.** `autorizarLeituraDeMidia` compara segmento a segmento e recusa segmento vazio, `.` e `..`; `emp_1/` também é começo de `emp_10/…`, e a comparação ingênua entregaria a mídia do vizinho a quem soubesse o formato do id.
3. **Um driver, dois destinos.** MinIO e R2 são atendidos pelas mesmas quatro variáveis, em estilo *path* (`/bucket/chave`) — que é o que o MinIO aceita sem DNS curinga e o R2 também aceita.
4. **Teto de 25 MB (`TAMANHO_MAXIMO_BYTES`), conferido duas vezes no worker**: antes de baixar, pelo tamanho declarado (`cabeNoTeto` em `@mensvra/canais`), e de novo sobre os bytes recebidos; e uma terceira vez aqui, em `guardar`, antes de subir um byte. Quem escolhe o que chega é o remetente, que não é nosso — sem teto, um vídeo de 300 MB ocupa memória do worker que atende N tenants.
5. **Ausência de credencial devolve `null`, não exceção** (`configS3DoAmbiente`). O produto sobe sem armazenamento: a mídia degrada, o atendimento não para.
6. **`codificarCaminho` escapa o segmento, nunca a barra.** `encodeURIComponent` sozinho escaparia `/`, a assinatura deixaria de casar com o caminho enviado, e o erro só apareceria em produção como 403 sem pista.
7. **Remoção é idempotente**: 404 conta como sucesso, porque a retenção da LGPD roda de novo sobre o que já apagou.

## O que NUNCA fazer

1. **Nunca expor URL pública do bucket.** Mídia de conversa é dado pessoal de **terceiro** — quem mandou a foto é cliente do nosso cliente, não nosso. Link público vive para sempre, dispensa sessão e vaza por encaminhamento. Sem `S3_BASE_LEITURA`, `urlDeLeitura` devolve `/api/midia/<chave>`, que é onde a autorização por tenant acontece; ligar essa variável em produção é decisão de segurança, não de configuração, e o worker avisa em log quando ela aparece.
2. Nunca montar a chave à mão nem trocar a ordem do prefixo — o tenant vem primeiro (invariante 1).
3. Nunca importar `@mensvra/db`, Prisma, `apps/*` ou o SDK da AWS: o pacote é puro de propósito, e é isso que permite usá-lo nos dois runtimes.
4. Nunca decidir exibição pela extensão do nome do arquivo — quem decide é o MIME guardado, via `podeExibirNoNavegador`; a extensão nem entra na chave.
5. Nunca subir o teto sem antes resolver *streaming* e *multipart*: o driver carrega o payload inteiro em memória de propósito (escopo declarado em `src/assinatura.ts`).
6. Nunca voltar ao binding nativo de R2 sem registrar a reversão no doc 11 — dois caminhos para o mesmo bucket é exatamente a duplicação que este pacote evita.

## Dependências

- **Importa:** `@mensvra/core` (só tipos e a chave). Nada além — sem SDK, sem Prisma, sem React.
- **É importado por:** `apps/worker` (`src/midia/armazenamento.ts`, que memoiza o driver e é chamado pelo consumer `inbound`) e `apps/web` (`src/app/api/midia/[...chave]/route.ts`).

## Comandos

```bash
pnpm --filter @mensvra/armazenamento typecheck
pnpm --filter @mensvra/armazenamento test

# O e2e fala com um servidor S3 de verdade. Sem MinIO no ar ele é PULADO,
# não falha — mas então a assinatura não foi provada.
docker compose -f infra/docker-compose.yml up -d
```

## Estado atual

Atualize esta seção NO MESMO PR de cada feature (doc 09 §7).

| Item | Status |
|---|---|
| Assinatura SigV4 no cabeçalho (`assinatura.ts`) | implementado |
| `guardar` / `lerDoS3` / `remover` sobre S3 (estilo *path*) | implementado |
| Teto de 25 MB e `ErroDeArmazenamento` | implementado |
| `configS3DoAmbiente` (MinIO e R2 pelas mesmas variáveis) | implementado |
| e2e contra o MinIO local (`s3.e2e.test.ts`, 4 casos) | implementado |
| Leitura autorizada pelo painel (`/api/midia`, conferência por segmento) | implementado em `apps/web` |
| Entrada de mídia (RX) pelo Baileys → bucket | implementado em `apps/worker` |
| `urlDeLeitura` com validade real | **planejado** — o parâmetro `validadeSegundos` é ignorado hoje; sem base pública a URL é a rota do produto, que já exige sessão, e presigned só passa a valer se a leitura direta do bucket voltar |
| Saída de mídia (o atendente enviando arquivo) | planejado — nada chama `guardar` fora do inbound |
| `remover` em produção | planejado — só o teste chama; o cron de retenção da LGPD ainda não existe |
| Exercício contra o R2 real | planejado — o driver nunca falou com o R2, só com o MinIO |
