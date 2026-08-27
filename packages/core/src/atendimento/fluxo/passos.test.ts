import { describe, expect, it } from "vitest";

import { medirPassos } from "./passos";
import type { ArestaDeFluxo, GrafoDeFluxo, NoDeFluxo } from "./schemas";

function no(chave: string, config: NoDeFluxo["config"]): NoDeFluxo {
  return { chave, config, x: 0, y: 0 };
}
function aresta(de: string, para: string): ArestaDeFluxo {
  return { de, para, ordem: 0, ehPadrao: true, logica: "e", condicoes: [] };
}

const inicio = no("i", {
  tipo: "inicio",
  canais: [],
  palavrasChave: [],
  soForaDoHorario: false,
});
const msg = (k: string) => no(k, { tipo: "mensagem", texto: "oi" });
const perg = (k: string) =>
  no(k, {
    tipo: "pergunta",
    texto: "?",
    variavel: "v",
    opcoes: [],
    validacao: "texto_livre" as const,
    maxTentativas: 2,
  });

describe("medirPassos", () => {
  it("nós invisíveis ao cliente não gastam passo", () => {
    // início → condição → ação → mensagem. O cliente vive UM turno: a mensagem.
    // Contar saltos daria 3 e faria o desenhista "otimizar" removendo a
    // condição, que não é o que o cliente sente.
    const g: GrafoDeFluxo = {
      nos: [
        inicio,
        no("c", { tipo: "condicao" }),
        no("a", { tipo: "acao", acao: "marcar_etiqueta", parametros: {} }),
        msg("m"),
      ],
      arestas: [aresta("i", "c"), aresta("c", "a"), aresta("a", "m")],
    };
    const r = medirPassos(g);
    expect(r.porNo.get("c")).toBe(0);
    expect(r.porNo.get("a")).toBe(0);
    expect(r.porNo.get("m")).toBe(1);
    expect(r.maisDistante).toBe(1);
  });

  it("mede o caminho até o atendente e até o pedido separadamente", () => {
    const g: GrafoDeFluxo = {
      nos: [
        inicio,
        perg("p1"),
        no("h", { tipo: "humano" }),
        perg("p2"),
        perg("p3"),
        no("cob", { tipo: "cobrar", descricao: "Pedido", valorCentavos: 1000 }),
      ],
      arestas: [
        aresta("i", "p1"),
        aresta("p1", "h"),
        aresta("p1", "p2"),
        aresta("p2", "p3"),
        aresta("p3", "cob"),
      ],
    };
    const r = medirPassos(g);
    expect(r.ateHumano).toBe(1); // p1 custa 1; o handoff em si não custa
    expect(r.atePedido).toBe(4); // p1 + p2 + p3 + cobrar
  });

  it("acha o caminho MAIS CURTO quando há dois, mesmo que o longo venha antes", () => {
    // Um atalho de peso zero atravessando o meio. Uma BFS ingênua que
    // enfileirasse tudo no fim marcaria "d" com a distância do caminho longo.
    const g: GrafoDeFluxo = {
      nos: [inicio, msg("a"), msg("b"), msg("c"), no("atalho", { tipo: "condicao" }), msg("d")],
      arestas: [
        aresta("i", "a"),
        aresta("a", "b"),
        aresta("b", "c"),
        aresta("c", "d"),
        aresta("a", "atalho"),
        aresta("atalho", "d"),
      ],
    };
    const r = medirPassos(g);
    // Pelo caminho longo "d" estaria a 4; pelo atalho, a 2.
    expect(r.porNo.get("d")).toBe(2);
  });

  it("ciclo não trava a medição", () => {
    const g: GrafoDeFluxo = {
      nos: [inicio, perg("p"), no("c", { tipo: "condicao" })],
      arestas: [aresta("i", "p"), aresta("p", "c"), aresta("c", "p")],
    };
    const r = medirPassos(g);
    expect(r.porNo.get("p")).toBe(1);
    expect(r.maisDistante).toBe(1);
  });

  it("não mede nó inalcançável", () => {
    const g: GrafoDeFluxo = {
      nos: [inicio, msg("m"), msg("orfao")],
      arestas: [aresta("i", "m")],
    };
    expect(medirPassos(g).porNo.has("orfao")).toBe(false);
  });

  it("fluxo sem início devolve medida vazia em vez de estourar", () => {
    const r = medirPassos({ nos: [msg("m")], arestas: [] });
    expect(r.porNo.size).toBe(0);
    expect(r.maisDistante).toBe(0);
    expect(r.ateHumano).toBeUndefined();
  });

  it("sem nó de cobrança, o caminho até o pedido é indefinido — não zero", () => {
    // Zero diria "o pedido está a zero passos", que é o oposto da verdade.
    const g: GrafoDeFluxo = { nos: [inicio, msg("m")], arestas: [aresta("i", "m")] };
    expect(medirPassos(g).atePedido).toBeUndefined();
  });
});
