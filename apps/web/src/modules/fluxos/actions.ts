"use server";

// Server Actions do construtor de fluxo.
// Padrão do repo: sessão → escopo → Zod → runWithTenant → revalidatePath.
//
// A regra que governa este módulo é a mesma do estúdio de agentes, e por isso o
// desenho é gêmeo: PUBLICAR É CONGELAR. O que se edita é sempre um RASCUNHO;
// publicar cria a versão que as conversas NOVAS vão usar, e as que já estão em
// andamento terminam na versão em que começaram (`Conversa.fluxoVersaoId`).
// Editar um fluxo publicado enquanto ele atende trocaria o roteiro no meio da
// conversa — o bug clássico de builder de chatbot que este produto recusa ter.

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { grafoSchema, podePublicar, validarGrafo, type GrafoDeFluxo } from "@mensvra/core/fluxo";
import { temEscopo, type SessaoPayload } from "@mensvra/core";
import { criarFluxo, gravarGrafo, publicarVersao, runWithTenant } from "@mensvra/db";

import { lerSessao } from "@/lib/sessao";

export interface EstadoFluxo {
  erro?: string;
  ok?: boolean;
  /** Preenchido quando a publicação foi recusada pelo validador. */
  problemas?: readonly string[];
}

// Mesmo escopo do estúdio de agentes: desenhar o fluxo e configurar o agente são
// a mesma decisão — "como o atendimento automático se comporta". Inventar um
// escopo separado antes de existir demanda por separá-los só criaria papel novo
// para o tenant administrar sem ganho.
const ESCOPO = "config:canais";

async function exigir(): Promise<SessaoPayload> {
  const sessao = await lerSessao();
  if (!sessao) throw new Error("Sessão expirada — entre novamente.");
  if (!temEscopo(sessao, ESCOPO)) throw new Error(`Seu papel não tem o escopo ${ESCOPO}.`);
  return sessao;
}

function comoEstado(fn: () => Promise<EstadoFluxo | void>): Promise<EstadoFluxo> {
  return fn()
    .then((r) => r ?? ({ ok: true } as EstadoFluxo))
    .catch((e) => ({ erro: e instanceof Error ? e.message : "Erro inesperado." }));
}

/**
 * GRAVA O GRAFO INTEIRO DA VERSÃO, apagando e recriando nós e arestas.
 *
 * Por que substituição total e não diferencial: o editor manda o desenho
 * completo, as chaves de nó são estáveis dentro da versão, e a versão em edição
 * é sempre um rascunho — não há conversa lendo estes nós enquanto se grava.
 * Um merge incremental teria de reconciliar remoção de nó com aresta pendurada,
 * que é exatamente a classe de bug que a substituição elimina de graça.
 *
 * Tudo numa transação: metade dos nós gravados com as arestas do desenho antigo
 * seria um fluxo que não corresponde a desenho nenhum.
 */
export async function salvarGrafoAction(entrada: {
  versaoId: string;
  grafo: unknown;
}): Promise<EstadoFluxo> {
  return comoEstado(async () => {
    const sessao = await exigir();

    const id = z.string().min(1).safeParse(entrada.versaoId);
    if (!id.success) throw new Error("Versão inválida.");

    // Zod na borda (regra 14): o grafo chega do cliente e não é confiável.
    const p = grafoSchema.safeParse(entrada.grafo);
    if (!p.success) {
      throw new Error("O desenho tem configuração inválida e não foi gravado.");
    }

    // A gravação — inclusive a tradução chave↔id e a recusa de versão
    // publicada — mora em `@mensvra/db`, com e2e contra Postgres em cima. Aqui
    // ficam só sessão, escopo e validação de borda.
    await runWithTenant({ empresaId: sessao.empresaId, usuarioId: sessao.usuarioId }, () =>
      gravarGrafo(id.data, p.data),
    );

    revalidatePath("/fluxos");
  });
}

const criarSchema = z.object({ nome: z.string().min(2).max(60) });

/** Cria o fluxo já com a versão 1 em rascunho e o nó de início dentro dela. */
export async function criarFluxoAction(
  _prev: EstadoFluxo,
  formData: FormData,
): Promise<EstadoFluxo> {
  return comoEstado(async () => {
    const sessao = await exigir();
    const p = criarSchema.safeParse({ nome: formData.get("nome") });
    if (!p.success) throw new Error("O nome precisa ter de 2 a 60 caracteres.");

    await runWithTenant({ empresaId: sessao.empresaId, usuarioId: sessao.usuarioId }, () =>
      criarFluxo(p.data.nome),
    );

    revalidatePath("/fluxos");
  });
}

/**
 * PUBLICA — e congela.
 *
 * Valida com o MESMO `validarGrafo` que desenha a faixa no editor. Não há
 * segunda opinião sobre o que é publicável: se houvesse, a tela diria "pronto
 * para publicar" e o servidor recusaria, que é a pior combinação possível.
 *
 * Grava antes de publicar porque publicar um desenho diferente do que está na
 * tela seria a surpresa mais cara possível. O congelamento e a cópia para o
 * rascunho seguinte moram em `@mensvra/db`.
 */
export async function publicarVersaoAction(entrada: {
  versaoId: string;
  grafo: unknown;
}): Promise<EstadoFluxo> {
  return comoEstado(async () => {
    const sessao = await exigir();

    const p = grafoSchema.safeParse(entrada.grafo);
    if (!p.success) throw new Error("O desenho tem configuração inválida.");
    const grafo: GrafoDeFluxo = p.data;

    if (!podePublicar(grafo)) {
      return {
        erro: "O fluxo tem erros que impedem a publicação.",
        problemas: validarGrafo(grafo)
          .filter((x) => x.gravidade === "erro")
          .map((x) => x.mensagem),
      };
    }

    const gravado = await salvarGrafoAction(entrada);
    if (gravado.erro) throw new Error(gravado.erro);

    await runWithTenant({ empresaId: sessao.empresaId, usuarioId: sessao.usuarioId }, () =>
      publicarVersao(entrada.versaoId),
    );

    revalidatePath("/fluxos");
  });
}
