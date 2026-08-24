"use client";

import Link from "next/link";

import { FaixaDeKpis, Icone, formatarMoeda, formatarNumero } from "@mensvra/ui";

import { GraficoDeBarras } from "@/componentes/graficos";
import { centavosParaTexto } from "@/lib/moeda";

import { Funil, type EtapaDoFunil } from "./Funil";

/**
 * O PAINEL — a primeira tela depois do login.
 *
 * POR QUE ELE EXISTE. Antes, entrar no produto caía direto na inbox: uma lista
 * de conversas, que responde "o que preciso fazer agora" e não responde "como
 * vai a operação". Quem abre o sistema de manhã é o dono, e a pergunta dele é a
 * segunda. O material comercial fecha com "comece medindo o que hoje ninguém
 * mede" — e o produto não media nada.
 *
 * A ORDEM DA PÁGINA É A ORDEM DA CONVERSA DE VENDA, de propósito: primeiro os
 * quatro números que o dono já olha, depois o funil com os vazamentos (que é o
 * que ele NÃO consegue olhar hoje), depois o que exige ação agora.
 *
 * A ÚLTIMA SEÇÃO É A ÚNICA COM BOTÃO. Painel que só informa vira papel de parede
 * na segunda semana; o que faz alguém voltar é ele apontar as sete conversas sem
 * resposta e levar até elas.
 */

export interface DadosDoPainel {
  readonly conversasRecebidas: number;
  readonly atendidas: number;
  readonly qualificadas: number;
  readonly pedidos: number;
  readonly semRespostaAgora: number;
  readonly foraDoPrazo: number;
  readonly medianaPrimeiraRespostaSeg: number;
  readonly receitaCentavos: number;
  readonly serieDeConversas: readonly { readonly rotulo: string; readonly valor: number }[];
}

export function Painel({
  dados,
  nomeDaEmpresa,
  simulado = true,
}: {
  readonly dados: DadosDoPainel;
  readonly nomeDaEmpresa: string;
  readonly simulado?: boolean;
}) {
  const etapas: readonly EtapaDoFunil[] = [
    {
      chave: "contatos",
      rotulo: "pessoas falaram com você",
      valor: dados.conversasRecebidas,
      perdaRotulo: "nunca foram respondidas",
      acao: { href: "/inbox?estado=aguardando", texto: "ver quem está esperando" },
    },
    {
      chave: "atendidas",
      rotulo: "foram atendidas",
      valor: dados.atendidas,
      perdaRotulo: "não disseram o que queriam",
    },
    {
      chave: "qualificadas",
      rotulo: "viraram oportunidade",
      valor: dados.qualificadas,
      perdaRotulo: "não fecharam",
    },
    { chave: "pedidos", rotulo: "viraram pedido", valor: dados.pedidos },
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 p-4 md:p-6">
      <header>
        <h1 className="font-display text-[22px] font-bold tracking-[-0.03em] text-texto">
          {nomeDaEmpresa}
        </h1>
        <p className="mt-0.5 text-[12.5px] text-texto-suave">
          O que aconteceu entre a mensagem e o caixa, nos últimos 30 dias.
        </p>
      </header>

      {simulado ? (
        <p className="rounded-2 border border-borda bg-superficie-2 px-3 py-2 text-[11.5px] leading-snug text-texto-suave">
          Números de demonstração. As medidas reais saem de <code className="font-dado">Conversa</code>,{" "}
          <code className="font-dado">Mensagem</code> e <code className="font-dado">Pedido</code> —
          as duas primeiras já existem; a terceira chega com a Fase F.
        </p>
      ) : null}

      <FaixaDeKpis
        kpis={[
          {
            id: "recebidas",
            rotulo: "Conversas recebidas",
            valor: formatarNumero(dados.conversasRecebidas),
            legenda: "em todos os canais",
            icone: "conversa",
          },
          {
            id: "primeira-resposta",
            rotulo: "Até a primeira resposta",
            valor: formatarSegundos(dados.medianaPrimeiraRespostaSeg),
            legenda: "mediana — metade foi mais rápida",
            icone: "atualizar",
            delta: { texto: "−4 min vs. mês anterior", bom: true },
          },
          {
            id: "pedidos",
            rotulo: "Pedidos pela conversa",
            valor: formatarNumero(dados.pedidos),
            legenda: "fechados dentro do chat",
            icone: "carrinho",
          },
          {
            id: "receita",
            rotulo: "Valor originado",
            // `formatarMoeda` e não um `replace(".", ",")` à mão: a troca de
            // ponto por vírgula dava "R$ 41863,00", sem o ponto de milhar — e
            // este é o número que o dono compara com o caixa.
            valor: formatarMoeda(centavosParaTexto(dados.receitaCentavos)),
            legenda: "soma dos pedidos do período",
            icone: "dinheiro",
          },
        ]}
      />

      <Funil etapas={etapas} />

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <section className="rounded-2 border border-borda bg-superficie p-4">
          <h2 className="mb-3 font-display text-[13px] font-bold text-texto">
            Conversas por dia
          </h2>
          <GraficoDeBarras
            dados={dados.serieDeConversas}
            cor="var(--acento)"
            altura={110}
            descricao="Conversas recebidas a cada dia do período"
          />
        </section>

        {/* A ÚNICA SEÇÃO COM AÇÃO. É o que separa painel de papel de parede. */}
        <section className="flex flex-col gap-3 rounded-2 border border-borda bg-superficie p-4">
          <h2 className="font-display text-[13px] font-bold text-texto">Precisa de você agora</h2>

          <ItemDeAcao
            icone="conversa"
            valor={dados.semRespostaAgora}
            rotulo="esperando resposta"
            href="/inbox?estado=aguardando"
            urgente={dados.semRespostaAgora > 0}
          />
          <ItemDeAcao
            icone="alerta"
            valor={dados.foraDoPrazo}
            rotulo="passaram do prazo de primeira resposta"
            href="/inbox?prazo=estourado"
            urgente={dados.foraDoPrazo > 0}
          />

          {dados.semRespostaAgora === 0 && dados.foraDoPrazo === 0 ? (
            <p className="text-[11.5px] leading-snug text-texto-fraco">
              Ninguém está esperando. É o estado em que o painel deveria viver.
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function ItemDeAcao({
  icone,
  valor,
  rotulo,
  href,
  urgente,
}: {
  readonly icone: "conversa" | "alerta";
  readonly valor: number;
  readonly rotulo: string;
  readonly href: string;
  readonly urgente: boolean;
}) {
  if (valor === 0) return null;

  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-2 border border-borda bg-superficie-2 px-3 py-2.5 transition-colors hover:border-borda-forte"
    >
      <Icone
        nome={icone}
        aria-hidden
        className={urgente ? "text-[17px] text-perigo" : "text-[17px] text-texto-fraco"}
      />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[17px] font-bold tabular-nums leading-none text-texto">
          {formatarNumero(valor)}
        </span>
        <span className="mt-0.5 block text-[11.5px] leading-snug text-texto-suave">{rotulo}</span>
      </span>
      <span aria-hidden className="text-[13px] text-texto-fraco">
        →
      </span>
    </Link>
  );
}

/**
 * Segundos → a unidade que a pessoa pensa.
 *
 * "4380 s" é preciso e inútil. Quem lê quer "1h13" — e a escolha da unidade
 * carrega o julgamento: minutos abaixo de uma hora, horas acima, porque é aí que
 * a resposta deixa de ser rápida e vira problema.
 */
function formatarSegundos(segundos: number): string {
  if (segundos < 60) return `${Math.round(segundos)}s`;
  const minutos = Math.round(segundos / 60);
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto === 0 ? `${horas}h` : `${horas}h${String(resto).padStart(2, "0")}`;
}

/** Cenário de demonstração — some quando as queries reais entrarem. */
export const PAINEL_DE_EXEMPLO: DadosDoPainel = {
  conversasRecebidas: 1284,
  atendidas: 972,
  qualificadas: 384,
  pedidos: 87,
  semRespostaAgora: 7,
  foraDoPrazo: 3,
  medianaPrimeiraRespostaSeg: 190,
  receitaCentavos: 4_186_300,
  serieDeConversas: [
    { rotulo: "1", valor: 38 },
    { rotulo: "2", valor: 45 },
    { rotulo: "3", valor: 41 },
    { rotulo: "4", valor: 52 },
    { rotulo: "5", valor: 66 },
    { rotulo: "6", valor: 21 },
    { rotulo: "7", valor: 12 },
    { rotulo: "8", valor: 49 },
    { rotulo: "9", valor: 57 },
    { rotulo: "10", valor: 61 },
    { rotulo: "11", valor: 58 },
    { rotulo: "12", valor: 74 },
    { rotulo: "13", valor: 26 },
    { rotulo: "14", valor: 14 },
  ],
};
