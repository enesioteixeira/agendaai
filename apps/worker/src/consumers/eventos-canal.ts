// Dreno da fila de eventos de webhook.
//
// O painel grava em `EventoCanal` e responde 200 à Meta em milissegundos; o
// trabalho de verdade — resolver identidade, achar ou abrir conversa, gravar
// mensagem, enfileirar turno de IA — acontece aqui, onde não há teto de 10 ms
// de CPU e onde já mora todo o inbound do Baileys.
//
// É a forma do outbox, invertida: lá a tabela `Mensagem` é a fila e o worker
// envia; aqui a `EventoCanal` é a fila e o worker recebe. Poller pelo mesmo
// motivo: o cliente está esperando resposta, e latência de fila agendada seria
// sentida por ele.

import { mensagemInboundSchema } from "@mensvra/core";
import { prisma, runWithTenant } from "@mensvra/db";

import { listarEventosCanalPendentes } from "./plataforma.js";
import { processarInbound } from "./inbound.js";
import { aplicarStatusDeEntrega, type StatusRecebido } from "./recibos.js";

/**
 * Depois de quantas falhas parar de tentar.
 *
 * Evento que falha sempre — payload que o parser mudou, canal apagado — não
 * pode ficar no topo da fila para sempre bloqueando o que vem depois. Ao
 * estourar, ele é marcado como processado com o erro registrado: sai da fila e
 * continua auditável.
 */
const MAX_TENTATIVAS = 5;

async function processarUm(evento: {
  id: string;
  empresaId: string;
  canalId: string;
  tipo: string;
  payload: unknown;
}): Promise<void> {
  const bruto = evento.payload as Record<string, unknown> | null;

  if (evento.tipo === "mensagem") {
    // Zod na saída da coluna JSON: ler de JSONB é borda (regra 14), e é aqui
    // que o `timestamp`, que virou string ao ser serializado, volta a ser Date.
    const normalizada = mensagemInboundSchema.parse({
      ...(bruto?.["mensagem"] as Record<string, unknown>),
      empresaId: evento.empresaId,
      canalId: evento.canalId,
    });
    // Sem download de mídia por enquanto: as URLs da Graph API exigem token do
    // tenant e expiram em minutos, e isso é a próxima peça do conector oficial.
    await processarInbound(normalizada);
    return;
  }

  if (evento.tipo === "recibo") {
    const recibo: StatusRecebido = {
      idExterno: String(bruto?.["idExterno"] ?? ""),
      status: bruto?.["status"] as StatusRecebido["status"],
    };
    if (recibo.idExterno && recibo.status) {
      await aplicarStatusDeEntrega(evento.empresaId, [recibo]);
    }
    return;
  }

  throw new Error(`tipo de evento desconhecido: ${evento.tipo}`);
}

async function drenar(): Promise<void> {
  const pendentes = await listarEventosCanalPendentes(MAX_TENTATIVAS);

  for (const evento of pendentes) {
    try {
      await processarUm(evento);
      await runWithTenant({ empresaId: evento.empresaId }, async () => {
        await prisma.eventoCanal.updateMany({
          where: { id: evento.id, processadoEm: null },
          data: { processadoEm: new Date() },
        });
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const desistiu = evento.tentativas + 1 >= MAX_TENTATIVAS;
      console.error(
        `[eventos-canal] evento ${evento.id} falhou (tentativa ${evento.tentativas + 1}):`,
        msg,
      );
      await runWithTenant({ empresaId: evento.empresaId }, async () => {
        await prisma.eventoCanal.updateMany({
          where: { id: evento.id },
          data: {
            tentativas: { increment: 1 },
            ultimoErro: msg.slice(0, 500),
            // Ao estourar o teto, sai da fila COM o erro registrado. Ficar
            // tentando para sempre bloquearia tudo que veio depois.
            ...(desistiu ? { processadoEm: new Date() } : {}),
          },
        });
      });
    }
  }
}

/** Devolve a função de parada — o bootstrap a usa no encerramento gracioso. */
export function iniciarDrenoDeEventos(intervaloMs = 2_000): () => void {
  let rodando = false;
  const id = setInterval(() => {
    if (rodando) return; // sem sobreposição de varreduras
    rodando = true;
    drenar()
      .catch((e) => console.error("[eventos-canal] varredura falhou:", e))
      .finally(() => {
        rodando = false;
      });
  }, intervaloMs);

  return () => clearInterval(id);
}
