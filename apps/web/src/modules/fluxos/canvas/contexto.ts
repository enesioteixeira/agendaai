"use client";

import { createContext, useContext } from "react";

import type { AnaliseDoGrafo } from "./conversao";

/**
 * A ANÁLISE VIVA DO GRAFO, entregue por contexto e não por `data` do nó.
 *
 * O nó precisa mostrar duas coisas que não são dele: o passo (que depende do
 * caminho desde o início) e os problemas (que dependem do grafo inteiro). Ambas
 * mudam a cada aresta ligada, em TODOS os nós ao mesmo tempo.
 *
 * Escrever isso dentro de `node.data` obrigaria a reconstruir o array de nós a
 * cada mudança — o que, além de caro, briga com o React Flow: ele é dono das
 * posições durante o arraste, e um `setNodes` vindo de fora no meio do gesto faz
 * o nó pular de volta. Já aconteceu com este canvas.
 *
 * Por contexto, o estado do canvas fica com o motor, o estado derivado fica aqui,
 * e nenhum dos dois reescreve o outro.
 */

export interface EstadoDeAnalise {
  readonly analise: AnaliseDoGrafo;
  /** Nó aceso pelo simulador, quando ele estiver rodando. */
  readonly noAceso?: string;
  /** Nós já percorridos pelo simulador. */
  readonly percorridos?: ReadonlySet<string>;
}

export const ContextoDeAnalise = createContext<EstadoDeAnalise | null>(null);

export function useAnalise(): EstadoDeAnalise | null {
  return useContext(ContextoDeAnalise);
}
