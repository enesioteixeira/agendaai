// Recibos de entrega (✓ → ✓✓ → lida) das mensagens que enviamos pelo Baileys.
// As regras de "este recibo avança ou é ruído fora de ordem?" são puras e vivem
// em @mensvra/canais (`acks.ts`); aqui fica só o encontro com o banco.

import { deveAtualizarAck, statusDoRecibo, type StatusEntrega } from "@mensvra/canais";
import { prisma, runWithTenant } from "@mensvra/db";

export interface ReciboBruto {
  readonly idExterno: string;
  readonly codigo: number | null;
}

/**
 * Aplica um lote de recibos do BAILEYS. Casa pelo `idExterno` — o id que o
 * WhatsApp devolveu no envio e que o outbox gravou na `Mensagem`.
 */
export async function aplicarRecibos(
  empresaId: string,
  recibos: readonly ReciboBruto[],
): Promise<void> {
  // A tradução de código bruto → status é do BAILEYS. O canal oficial da Meta
  // manda "sent"/"delivered"/"read" e traduz no próprio parser, então ele entra
  // direto em `aplicarStatusDeEntrega` — o encontro com o banco, abaixo, é o
  // mesmo para os dois.
  const traduzidos = recibos
    .map((r) => ({ idExterno: r.idExterno, status: statusDoRecibo(r.codigo) }))
    .filter((r): r is { idExterno: string; status: StatusEntrega } => r.status !== null);

  await aplicarStatusDeEntrega(empresaId, traduzidos);
}

export interface StatusRecebido {
  readonly idExterno: string;
  readonly status: StatusEntrega;
}

/**
 * O encontro com o banco, comum a todos os canais.
 *
 * A leitura antes da escrita existe para poder comparar com o status atual: sem
 * isso um `entregue` que chega atrasado sobrescreveria um `lida` já gravado, e
 * a mensagem "voltaria" na timeline do operador. Não é lock — recibo é
 * idempotente por natureza e a corrida entre dois recibos do mesmo lote termina
 * no mesmo lugar.
 */
export async function aplicarStatusDeEntrega(
  empresaId: string,
  traduzidos: readonly StatusRecebido[],
): Promise<void> {
  if (traduzidos.length === 0) return;

  await runWithTenant({ empresaId }, async () => {
    const atuais = await prisma.mensagem.findMany({
      where: { idExterno: { in: traduzidos.map((r) => r.idExterno) }, direcao: "saida" },
      select: { id: true, idExterno: true, statusEntrega: true },
    });

    const porIdExterno = new Map(atuais.map((m) => [m.idExterno, m]));

    for (const recibo of traduzidos) {
      const mensagem = porIdExterno.get(recibo.idExterno);
      // Recibo de mensagem que não é nossa (ou de antes deste banco): ignorar
      // em silêncio. Não é erro — o WhatsApp reenvia recibos antigos ao reconectar.
      if (!mensagem) continue;
      if (!deveAtualizarAck(mensagem.statusEntrega as StatusEntrega, recibo.status)) continue;

      await prisma.mensagem.update({
        where: { id: mensagem.id },
        data: { statusEntrega: recibo.status },
      });
    }
  });
}
