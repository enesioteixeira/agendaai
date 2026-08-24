// Teste E2E do Bloco 1 contra Postgres real (DATABASE_URL_TEST). Exercita o
// ciclo: cadastro inicial → montar sessão com escopos → login → isolamento.
// Sem a env, é pulado (no CI roda com Postgres efêmero).

import { describe, it, expect, beforeAll } from "vitest";

const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;

describe.skipIf(!url)("Bloco 1 — identidade E2E", () => {
  beforeAll(() => {
    process.env.DATABASE_URL = url;
    process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY ?? "0".repeat(64);
    process.env.SESSION_SECRET = process.env.SESSION_SECRET ?? "teste-secret";
  });

  it("cadastro cria empresa+admin+papéis; a sessão traz o catálogo inteiro; login confere senha", async () => {
    const { cadastroInicial } = await import("./onboarding");
    const { CHAVES_ESCOPO } = await import("@mensvra/core");
    const { autenticar, montarSessao } = await import("./autenticacao");

    const sufixo = Date.now();
    const r = await cadastroInicial({
      nome: "Dona do Salão",
      email: `dona-${sufixo}@teste.com`,
      senha: "senha-forte-123",
      empresaNome: "Salão Teste",
      empresaSlug: `salao-teste-${sufixo}`,
      vertical: "distribuidor_alimentos",
      unidadeNome: "Matriz",
      fusoHorario: "America/Sao_Paulo",
    });
    expect(r.empresaId).toBeTruthy();
    expect(r.papelAdminId).toBeTruthy();

    // O ADMIN RECEBE O CATÁLOGO INTEIRO — comparado contra o catálogo, não
    // contra um número escrito à mão.
    //
    // Aqui havia `toBe(24)`. O número não provava nada que o conjunto não
    // provasse melhor, e envelhecia a cada escopo novo: quem acrescentasse um
    // escopo legítimo via este e2e ficar vermelho por contagem, sem nenhuma
    // pista de que o problema era o número e não o cadastro. Comparar o
    // CONJUNTO cobre o mesmo — e cobre mais, porque pegaria 25 escopos com um
    // deles errado, que a contagem deixaria passar.
    const sessao = await montarSessao(r.usuarioId, r.empresaId);
    expect(sessao).not.toBeNull();
    expect(sessao?.escopos).toContain("config:empresa");
    expect(new Set(sessao?.escopos)).toEqual(new Set(CHAVES_ESCOPO));

    // Login com senha certa funciona; senha errada não
    const ok = await autenticar({ email: `dona-${sufixo}@teste.com`, senha: "senha-forte-123" });
    expect(ok?.vinculos[0]?.empresaId).toBe(r.empresaId);
    const errado = await autenticar({ email: `dona-${sufixo}@teste.com`, senha: "errada" });
    expect(errado).toBeNull();
  });

  it("dois cadastros geram tenants isolados (mesmo papel canônico, ids distintos)", async () => {
    const { cadastroInicial } = await import("./onboarding");
    const { prisma } = await import("../client");
    const { runWithTenant } = await import("../tenancy");

    const s = Date.now();
    const a = await cadastroInicial({
      nome: "A", email: `a-${s}@t.com`, senha: "senha-forte-123",
      empresaNome: "Empresa A", empresaSlug: `emp-a-${s}`, vertical: "distribuidor_geral",
      unidadeNome: "Matriz", fusoHorario: "America/Sao_Paulo",
    });
    const b = await cadastroInicial({
      nome: "B", email: `b-${s}@t.com`, senha: "senha-forte-123",
      empresaNome: "Empresa B", empresaSlug: `emp-b-${s}`, vertical: "outro",
      unidadeNome: "Sede", fusoHorario: "America/Sao_Paulo",
    });

    // Sob o tenant A, só se vê os papéis de A
    const papeisA = await runWithTenant({ empresaId: a.empresaId }, () => prisma.papel.findMany());
    expect(papeisA).toHaveLength(4);
    expect(papeisA.every((p) => p.empresaId === a.empresaId)).toBe(true);

    // O nome do papel muda com a vertical, e é isso que prova o isolamento aqui:
    // "Televendas" é o nome de `recepcionista` num distribuidor (tenant A) e não
    // existe no tenant B, que caiu no nome padrão.
    expect(papeisA.some((p) => p.nome === "Televendas")).toBe(true);
    const papeisB = await runWithTenant({ empresaId: b.empresaId }, () => prisma.papel.findMany());
    expect(papeisB.some((p) => p.nome === "Televendas")).toBe(false);
    expect(papeisB.some((p) => p.nome === "Atendimento")).toBe(true);
  });
});
