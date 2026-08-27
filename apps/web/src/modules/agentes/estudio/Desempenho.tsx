"use client";

import { FaixaDeKpis, formatarMoeda, formatarNumero } from "@mensvra/ui";

import { BarraDeProporcao, GraficoDeBarras, Sparkline } from "@/componentes/graficos";
import { centavosParaTexto } from "@/lib/moeda";

/**
 * DESEMPENHO — o agente está valendo a pena?
 *
 * AS QUATRO MÉTRICAS RESPONDEM A UMA PERGUNTA CADA, e nenhuma está aqui por ser
 * fácil de calcular:
 *
 *   resolução  — de tudo que ele atendeu, quanto ele terminou sozinho? É a
 *                razão de ele existir.
 *   handoff    — quanto sobrou para o time? É o custo humano que ele não tirou.
 *   custo      — quanto se gastou de IA? Comparável com o que um SDR custaria.
 *   conversas  — o volume, sem o qual as três de cima não têm escala.
 *
 * O QUE FOI DEIXADO DE FORA DE PROPÓSITO: tempo médio de resposta. O agente
 * responde em segundos por construção; a métrica seria sempre verde e ensinaria
 * a ignorar o painel. O tempo que importa é o da fila humana, e ele mora na
 * inbox, onde há o que fazer a respeito.
 */

export interface MedidasDoAgente {
  readonly conversas: number;
  readonly resolvidas: number;
  readonly handoffs: number;
  readonly custoCentavos: number;
  /** Conversas por dia, mais antigo primeiro. */
  readonly serieDeConversas: readonly { readonly rotulo: string; readonly valor: number }[];
  readonly serieDeCusto: readonly number[];
}

export function Desempenho({
  medidas,
  simulado = true,
}: {
  readonly medidas: MedidasDoAgente;
  readonly simulado?: boolean;
}) {
  const taxa = medidas.conversas > 0 ? medidas.resolvidas / medidas.conversas : 0;
  const custoPorConversa =
    medidas.conversas > 0 ? Math.round(medidas.custoCentavos / medidas.conversas) : 0;

  return (
    <div className="flex max-w-[860px] flex-col gap-5">
      {simulado ? (
        <p className="rounded-2 border border-borda bg-superficie-2 px-3 py-2 text-[11.5px] leading-snug text-texto-suave">
          Dados de demonstração. As medidas reais vêm de <code className="font-dado">UsoIA</code>,
          gravado a cada turno — um registro por conversa, com provedor, modelo e tokens.
        </p>
      ) : null}

      <FaixaDeKpis
        kpis={[
          {
            id: "resolucao",
            rotulo: "Resolvidas sozinho",
            valor: `${Math.round(taxa * 100)}%`,
            legenda: `${formatarNumero(medidas.resolvidas)} de ${formatarNumero(medidas.conversas)}`,
            icone: "check",
            delta: { texto: "+6 p.p. vs. mês anterior", bom: true },
          },
          {
            id: "handoff",
            rotulo: "Passadas ao time",
            valor: formatarNumero(medidas.handoffs),
            legenda: "chegaram na fila humana",
            icone: "pessoas",
          },
          {
            id: "custo",
            rotulo: "Custo de IA no mês",
            valor: formatarMoeda(centavosParaTexto(medidas.custoCentavos)),
            legenda: `${formatarMoeda(centavosParaTexto(custoPorConversa))} por conversa`,
            icone: "dinheiro",
          },
          {
            id: "conversas",
            rotulo: "Conversas atendidas",
            valor: formatarNumero(medidas.conversas),
            legenda: "no período",
            icone: "conversa",
          },
        ]}
      />

      <section className="rounded-2 border border-borda bg-superficie p-4">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h3 className="font-display text-[13px] font-bold text-texto">Para onde a conversa foi</h3>
          <p className="text-[10.5px] text-texto-fraco">
            A soma é tudo que o agente pegou no período
          </p>
        </div>
        <BarraDeProporcao
          descricao="Distribuição das conversas atendidas pelo agente"
          fatias={[
            {
              rotulo: "resolvida pelo agente",
              valor: medidas.resolvidas,
              cor: "var(--no-ia)",
            },
            {
              rotulo: "passada ao time",
              valor: medidas.handoffs,
              cor: "var(--no-humano)",
            },
            {
              rotulo: "abandonada pelo cliente",
              valor: Math.max(0, medidas.conversas - medidas.resolvidas - medidas.handoffs),
              cor: "var(--texto-fraco)",
            },
          ]}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="rounded-2 border border-borda bg-superficie p-4">
          <h3 className="mb-3 font-display text-[13px] font-bold text-texto">
            Conversas por dia
          </h3>
          <GraficoDeBarras
            dados={medidas.serieDeConversas}
            cor="var(--no-ia)"
            descricao="Conversas atendidas pelo agente a cada dia do período"
          />
        </section>

        <section className="flex flex-col justify-between rounded-2 border border-borda bg-superficie p-4">
          <h3 className="font-display text-[13px] font-bold text-texto">Custo por conversa</h3>
          <div className="my-3">
            <p className="font-display text-[26px] font-bold tracking-[-0.03em] text-texto">
              {formatarMoeda(centavosParaTexto(custoPorConversa))}
            </p>
            <Sparkline
              valores={medidas.serieDeCusto}
              cor="var(--no-dinheiro)"
              largura={140}
              descricao="Tendência do custo por conversa no período"
            />
          </div>
          {/* A COMPARAÇÃO QUE DÁ SENTIDO AO NÚMERO. "R$ 0,34 por conversa" não
              significa nada sozinho; contra o custo de quem faria o mesmo
              trabalho, significa tudo. É o argumento do próprio material
              comercial, dentro do produto. */}
          <p className="text-[11px] leading-snug text-texto-fraco">
            Um SDR júnior passa de R$ 3.000/mês com encargos. Neste ritmo, o agente atenderia o
            mesmo volume por{" "}
            <strong className="text-texto-suave">
              {formatarMoeda(centavosParaTexto(medidas.custoCentavos))}
            </strong>
            .
          </p>
        </section>
      </div>
    </div>
  );
}

/** Série de demonstração — some quando `UsoIA` estiver alimentando a tela. */
export const MEDIDAS_DE_EXEMPLO: MedidasDoAgente = {
  conversas: 1284,
  resolvidas: 921,
  handoffs: 286,
  custoCentavos: 43_760,
  serieDeConversas: [
    { rotulo: "1", valor: 32 },
    { rotulo: "2", valor: 41 },
    { rotulo: "3", valor: 38 },
    { rotulo: "4", valor: 55 },
    { rotulo: "5", valor: 61 },
    { rotulo: "6", valor: 18 },
    { rotulo: "7", valor: 9 },
    { rotulo: "8", valor: 47 },
    { rotulo: "9", valor: 52 },
    { rotulo: "10", valor: 58 },
    { rotulo: "11", valor: 63 },
    { rotulo: "12", valor: 71 },
    { rotulo: "13", valor: 22 },
    { rotulo: "14", valor: 11 },
  ],
  serieDeCusto: [41, 39, 38, 36, 37, 34, 34, 33, 34, 32],
};
