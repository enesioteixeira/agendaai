"use server";

// Server Actions da tela de plano.
// Padrão do repo: sessão → escopo → Zod → runWithTenant → revalidatePath.
//
// A regra de quando a troca vale NÃO mora aqui. Ela está em `decidirTroca`
// (núcleo, sem banco) e é aplicada em `solicitarTrocaDePlano` (`@mensvra/db`).
// Estas actions só carregam sessão, escopo e borda — repetir a decisão aqui
// criaria uma segunda opinião sobre dinheiro, que é a pior coisa que uma tela
// pode ter: ela diria "agendado para 10/09" e o servidor faria outra coisa.

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { temEscopo, type SessaoPayload } from "@mensvra/core";
import {
  cancelarTrocaPendente,
  runWithTenant,
  solicitarTrocaDePlano,
  type ResultadoDaTroca,
} from "@mensvra/db";

import { lerSessao } from "@/lib/sessao";

export interface EstadoDoPlano {
  readonly erro?: string;
  readonly ok?: string;
  /** O que precisa ser reduzido antes de a troca caber. */
  readonly excessos?: readonly { recurso: string; precisaReduzir: number }[];
  readonly avisos?: readonly string[];
}

// "Dados, unidades, plano, white-label" — o escopo já previa esta tela.
const ESCOPO = "config:empresa";

async function exigir(): Promise<SessaoPayload> {
  const sessao = await lerSessao();
  if (!sessao) throw new Error("Sessão expirada — entre novamente.");
  if (!temEscopo(sessao, ESCOPO)) throw new Error(`Seu papel não tem o escopo ${ESCOPO}.`);
  return sessao;
}

function comoEstado(fn: () => Promise<EstadoDoPlano>): Promise<EstadoDoPlano> {
  return fn().catch((e) => ({ erro: e instanceof Error ? e.message : "Erro inesperado." }));
}

/** Data por extenso curta, no fuso de quem lê o painel no Brasil. */
function dataCurta(d: Date): string {
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
}

function mensagemDeSucesso(r: Extract<ResultadoDaTroca, { permitida: true }>): string {
  return r.efeito === "imediato"
    ? "Plano trocado. O novo limite já vale."
    : `Troca agendada para ${dataCurta(r.efetivaEm)}, quando o ciclo vira. Até lá nada muda.`;
}

export async function trocarDePlanoAction(entrada: { planoAlvoId: string }): Promise<EstadoDoPlano> {
  return comoEstado(async () => {
    const sessao = await exigir();

    const id = z.string().min(1).safeParse(entrada.planoAlvoId);
    if (!id.success) throw new Error("Plano inválido.");

    const r = await runWithTenant(
      { empresaId: sessao.empresaId, usuarioId: sessao.usuarioId },
      () => solicitarTrocaDePlano({ planoAlvoId: id.data }),
    );

    revalidatePath("/configuracoes/plano");

    // Recusa não é exceção: ela vem com a lista do que reduzir, e a tela mostra
    // essa lista. Transformá-la em `throw` perderia justamente a parte útil.
    if (!r.permitida) {
      return {
        erro: r.motivo,
        excessos: r.excessos.map((e) => ({ recurso: e.recurso, precisaReduzir: e.precisaReduzir })),
      };
    }

    return { ok: mensagemDeSucesso(r), avisos: r.avisos };
  });
}

export async function desistirDaTrocaAction(): Promise<EstadoDoPlano> {
  return comoEstado(async () => {
    const sessao = await exigir();

    const canceladas = await runWithTenant(
      { empresaId: sessao.empresaId, usuarioId: sessao.usuarioId },
      () => cancelarTrocaPendente(),
    );

    revalidatePath("/configuracoes/plano");

    return canceladas > 0
      ? { ok: "Troca cancelada. O plano atual continua." }
      : { erro: "Não havia troca pendente." };
  });
}
