"use client";

import Link from "next/link";

import { Badge, EstadoVazio, Icone, formatarMoeda, formatarNumero, formatarRelativo } from "@mensvra/ui";

import { centavosParaTexto } from "@/lib/moeda";

/**
 * PEDIDOS — o que a conversa fechou.
 *
 * A COLUNA QUE NENHUM SISTEMA DE PEDIDO TEM É A DE ORIGEM. Aqui todo pedido
 * carrega a conversa que o gerou e QUEM o fechou — o agente ou uma pessoa. É a
 * pergunta que o material comercial usa para vender ("quantos daqueles
 * atendimentos viraram pedido?") e a única que este produto pode responder,
 * porque é o único que viu as duas pontas.
 *
 * Sem essa coluna, esta tela seria um relatório de vendas pior que o do ERP do
 * cliente. Com ela, é a prova de que a plataforma se paga.
 *
 * O ESTADO DA COBRANÇA VEM JUNTO porque "pedido fechado" e "dinheiro recebido"
 * são coisas diferentes, e a distância entre as duas é exatamente onde o
 * distribuidor perde. Um pedido gerado há três dias com Pix não pago é uma
 * ligação a fazer, não uma venda.
 */

export type EstadoDoPedido = "rascunho" | "confirmado" | "faturado" | "cancelado";
export type EstadoDaCobranca = "sem_cobranca" | "aguardando" | "pago" | "vencido";

export interface PedidoDaConversa {
  readonly id: string;
  readonly numero: string;
  readonly cliente: string;
  readonly totalCentavos: number;
  readonly itens: number;
  readonly estado: EstadoDoPedido;
  readonly cobranca: EstadoDaCobranca;
  readonly fechadoPor: { readonly tipo: "agente" | "pessoa"; readonly nome: string };
  readonly conversaId: string;
  readonly criadoEm: Date;
}

const ESTADO = {
  rascunho: { rotulo: "rascunho", tom: "neutro" as const },
  confirmado: { rotulo: "confirmado", tom: "info" as const },
  faturado: { rotulo: "faturado", tom: "sucesso" as const },
  cancelado: { rotulo: "cancelado", tom: "neutro" as const },
};

const COBRANCA = {
  sem_cobranca: { rotulo: "sem cobrança", tom: "neutro" as const },
  aguardando: { rotulo: "aguardando pagamento", tom: "atencao" as const },
  pago: { rotulo: "pago", tom: "sucesso" as const },
  vencido: { rotulo: "vencida", tom: "perigo" as const },
};

export function Pedidos({ pedidos }: { readonly pedidos: readonly PedidoDaConversa[] }) {
  const total = pedidos
    .filter((p) => p.estado !== "cancelado")
    .reduce((s, p) => s + p.totalCentavos, 0);
  const peloAgente = pedidos.filter((p) => p.fechadoPor.tipo === "agente").length;
  const aguardando = pedidos.filter(
    (p) => p.cobranca === "aguardando" || p.cobranca === "vencido",
  ).length;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 p-4 md:p-6">
      <header>
        <h1 className="font-display text-[20px] font-bold tracking-[-0.03em] text-texto">
          Pedidos
        </h1>
        <p className="mt-1 max-w-[68ch] text-[13px] leading-relaxed text-texto-suave">
          Cada pedido que nasceu numa conversa, com quem o fechou e o que aconteceu com a cobrança.
        </p>
      </header>

      {pedidos.length === 0 ? (
        <EstadoVazio
          icone="carrinho"
          titulo="Nenhum pedido ainda"
          descricao="Quando o agente montar um pedido na conversa e o cliente confirmar, ele aparece aqui — com a conversa de origem ao lado."
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Resumo rotulo="Valor originado" valor={formatarMoeda(centavosParaTexto(total))} />
            <Resumo
              rotulo="Fechados pelo agente"
              valor={`${formatarNumero(peloAgente)} de ${formatarNumero(pedidos.length)}`}
              destaque="var(--no-ia)"
            />
            <Resumo
              rotulo="Cobrança em aberto"
              valor={formatarNumero(aguardando)}
              destaque={aguardando > 0 ? "var(--atencao)" : undefined}
            />
          </div>

          <ul className="flex flex-col divide-y divide-borda rounded-2 border border-borda bg-superficie">
            {pedidos.map((p) => {
              const est = ESTADO[p.estado];
              const cob = COBRANCA[p.cobranca];
              const doAgente = p.fechadoPor.tipo === "agente";

              return (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-dado text-[11px] text-texto-fraco">{p.numero}</span>
                      <span className="truncate text-[13px] font-medium text-texto">
                        {p.cliente}
                      </span>
                    </span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-texto-fraco">
                      {/* QUEM FECHOU, em cor de família: roxo é IA, ciano é
                          gente. É a mesma gramática do canvas de fluxo — quem
                          aprendeu lá lê aqui sem legenda. */}
                      <span
                        className="flex items-center gap-1 font-medium"
                        style={{ color: doAgente ? "var(--no-ia)" : "var(--no-humano)" }}
                      >
                        <Icone nome={doAgente ? "agente" : "pessoa"} aria-hidden />
                        {p.fechadoPor.nome}
                      </span>
                      · {formatarNumero(p.itens)} {p.itens === 1 ? "item" : "itens"} ·{" "}
                      {formatarRelativo(p.criadoEm)}
                    </span>
                  </span>

                  <span className="font-display text-[15px] font-bold tabular-nums text-texto">
                    {formatarMoeda(centavosParaTexto(p.totalCentavos))}
                  </span>

                  <Badge tom={est.tom}>{est.rotulo}</Badge>
                  <Badge tom={cob.tom}>{cob.rotulo}</Badge>

                  <Link
                    href={`/inbox/${p.conversaId}`}
                    className="text-[11.5px] font-medium text-acento underline-offset-2 hover:underline"
                  >
                    ver a conversa →
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <p className="rounded-2 border border-borda bg-superficie-2 p-3 text-[11.5px] leading-relaxed text-texto-suave">
        O pedido nasce por <strong className="text-texto">proposta confirmada</strong>: o agente
        monta, o cliente confirma na própria conversa, e só então ele existe. Nenhuma escrita
        disparada por IA acontece sem essa confirmação — vale para pedido e para cobrança.{" "}
        <span className="font-dado text-[10.5px] uppercase tracking-wide text-texto-fraco">
          Fase F
        </span>
      </p>
    </div>
  );
}

function Resumo({
  rotulo,
  valor,
  destaque,
}: {
  readonly rotulo: string;
  readonly valor: string;
  readonly destaque?: string;
}) {
  return (
    <div className="rounded-2 border border-borda bg-superficie px-3 py-2.5">
      <p className="text-[10.5px] uppercase tracking-[0.06em] text-texto-fraco">{rotulo}</p>
      <p
        className="mt-0.5 font-display text-[18px] font-bold tabular-nums tracking-[-0.02em]"
        style={{ color: destaque ?? "var(--texto)" }}
      >
        {valor}
      </p>
    </div>
  );
}

export const PEDIDOS_DE_EXEMPLO: readonly PedidoDaConversa[] = [
  {
    id: "1",
    numero: "#4821",
    cliente: "Mercado São Jorge",
    totalCentavos: 128_400,
    itens: 7,
    estado: "faturado",
    cobranca: "pago",
    fechadoPor: { tipo: "agente", nome: "Vendas — WhatsApp" },
    conversaId: "c1",
    criadoEm: new Date("2026-08-21T14:12:00"),
  },
  {
    id: "2",
    numero: "#4820",
    cliente: "Padaria Estrela",
    totalCentavos: 43_900,
    itens: 3,
    estado: "confirmado",
    cobranca: "aguardando",
    fechadoPor: { tipo: "agente", nome: "Vendas — WhatsApp" },
    conversaId: "c2",
    criadoEm: new Date("2026-08-21T11:40:00"),
  },
  {
    id: "3",
    numero: "#4819",
    cliente: "Empório da Vila",
    totalCentavos: 289_000,
    itens: 18,
    estado: "confirmado",
    cobranca: "vencido",
    fechadoPor: { tipo: "pessoa", nome: "Ana Ribeiro" },
    conversaId: "c3",
    criadoEm: new Date("2026-08-18T09:05:00"),
  },
  {
    id: "4",
    numero: "#4818",
    cliente: "Bar do Zeca",
    totalCentavos: 15_600,
    itens: 2,
    estado: "rascunho",
    cobranca: "sem_cobranca",
    fechadoPor: { tipo: "agente", nome: "Vendas — WhatsApp" },
    conversaId: "c4",
    criadoEm: new Date("2026-08-22T00:31:00"),
  },
];
