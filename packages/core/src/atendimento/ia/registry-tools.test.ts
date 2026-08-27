import { describe, expect, it } from "vitest";

import {
  MODELOS_HOMOLOGADOS,
  REGISTRY_DE_TOOLS,
  ehToolConhecida,
  filtrarToolsConhecidas,
  modelosDoProvedor,
} from "./registry-tools";

describe("registry de tools", () => {
  it("não tem nome repetido — nome é a chave gravada em toolsHabilitadas", () => {
    const nomes = REGISTRY_DE_TOOLS.map((t) => t.nome);
    expect(new Set(nomes).size).toBe(nomes.length);
  });

  it("toda tool declara o que faz, em português e em uma frase", () => {
    for (const t of REGISTRY_DE_TOOLS) {
      expect(t.descricao.length, t.nome).toBeGreaterThan(20);
      expect(t.rotulo.length, t.nome).toBeGreaterThan(3);
    }
  });

  it("tool de escrita existe e está marcada — é ela que passa por PropostaAcao", () => {
    const escrita = REGISTRY_DE_TOOLS.filter((t) => t.natureza === "escrita");
    expect(escrita.length).toBeGreaterThan(0);
    // A regra 10 vale para toda escrita disparada por IA; se uma tool de escrita
    // aparecer sem exigir nada, é sinal de que alguém esqueceu a dependência.
    for (const t of escrita) expect(t.exige, t.nome).toBeDefined();
  });

  it("reconhece o que existe e recusa o que não existe", () => {
    expect(ehToolConhecida("buscarCatalogo")).toBe(true);
    expect(ehToolConhecida("apagarBancoDeDados")).toBe(false);
  });

  it("filtra o desconhecido em silêncio, sem estourar", () => {
    // Tool removida numa versão nova não pode tornar o agente antigo inabrível:
    // o tenant não consegue consertar o que não vê.
    const r = filtrarToolsConhecidas(["buscarCatalogo", "toolQueSumiu", 42, null]);
    expect(r).toEqual(["buscarCatalogo"]);
  });

  it("todo modelo homologado pertence a um provedor com adapter", () => {
    const provedores = new Set(MODELOS_HOMOLOGADOS.map((m) => m.provedor));
    expect([...provedores].sort()).toEqual(["anthropic", "gemini", "grok", "openai"]);
  });

  it("cada provedor oferece pelo menos um modelo", () => {
    for (const p of ["anthropic", "gemini", "openai", "grok"] as const) {
      expect(modelosDoProvedor(p).length, p).toBeGreaterThan(0);
    }
  });
});
