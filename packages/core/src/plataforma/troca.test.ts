import { describe, expect, it } from "vitest";

import { ILIMITADO } from "./limites";
import { decidirTroca, fimDoCicloVigente, type PlanoComparavel } from "./troca";

const BASIC: PlanoComparavel = {
  chave: "basic",
  nome: "Basic",
  precoMensalCentavos: 14900,
  limiteUsuarios: 3,
  limiteCanais: 1,
  limiteConversasIaMes: 500,
};
const PRO: PlanoComparavel = {
  chave: "pro",
  nome: "Pro",
  precoMensalCentavos: 39900,
  limiteUsuarios: 10,
  limiteCanais: 4,
  limiteConversasIaMes: 3000,
};
const PREMIUM: PlanoComparavel = {
  chave: "premium",
  nome: "Premium",
  precoMensalCentavos: 89900,
  limiteUsuarios: ILIMITADO,
  limiteCanais: ILIMITADO,
  limiteConversasIaMes: 15000,
};

const SEM_APERTO = { usuarios: 2, canais: 1, conversasIaNoMes: 100 };
const CICLO = { iniciadaEm: new Date("2026-03-10T12:00:00Z"), agora: new Date("2026-08-22T09:00:00Z") };

describe("fim do ciclo vigente", () => {
  it("é o próximo aniversário mensal da assinatura", () => {
    const fim = fimDoCicloVigente(new Date("2026-03-10T12:00:00Z"), new Date("2026-08-22T09:00:00Z"));
    expect(fim.toISOString()).toBe("2026-09-10T12:00:00.000Z");
  });

  it("o aniversário ainda por vir NESTE mês vale — não pula um ciclo", () => {
    const fim = fimDoCicloVigente(new Date("2026-03-10T12:00:00Z"), new Date("2026-08-02T09:00:00Z"));
    expect(fim.toISOString()).toBe("2026-08-10T12:00:00.000Z");
  });

  // Quem assinou dia 31 não tem dia 31 em fevereiro. Encurtar para o último dia
  // do mês é o comportamento certo; o que NÃO pode é o dia 31 transbordar para
  // 3 de março e cobrar o cliente por três dias que ele não teve.
  it("assinatura no dia 31 encurta para o último dia do mês curto, sem transbordar", () => {
    const fim = fimDoCicloVigente(new Date("2026-01-31T08:00:00Z"), new Date("2026-02-05T00:00:00Z"));
    expect(fim.toISOString()).toBe("2026-02-28T08:00:00.000Z");
  });

  // …e o mês seguinte volta ao dia 31: a âncora é a data da ASSINATURA, não o
  // dia encurtado do mês anterior. Ancorar no encurtado faria a cobrança
  // "andar para trás" um dia por mês até virar dia 28 para sempre.
  it("o mês seguinte volta ao dia original, sem arrastar o encurtamento", () => {
    const fim = fimDoCicloVigente(new Date("2026-01-31T08:00:00Z"), new Date("2026-03-01T00:00:00Z"));
    expect(fim.toISOString()).toBe("2026-03-31T08:00:00.000Z");
  });

  it("atravessa a virada do ano", () => {
    const fim = fimDoCicloVigente(new Date("2025-12-15T00:00:00Z"), new Date("2026-12-20T00:00:00Z"));
    expect(fim.toISOString()).toBe("2027-01-15T00:00:00.000Z");
  });
});

describe("decisão de troca de plano", () => {
  it("subir de plano vale na hora — ninguém espera para pagar mais", () => {
    const d = decidirTroca({ atual: BASIC, alvo: PRO, contagens: SEM_APERTO, ...CICLO });
    expect(d.permitida).toBe(true);
    if (!d.permitida) return;
    expect(d.sentido).toBe("upgrade");
    expect(d.efeito).toBe("imediato");
  });

  it("descer de plano vale no fim do ciclo — o mês já foi pago", () => {
    const d = decidirTroca({ atual: PRO, alvo: BASIC, contagens: SEM_APERTO, ...CICLO });
    expect(d.permitida).toBe(true);
    // Duas guardas e não um `expect`: só a segunda ESTREITA o tipo até o ramo
    // que tem `efetivaEm`. `expect(d.efeito).toBe(...)` prova o valor em
    // tempo de execução e não diz nada ao compilador — e a data é o ponto
    // deste teste.
    if (!d.permitida || d.efeito !== "fim_do_ciclo") throw new Error("esperava descida agendada");
    expect(d.sentido).toBe("downgrade");
    expect(d.efetivaEm.toISOString()).toBe("2026-09-10T12:00:00.000Z");
  });

  it("trocar para o plano que já se tem é recusado", () => {
    const d = decidirTroca({ atual: PRO, alvo: PRO, contagens: SEM_APERTO, ...CICLO });
    expect(d.permitida).toBe(false);
    if (d.permitida) return;
    expect(d.motivo).toMatch(/já é o plano/i);
  });

  // O caso que quebra a conta do cliente: descer para um plano que não cabe o
  // que ele JÁ tem. Recusar agora, dizendo o que reduzir, é honesto; aceitar e
  // aplicar no fim do ciclo derrubaria usuário e canal sem aviso.
  it("recusa a descida que não cabe o que o tenant já usa, e diz o que reduzir", () => {
    const d = decidirTroca({
      atual: PRO,
      alvo: BASIC,
      contagens: { usuarios: 7, canais: 3, conversasIaNoMes: 10 },
      ...CICLO,
    });
    expect(d.permitida).toBe(false);
    if (d.permitida) return;
    expect(d.excessos.map((e) => e.recurso).sort()).toEqual(["canais", "usuarios"]);
    const usuarios = d.excessos.find((e) => e.recurso === "usuarios")!;
    expect(usuarios).toMatchObject({ emUso: 7, limiteDoAlvo: 3, precisaReduzir: 4 });
  });

  // Preço igual não quer dizer limites iguais. Um plano lateral mais apertado
  // quebraria o tenant do mesmo jeito, então a checagem não olha o preço.
  it("checa o aperto mesmo quando o preço não cai", () => {
    const lateral: PlanoComparavel = { ...PRO, chave: "pro-lateral", limiteCanais: 1 };
    const d = decidirTroca({
      atual: PRO,
      alvo: lateral,
      contagens: { usuarios: 2, canais: 3, conversasIaNoMes: 10 },
      ...CICLO,
    });
    expect(d.permitida).toBe(false);
    if (d.permitida) return;
    expect(d.excessos.map((e) => e.recurso)).toEqual(["canais"]);
  });

  it("limite ilimitado no alvo nunca aperta", () => {
    const d = decidirTroca({
      atual: BASIC,
      alvo: PREMIUM,
      contagens: { usuarios: 900, canais: 40, conversasIaNoMes: 1 },
      ...CICLO,
    });
    expect(d.permitida).toBe(true);
  });

  // Conversa de IA é consumo do mês, não acervo: ela zera na virada, e o
  // downgrade só vale depois dela. Bloquear seria errado — avisar é o certo.
  it("consumo de IA acima do limite do alvo avisa, mas não bloqueia", () => {
    const d = decidirTroca({
      atual: PRO,
      alvo: BASIC,
      contagens: { usuarios: 2, canais: 1, conversasIaNoMes: 1200 },
      ...CICLO,
    });
    expect(d.permitida).toBe(true);
    if (!d.permitida) return;
    expect(d.avisos.join(" ")).toMatch(/500/);
  });

  it("sem aperto e sem excesso, a descida não inventa aviso", () => {
    const d = decidirTroca({ atual: PRO, alvo: BASIC, contagens: SEM_APERTO, ...CICLO });
    expect(d.permitida).toBe(true);
    if (!d.permitida) return;
    expect(d.avisos).toEqual([]);
  });
});
