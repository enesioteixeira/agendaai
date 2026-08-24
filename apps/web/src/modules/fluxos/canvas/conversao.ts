import type { Edge, Node } from "@xyflow/react";

import {
  medirPassos,
  validarGrafo,
  type ArestaDeFluxo,
  type ConfigDoNo,
  type GrafoDeFluxo,
  type ProblemaDeFluxo,
  type TipoNo,
} from "@mensvra/core/fluxo";
import { FAMILIA_DO_NO } from "@mensvra/core/fluxo";

import { VAR_DA_FAMILIA, type DadosDoNo } from "./tipos";

/**
 * A TRADUÇÃO ENTRE O DOMÍNIO E O MOTOR, nos dois sentidos.
 *
 * O grafo do domínio (`GrafoDeFluxo`) é o que se valida, se mede, se grava e se
 * executa. O grafo do React Flow é um detalhe da tela. Manter os dois separados
 * e converter numa fronteira só é o que permite validar e medir sem que uma
 * linha do `@mensvra/core` saiba que existe um canvas — e é o que deixa trocar o
 * motor de canvas mexendo em dois arquivos.
 */

export const TIPO_DE_NO_RF = "mensvra";

/** Estado derivado que o canvas mostra: problemas por nó e passo por nó. */
export interface AnaliseDoGrafo {
  readonly problemas: readonly ProblemaDeFluxo[];
  readonly medida: ReturnType<typeof medirPassos>;
}

export function analisar(grafo: GrafoDeFluxo): AnaliseDoGrafo {
  return { problemas: validarGrafo(grafo), medida: medirPassos(grafo) };
}

export function paraReactFlow(
  grafo: GrafoDeFluxo,
  analise: AnaliseDoGrafo,
): { readonly nodes: Node[]; readonly edges: Edge[] } {
  const problemasPorNo = new Map<string, ProblemaDeFluxo[]>();
  for (const p of analise.problemas) {
    if (!p.chaveDoNo) continue;
    (problemasPorNo.get(p.chaveDoNo) ?? problemasPorNo.set(p.chaveDoNo, []).get(p.chaveDoNo)!).push(p);
  }

  const nodes: Node[] = grafo.nos.map((n) => ({
    id: n.chave,
    type: TIPO_DE_NO_RF,
    position: { x: n.x, y: n.y },
    data: {
      chave: n.chave,
      config: n.config,
      passo: analise.medida.porNo.get(n.chave),
      problemas: problemasPorNo.get(n.chave),
    } satisfies DadosDoNo,
  }));

  const edges: Edge[] = grafo.arestas.map((a, i) => {
    const corDaOrigem =
      VAR_DA_FAMILIA[FAMILIA_DO_NO[grafo.nos.find((n) => n.chave === a.de)?.config.tipo ?? "mensagem"]];

    return {
      id: idDaAresta(a, i),
      source: a.de,
      target: a.para,
      sourceHandle: a.saida ?? null,
      // A aresta padrão é tracejada e apagada; a condicional é cheia e colorida.
      // O olho precisa separar "o caminho normal" de "o desvio com regra" antes
      // de ler qualquer rótulo — e num fluxo grande ninguém lê os rótulos todos.
      animated: false,
      style: {
        stroke: a.ehPadrao ? "var(--borda-forte)" : corDaOrigem,
        strokeWidth: a.ehPadrao ? 1.5 : 2,
        strokeDasharray: a.ehPadrao ? "5 4" : undefined,
      },
      label: rotuloDaAresta(a),
      labelShowBg: true,
      labelBgPadding: [6, 3] as [number, number],
      labelBgBorderRadius: 999,
      labelStyle: {
        fill: a.ehPadrao ? "var(--texto-fraco)" : corDaOrigem,
        fontSize: 10,
        fontFamily: "var(--fonte-dado)",
      },
      labelBgStyle: { fill: "var(--superficie)", stroke: "var(--borda)" },
      data: { aresta: a },
    };
  });

  return { nodes, edges };
}

function idDaAresta(a: ArestaDeFluxo, i: number): string {
  return `${a.de}->${a.para}#${a.saida ?? ""}#${i}`;
}

/**
 * O rótulo desenhado sobre a seta.
 *
 * Prefere o rótulo escrito à mão; senão resume a condição. "opcao = 2" cabe
 * numa seta e diz tudo; a condição inteira em JSON não caberia e ninguém leria.
 */
function rotuloDaAresta(a: ArestaDeFluxo): string | undefined {
  if (a.rotulo) return a.rotulo;
  if (a.ehPadrao) return "senão";
  if (a.condicoes.length === 0) return undefined;
  const [primeira] = a.condicoes;
  if (!primeira) return undefined;
  const sinal = SINAL_DO_OPERADOR[primeira.operador];
  const resumo =
    primeira.operador === "existe" || primeira.operador === "naoExiste"
      ? `${sinal} ${primeira.campo}`
      : `${primeira.campo} ${sinal} ${formatarValor(primeira.valor)}`;
  return a.condicoes.length > 1 ? `${resumo} +${a.condicoes.length - 1}` : resumo;
}

const SINAL_DO_OPERADOR = {
  igual: "=",
  diferente: "≠",
  contem: "contém",
  em: "∈",
  maiorQue: ">",
  menorQue: "<",
  existe: "tem",
  naoExiste: "não tem",
} as const;

function formatarValor(v: unknown): string {
  if (Array.isArray(v)) return `[${v.slice(0, 2).join(", ")}${v.length > 2 ? "…" : ""}]`;
  const s = String(v ?? "");
  return s.length > 14 ? `${s.slice(0, 13)}…` : s;
}

/** A volta: o que está no canvas vira o grafo que se grava e se valida. */
export function paraGrafo(nodes: readonly Node[], edges: readonly Edge[]): GrafoDeFluxo {
  return {
    nos: nodes.map((n) => {
      const d = n.data as DadosDoNo;
      return {
        chave: d.chave,
        config: d.config,
        // Arredondado: a grade é de 8px, e gravar 143,7 no banco só produziria
        // diferença de diff entre dois desenhos visualmente idênticos.
        x: Math.round(n.position.x),
        y: Math.round(n.position.y),
      };
    }),
    arestas: edges.map((e, i) => {
      const guardada = (e.data as { aresta?: ArestaDeFluxo } | undefined)?.aresta;
      return (
        guardada ?? {
          de: e.source,
          para: e.target,
          ordem: i,
          ehPadrao: true,
          logica: "e" as const,
          condicoes: [],
        }
      );
    }),
  };
}

/** Um nó novo, no tipo pedido, com a configuração mínima que já valida. */
export function configPadrao(tipo: TipoNo): ConfigDoNo {
  switch (tipo) {
    case "inicio":
      return { tipo, canais: [], palavrasChave: [], soForaDoHorario: false };
    case "mensagem":
      return { tipo, texto: "Escreva aqui o que o cliente vai ler." };
    case "pergunta":
      return {
        tipo,
        texto: "O que você gostaria de saber?",
        variavel: "resposta",
        opcoes: [],
        validacao: "texto_livre",
        maxTentativas: 2,
      };
    case "condicao":
      return { tipo };
    case "acao":
      return { tipo, acao: "marcar_etiqueta", parametros: {} };
    case "agente":
      return {
        tipo,
        origem: "inline",
        rotulo: "Novo agente",
        persona:
          "Você atende os clientes desta empresa. Responda de forma simples e direta, e chame um atendente humano quando não tiver certeza.",
        provedor: "anthropic",
        toolsHabilitadas: [],
        basesVinculadas: [],
        maxFalhas: 2,
      };
    case "humano":
      return { tipo };
    case "cobrar":
      return { tipo, descricao: "Pedido", valorCentavos: 0 };
    case "fim":
      return { tipo };
  }
}

/** Chave nova que não colide com nenhuma existente. */
export function proximaChave(existentes: Iterable<string>, tipo: TipoNo): string {
  const usadas = new Set(existentes);
  for (let i = 1; ; i += 1) {
    const c = `${tipo}_${i}`;
    if (!usadas.has(c)) return c;
  }
}
