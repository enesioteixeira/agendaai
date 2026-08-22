// E2E da troca de plano contra Postgres real.
//
// O que estes casos prendem: a assimetria entre subir e descer é uma regra de
// DINHEIRO, e errar nela cobra do cliente o que ele não contratou. Subir tem de
// valer na hora (a assinatura já aponta para o novo plano); descer tem de NÃO
// valer agora (a assinatura fica intacta até a virada). Um bug que troque os
// dois lados passa despercebido em teste de unidade e aparece na fatura.
//
// O caso do varredor existe porque pedido pendente que ninguém aplica é pior
// que pedido recusado: o cliente lê "vale a partir de 10/09" na tela, a data
// passa, e ele segue pagando o plano caro sem nada na tela indicar o problema.

import { describe, expect, it, beforeAll } from "vitest";

const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;

interface Cenario {
  empresaId: string;
  assinaturaId: string;
  basicId: string;
  proId: string;
  /** Plano negociado, fora da vitrine — o "Fundador" do seed. */
  reservadoId: string;
  usuarioId: string;
}

/** Um tenant no Pro, com catálogo de dois planos e uma assinatura em curso. */
async function montarCenario(
  sufixo: string,
  opcoes: { usuarios?: number; canais?: number } = {},
): Promise<Cenario> {
  const { prismaSemTenant } = await import("../unsafe");

  const empresa = await prismaSemTenant.empresa.create({
    data: { slug: `plano-${sufixo}`, nome: `Plano ${sufixo}`, vertical: "distribuidor_alimentos" },
  });

  const basic = await prismaSemTenant.planoLicenca.create({
    data: {
      chave: `basic-${sufixo}`,
      nome: "Basic",
      precoMensalCentavos: 14900,
      limiteUsuarios: 3,
      limiteCanais: 1,
      limiteConversasIaMes: 500,
      ordem: 1,
    },
  });
  const pro = await prismaSemTenant.planoLicenca.create({
    data: {
      chave: `pro-${sufixo}`,
      nome: "Pro",
      precoMensalCentavos: 39900,
      limiteUsuarios: 10,
      limiteCanais: 4,
      limiteConversasIaMes: 3000,
      ordem: 2,
    },
  });

  const reservado = await prismaSemTenant.planoLicenca.create({
    data: {
      chave: `reservado-${sufixo}`,
      nome: "Fundador",
      precoMensalCentavos: 39900,
      limiteUsuarios: 10,
      limiteCanais: 4,
      limiteConversasIaMes: 3000,
      ordem: 3,
      publico: false,
    },
  });

  const assinatura = await prismaSemTenant.assinaturaPlataforma.create({
    data: {
      empresaId: empresa.id,
      planoId: pro.id,
      status: "ativa",
      iniciadaEm: new Date("2026-03-10T12:00:00Z"),
    },
  });

  const papel = await prismaSemTenant.papel.create({
    data: { empresaId: empresa.id, nome: "Dono", sistema: true },
  });

  let usuarioId = "";
  for (let i = 0; i < (opcoes.usuarios ?? 1); i++) {
    const u = await prismaSemTenant.usuario.create({
      data: { email: `dono-${sufixo}-${i}@exemplo.com`, nome: `Dono ${i}`, senhaHash: "x" },
    });
    if (i === 0) usuarioId = u.id;
    await prismaSemTenant.vinculoUsuarioEmpresa.create({
      data: { empresaId: empresa.id, usuarioId: u.id, papelId: papel.id },
    });
  }

  for (let i = 0; i < (opcoes.canais ?? 0); i++) {
    await prismaSemTenant.canal.create({
      data: { empresaId: empresa.id, tipo: "whatsapp_oficial", nome: `Canal ${i}` },
    });
  }

  return {
    empresaId: empresa.id,
    assinaturaId: assinatura.id,
    basicId: basic.id,
    proId: pro.id,
    reservadoId: reservado.id,
    usuarioId,
  };
}

describe.skipIf(!url)("troca de plano — persistência", () => {
  beforeAll(() => {
    process.env.DATABASE_URL = url;
  });

  it("o resumo traz plano, uso, contagens e nenhuma troca pendente", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { resumoDoPlano } = await import("./planos");
    const c = await montarCenario(`resumo-${Date.now()}`, { usuarios: 2, canais: 3 });

    const r = await runWithTenant({ empresaId: c.empresaId }, () => resumoDoPlano());

    expect(r).not.toBeNull();
    expect(r!.plano.nome).toBe("Pro");
    expect(r!.contagens).toMatchObject({ usuarios: 2, canais: 3 });
    expect(r!.uso.conversasIa).toBe(0);
    expect(r!.trocaPendente).toBeNull();
  });

  it("subir de plano vale na hora: a assinatura já aponta para o novo", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { solicitarTrocaDePlano } = await import("./planos");
    const c = await montarCenario(`sobe-${Date.now()}`);

    // Começa no Basic para haver para onde subir.
    await prismaSemTenant.assinaturaPlataforma.update({
      where: { id: c.assinaturaId },
      data: { planoId: c.basicId },
    });

    const r = await runWithTenant({ empresaId: c.empresaId, usuarioId: c.usuarioId }, () =>
      solicitarTrocaDePlano({ planoAlvoId: c.proId }),
    );

    expect(r.permitida).toBe(true);
    if (!r.permitida) return;
    expect(r.sentido).toBe("upgrade");
    expect(r.efeito).toBe("imediato");

    const assinatura = await prismaSemTenant.assinaturaPlataforma.findFirstOrThrow({
      where: { id: c.assinaturaId },
    });
    expect(assinatura.planoId).toBe(c.proId);

    // A linha fica gravada como JÁ aplicada — é o histórico que responde
    // "por que a fatura mudou?", pergunta que todo cliente faz.
    const troca = await prismaSemTenant.trocaDePlano.findFirstOrThrow({
      where: { empresaId: c.empresaId },
    });
    expect(troca.status).toBe("aplicada");
    expect(troca.aplicadaEm).not.toBeNull();
    expect(troca.solicitadaPorUsuarioId).toBe(c.usuarioId);
  });

  it("descer de plano NÃO muda a assinatura agora — fica pendente para a virada", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { solicitarTrocaDePlano, resumoDoPlano } = await import("./planos");
    const c = await montarCenario(`desce-${Date.now()}`);

    const r = await runWithTenant({ empresaId: c.empresaId, usuarioId: c.usuarioId }, () =>
      solicitarTrocaDePlano({ planoAlvoId: c.basicId, agora: new Date("2026-08-22T09:00:00Z") }),
    );

    expect(r.permitida).toBe(true);
    if (!r.permitida) return;
    expect(r.sentido).toBe("downgrade");
    expect(r.efetivaEm!.toISOString()).toBe("2026-09-10T12:00:00.000Z");

    // O que o cliente paga HOJE não muda. Este é o ponto do teste.
    const assinatura = await prismaSemTenant.assinaturaPlataforma.findFirstOrThrow({
      where: { id: c.assinaturaId },
    });
    expect(assinatura.planoId).toBe(c.proId);

    const resumo = await runWithTenant({ empresaId: c.empresaId }, () => resumoDoPlano());
    expect(resumo!.trocaPendente).not.toBeNull();
    expect(resumo!.trocaPendente!.planoAlvoNome).toBe("Basic");
  });

  it("descida que não cabe no uso atual é recusada, e nada é gravado", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { solicitarTrocaDePlano } = await import("./planos");
    const c = await montarCenario(`aperta-${Date.now()}`, { usuarios: 5, canais: 3 });

    const r = await runWithTenant({ empresaId: c.empresaId, usuarioId: c.usuarioId }, () =>
      solicitarTrocaDePlano({ planoAlvoId: c.basicId }),
    );

    expect(r.permitida).toBe(false);
    if (r.permitida) return;
    expect(r.excessos.map((e) => e.recurso).sort()).toEqual(["canais", "usuarios"]);

    // Recusa não deixa rastro de pedido: o cliente não pode ver na tela uma
    // troca marcada para a virada que nunca foi aceita.
    expect(await prismaSemTenant.trocaDePlano.count({ where: { empresaId: c.empresaId } })).toBe(0);
  });

  it("pedir outra troca cancela a pendente — não se acumulam duas", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { solicitarTrocaDePlano } = await import("./planos");
    const c = await montarCenario(`troca2-${Date.now()}`);

    await runWithTenant({ empresaId: c.empresaId, usuarioId: c.usuarioId }, async () => {
      await solicitarTrocaDePlano({ planoAlvoId: c.basicId });
      await solicitarTrocaDePlano({ planoAlvoId: c.basicId });
    });

    const pendentes = await prismaSemTenant.trocaDePlano.count({
      where: { empresaId: c.empresaId, status: "pendente" },
    });
    const canceladas = await prismaSemTenant.trocaDePlano.count({
      where: { empresaId: c.empresaId, status: "cancelada" },
    });
    expect(pendentes).toBe(1);
    expect(canceladas).toBe(1);
  });

  it("desistir da troca pendente deixa o tenant no plano que ele já tinha", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { solicitarTrocaDePlano, cancelarTrocaPendente, resumoDoPlano } = await import("./planos");
    const c = await montarCenario(`desiste-${Date.now()}`);

    const resumo = await runWithTenant(
      { empresaId: c.empresaId, usuarioId: c.usuarioId },
      async () => {
        await solicitarTrocaDePlano({ planoAlvoId: c.basicId });
        await cancelarTrocaPendente();
        return resumoDoPlano();
      },
    );

    expect(resumo!.trocaPendente).toBeNull();
    expect(resumo!.plano.nome).toBe("Pro");
    expect(
      await prismaSemTenant.trocaDePlano.count({
        where: { empresaId: c.empresaId, status: "cancelada" },
      }),
    ).toBe(1);
  });

  it("o varredor aplica a pendente vencida e não toca na que ainda não venceu", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { solicitarTrocaDePlano, aplicarTrocasVencidas } = await import("./planos");

    const s = Date.now();
    const vencida = await montarCenario(`vence-${s}`);
    const cedo = await montarCenario(`cedo-${s}`);

    for (const c of [vencida, cedo]) {
      await runWithTenant({ empresaId: c.empresaId, usuarioId: c.usuarioId }, () =>
        solicitarTrocaDePlano({ planoAlvoId: c.basicId, agora: new Date("2026-08-22T09:00:00Z") }),
      );
    }

    // Ambas vencem em 2026-09-10T12:00Z. Uma passada ANTES disso não pode
    // aplicar nenhuma das duas.
    await aplicarTrocasVencidas(new Date("2026-09-01T00:00:00Z"));
    const aindaNoPro = await prismaSemTenant.assinaturaPlataforma.findFirstOrThrow({
      where: { id: cedo.assinaturaId },
    });
    expect(aindaNoPro.planoId).toBe(cedo.proId);

    // Depois do vencimento, sim.
    const aplicadas = await aplicarTrocasVencidas(new Date("2026-09-10T12:01:00Z"));
    expect(aplicadas).toBeGreaterThanOrEqual(2);

    const depois = await prismaSemTenant.assinaturaPlataforma.findFirstOrThrow({
      where: { id: vencida.assinaturaId },
    });
    expect(depois.planoId).toBe(vencida.basicId);

    // Idempotência: rodar de novo não pode reaplicar nem contar de novo — o
    // varredor roda em cron e vai passar pela mesma linha muitas vezes.
    expect(await aplicarTrocasVencidas(new Date("2026-09-10T12:02:00Z"))).toBe(0);
  });

  it("isolamento: a troca de um tenant é invisível ao outro (regra 1)", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { solicitarTrocaDePlano, resumoDoPlano } = await import("./planos");

    const s = Date.now();
    const a = await montarCenario(`iso-a-${s}`);
    const b = await montarCenario(`iso-b-${s}`);

    await runWithTenant({ empresaId: a.empresaId, usuarioId: a.usuarioId }, () =>
      solicitarTrocaDePlano({ planoAlvoId: a.basicId }),
    );

    const visto = await runWithTenant({ empresaId: b.empresaId }, () => resumoDoPlano());
    expect(visto!.trocaPendente).toBeNull();
  });

  // PLANO NEGOCIADO FORA DA VITRINE. O "Fundador" do seed tem preço congelado e
  // diz, em comentário, que "não aparece em tabela pública" — regra de preço que
  // morava só num comentário e que a primeira tela nova violaria.

  it("plano não-público fica fora do catálogo", async () => {
    const { catalogoDePlanos } = await import("./planos");
    const c = await montarCenario(`vitrine-${Date.now()}`);

    const catalogo = await catalogoDePlanos();
    const ids = catalogo.map((p) => p.id);
    expect(ids).toContain(c.basicId);
    expect(ids).toContain(c.proId);
    expect(ids).not.toContain(c.reservadoId);
  });

  it("…e também fora das opções de troca do tenant comum", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { resumoDoPlano } = await import("./planos");
    const c = await montarCenario(`vitrine2-${Date.now()}`);

    const r = await runWithTenant({ empresaId: c.empresaId }, () => resumoDoPlano());
    expect(r!.opcoes.map((o) => o.plano.id)).not.toContain(c.reservadoId);
  });

  // Esconder da vitrine não pode esconder do CONTRATO: quem já está no plano
  // negociado precisa vê-lo na própria tela, marcado como o atual.
  it("quem JÁ está no plano negociado continua enxergando o dele", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { resumoDoPlano } = await import("./planos");
    const c = await montarCenario(`fundador-${Date.now()}`);

    await prismaSemTenant.assinaturaPlataforma.update({
      where: { id: c.assinaturaId },
      data: { planoId: c.reservadoId },
    });

    const r = await runWithTenant({ empresaId: c.empresaId }, () => resumoDoPlano());

    expect(r!.plano.id).toBe(c.reservadoId);
    expect(r!.plano.nome).toBe("Fundador");
    // E ele aparece entre as opções, como o atual — senão a grade de planos
    // mostraria três cartões e nenhum marcado "Plano atual".
    const atual = r!.opcoes.find((o) => o.plano.id === c.reservadoId);
    expect(atual, "o plano contratado precisa estar entre as opções").toBeDefined();
    expect(atual!.decisao.permitida).toBe(false);
  });
});
