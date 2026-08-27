// Jobs de PLATAFORMA — as únicas leituras cross-tenant do worker (allowlist
// do prismaSemTenant: doc 01 §5.2, doc 02 §15.2, doc 09 §3.2). Cada função
// aqui tem justificativa; mutação de dado de tenant NUNCA acontece neste
// arquivo — quem muta são os fluxos por tenant, sob runWithTenant.

import { prismaSemTenant } from "@mensvra/db/unsafe";

export interface CanalBaileysAtivo {
  id: string;
  empresaId: string;
  nome: string;
  statusConexao: string;
}

// Justificativa: o gestor de sockets precisa enumerar canais Baileys de TODOS
// os tenants para reconciliar o Map<canalId, socket> — leitura de metadados de
// conexão (nunca conteúdo de conversa).
export async function listarCanaisBaileys(): Promise<CanalBaileysAtivo[]> {
  return prismaSemTenant.canal.findMany({
    where: { tipo: "whatsapp_baileys", ativo: true },
    select: { id: true, empresaId: true, nome: true, statusConexao: true },
  });
}

export interface MensagemPendente {
  id: string;
  empresaId: string;
  canalId: string;
  conversaId: string;
  texto: string | null;
}

// Justificativa: o poller de outbox descobre saídas pendentes de todos os
// tenants — SÓ ids/rota (o claim e o envio rodam por tenant, sob
// runWithTenant, em consumers/outbox-envio.ts).
export async function listarMensagensPendentesBaileys(): Promise<MensagemPendente[]> {
  return prismaSemTenant.mensagem.findMany({
    where: {
      direcao: "saida",
      statusEntrega: "pendente",
      // O filtro do soft-delete também aqui, e não só no claim: sem ele a
      // varredura devolve a mensagem apagada a cada 3 segundos para o claim
      // recusá-la em seguida — trabalho para nada, num laço que roda o dia
      // inteiro. Este listador é cross-tenant (job de plataforma), então o
      // filtro tem de ser explícito.
      deletedAt: null,
      canal: { tipo: "whatsapp_baileys" },
    },
    select: { id: true, empresaId: true, canalId: true, conversaId: true, texto: true },
    orderBy: { criadoEm: "asc" },
    take: 50,
  });
}

export interface EnvioReservado {
  id: string;
  empresaId: string;
}

// Justificativa: o varredor de reservas órfãs precisa enxergar `enviando`
// parada em TODOS os tenants — de novo só ids/rota. A marcação como `falhou`
// não acontece aqui: ela roda por tenant, sob runWithTenant, e é condicional
// (o `updateMany` repete o filtro), então uma mensagem que terminou de sair
// entre a leitura e a escrita não é atropelada.
//
// `envioReservadoEm` nulo entra na lista de propósito: é linha anterior à
// migration que criou o carimbo, e presa em `enviando` ela seria invisível.
export async function listarEnviosExpirados(limite: Date): Promise<EnvioReservado[]> {
  return prismaSemTenant.mensagem.findMany({
    where: {
      direcao: "saida",
      statusEntrega: "enviando",
      OR: [{ envioReservadoEm: null }, { envioReservadoEm: { lt: limite } }],
    },
    select: { id: true, empresaId: true },
    orderBy: { criadoEm: "asc" },
    take: 50,
  });
}

export interface EventoCanalPendente {
  id: string;
  empresaId: string;
  canalId: string;
  tipo: string;
  payload: unknown;
  tentativas: number;
}

// Justificativa: o dreno descobre eventos de webhook pendentes de TODOS os
// tenants — o painel os grava sem saber qual worker vai processá-los. O
// processamento roda por tenant, sob runWithTenant, em consumers/eventos-canal.ts.
export async function listarEventosCanalPendentes(
  maxTentativas: number,
): Promise<EventoCanalPendente[]> {
  return prismaSemTenant.eventoCanal.findMany({
    where: { processadoEm: null, tentativas: { lt: maxTentativas } },
    select: {
      id: true,
      empresaId: true,
      canalId: true,
      tipo: true,
      payload: true,
      tentativas: true,
    },
    orderBy: { criadoEm: "asc" },
    take: 50,
  });
}
