// A porta de entrada dos webhooks: descobrir de quem é o evento e guardá-lo.
//
// Mora em `packages/db` porque a resolução do canal é, por natureza, uma
// consulta CROSS-TENANT: o webhook chega dizendo `phone_number_id`, e é
// justamente descobrir o tenant a partir dele que não pode acontecer com o
// tenant já fixado. A allowlist do `prismaSemTenant` (regra inviolável 1) cobre
// o interior deste pacote — e é aqui, e não no painel, que a exceção é legítima.

import { prisma } from "../client";
import { prismaSemTenant } from "../unsafe";
import { runWithTenant } from "../tenancy";

export interface CanalResolvido {
  readonly empresaId: string;
  readonly canalId: string;
  readonly tipo: string;
  readonly ativo: boolean;
}

/**
 * De quem é este `phone_number_id` / `ig_user_id` / `page_id`?
 *
 * Leitura de metadados de roteamento, nunca de conteúdo. É a tradução do
 * identificador do provedor para o par (tenant, canal), e é ela que permite ao
 * painel obedecer à regra 3: o `empresaId` sai DAQUI, do registro do canal, e
 * nunca do corpo da requisição.
 *
 * A coluna é única global de propósito — um número da Meta pertence a uma conta
 * só no mundo —, então não há ambiguidade a resolver.
 */
export async function resolverCanalPorIdentificador(
  identificador: string,
): Promise<CanalResolvido | null> {
  if (!identificador) return null;
  const canal = await prismaSemTenant.canal.findUnique({
    where: { identificadorExterno: identificador },
    select: { id: true, empresaId: true, tipo: true, ativo: true },
  });
  return canal
    ? { empresaId: canal.empresaId, canalId: canal.id, tipo: canal.tipo, ativo: canal.ativo }
    : null;
}

export interface EventoParaGravar {
  readonly empresaId: string;
  readonly canalId: string;
  readonly tipo: "mensagem" | "recibo";
  readonly idExterno: string;
  readonly payload: unknown;
}

/**
 * Enfileira o evento para o worker drenar.
 *
 * Reentrega morre no unique, em silêncio — a Meta reenvia o mesmo evento quando
 * o 200 demora, e é esperado, não é erro. Devolve `true` quando a linha é nova,
 * para o chamador poder contar o que de fato entrou.
 *
 * A escrita roda sob o tenant resolvido, e não com o client cru: descobrir de
 * quem é o evento é cross-tenant; gravá-lo não é.
 */
export async function gravarEventoCanal(evento: EventoParaGravar): Promise<boolean> {
  return runWithTenant({ empresaId: evento.empresaId }, async () => {
    try {
      await prisma.eventoCanal.create({
        data: {
          canalId: evento.canalId,
          tipo: evento.tipo,
          idExterno: evento.idExterno,
          payload: evento.payload as never,
        } as never,
      });
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/unique|P2002/i.test(msg)) return false; // reentrega, esperada
      throw e;
    }
  });
}
