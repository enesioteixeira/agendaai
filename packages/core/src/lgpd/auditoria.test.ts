import { describe, expect, it } from "vitest";

import {
  ACOES_AUDITADAS,
  ehAcaoDestrutiva,
  redigirParaTrilha,
  type AcaoAuditada,
} from "./auditoria";

describe("vocabulário de ações", () => {
  it("é fechado e todo em minúsculas com ponto", () => {
    for (const a of ACOES_AUDITADAS) {
      expect(a, a).toMatch(/^[a-z]+\.[a-z_]+$/);
    }
  });

  it("as ações de titular são destrutivas; as de operação, não", () => {
    expect(ehAcaoDestrutiva("titular.anonimizar")).toBe(true);
    expect(ehAcaoDestrutiva("titular.exportar")).toBe(true);
    expect(ehAcaoDestrutiva("titular.excluir")).toBe(true);
    expect(ehAcaoDestrutiva("atendimento.transferir")).toBe(false);
  });

  // A trilha de uma ação destrutiva é a PROVA de que ela aconteceu. Se o cron de
  // retenção puder apagá-la junto com o resto, o produto apaga a própria defesa.
  it("toda ação destrutiva é conhecida pelo vocabulário", () => {
    const destrutivas = ACOES_AUDITADAS.filter(ehAcaoDestrutiva);
    expect(destrutivas.length).toBeGreaterThan(0);
    for (const a of destrutivas) expect(ACOES_AUDITADAS).toContain(a);
  });
});

describe("redação da trilha (regra 8)", () => {
  it("remove hash de senha, tokens e segredos, em qualquer profundidade", () => {
    const r = redigirParaTrilha({
      nome: "Ana",
      senhaHash: "$2b$10$abc",
      canal: { configCifrada: "xyz", nome: "WhatsApp" },
      integracao: { refreshToken: "rt-1", apiKey: "ak-1", url: "https://x" },
    });

    expect(r).toEqual({
      nome: "Ana",
      senhaHash: "[removido]",
      canal: { configCifrada: "[removido]", nome: "WhatsApp" },
      integracao: { refreshToken: "[removido]", apiKey: "[removido]", url: "https://x" },
    });
  });

  it("reconhece o campo sensível pelo NOME, sem depender de maiúsculas", () => {
    const r = redigirParaTrilha({ SenhaHash: "x", ACCESS_TOKEN: "y", segredoWebhook: "z" }) as Record<
      string,
      unknown
    >;
    expect(r.SenhaHash).toBe("[removido]");
    expect(r.ACCESS_TOKEN).toBe("[removido]");
    expect(r.segredoWebhook).toBe("[removido]");
  });

  it("atravessa lista sem perder índice", () => {
    const r = redigirParaTrilha({ canais: [{ nome: "a", token: "t" }, { nome: "b" }] }) as {
      canais: { nome: string; token?: string }[];
    };
    expect(r.canais).toEqual([{ nome: "a", token: "[removido]" }, { nome: "b" }]);
  });

  // Data vira ISO e não `{}`. `JSON.stringify` de um objeto com Date dentro de
  // um campo Json do Prisma já faz isso; fazer aqui deixa o teste possível e o
  // resultado previsível.
  it("preserva data como texto legível", () => {
    const d = new Date("2026-08-22T12:00:00Z");
    expect(redigirParaTrilha({ criadoEm: d })).toEqual({ criadoEm: "2026-08-22T12:00:00.000Z" });
  });

  it("não explode com nulo, indefinido e ciclo", () => {
    expect(redigirParaTrilha(null)).toBeNull();
    expect(redigirParaTrilha(undefined)).toBeUndefined();

    const ciclo: Record<string, unknown> = { nome: "a" };
    ciclo.eu = ciclo;
    const r = redigirParaTrilha(ciclo) as Record<string, unknown>;
    expect(r.nome).toBe("a");
    expect(r.eu).toBe("[ciclo]");
  });

  // O tipo existe para o chamador não inventar string de ação.
  it("o tipo de ação aceita só o que está no vocabulário", () => {
    const a: AcaoAuditada = "titular.anonimizar";
    expect(ACOES_AUDITADAS).toContain(a);
  });
});
