// E2E da SUPERVISÃO: o que o gerente vê e o que ele pode mover.
//
// Por que estes casos, e não outros:
//
// A transferência é a primeira escrita do produto que age sobre o trabalho de
// OUTRA pessoa. Tudo o que já existia — assumir, devolver, responder — é alguém
// agindo sobre a própria fila. Isso muda a natureza dos erros: um bug aqui não
// atrapalha quem clicou, atrapalha um terceiro que nem estava na tela. Daí os
// invariantes que estes testes prendem serem todos sobre o TERCEIRO:
//
//   1. O relógio do cliente não pode ser zerado. Passar a conversa de mão em
//      mão não pode limpar o atraso — senão a fila mais atrasada vira a mais
//      pontual bastando transferir tudo uma vez.
//   2. O destino tem de ser alguém que de fato pode receber: membro ativo da
//      fila E com vínculo ativo na empresa. Transferir para quem saiu da
//      empresa é fazer a conversa desaparecer.
//   3. A conversa não pode mudar de fila por acidente. Prazo pertence à fila;
//      trocar a fila em silêncio troca a promessa feita ao cliente.
//   4. Precisa deixar trilha. Tirar trabalho da mão de alguém sem registro é o
//      tipo de ação que ninguém consegue explicar depois.
//   5. Isolamento (regra 1): nada disso atravessa tenant.

import { describe, expect, it, beforeAll } from "vitest";

const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;

interface Cenario {
  empresaId: string;
  unidadeId: string;
  canalId: string;
  clienteId: string;
  identidadeId: string;
  filaId: string;
  outraFilaId: string;
  /** Membro ativo da fila, com vínculo ativo. Destino válido. */
  anaId: string;
  /** Idem — o outro lado da transferência. */
  brunoId: string;
  /** Membro da fila cujo VÍNCULO com a empresa foi desativado. */
  desligadoId: string;
  /** Tem vínculo ativo, mas NÃO é membro desta fila. */
  deForaId: string;
}

async function montarCenario(sufixo: string): Promise<Cenario> {
  const { prismaSemTenant } = await import("../unsafe");

  const empresa = await prismaSemTenant.empresa.create({
    data: { slug: `sup-${sufixo}`, nome: `Sup ${sufixo}`, vertical: "distribuidor_alimentos" },
  });
  const unidade = await prismaSemTenant.unidade.create({
    data: { empresaId: empresa.id, nome: "CD" },
  });
  const papel = await prismaSemTenant.papel.create({
    data: { empresaId: empresa.id, nome: "Televendas" },
  });

  async function pessoa(apelido: string, vinculoAtivo = true): Promise<string> {
    const u = await prismaSemTenant.usuario.create({
      data: { email: `${apelido}-${sufixo}@ex.com`, nome: apelido, senhaHash: "x" },
    });
    await prismaSemTenant.vinculoUsuarioEmpresa.create({
      data: { empresaId: empresa.id, usuarioId: u.id, papelId: papel.id, ativo: vinculoAtivo },
    });
    return u.id;
  }

  const anaId = await pessoa("ana");
  const brunoId = await pessoa("bruno");
  const desligadoId = await pessoa("desligado", false);
  const deForaId = await pessoa("defora");

  const fila = await prismaSemTenant.fila.create({
    data: {
      empresaId: empresa.id,
      nome: "Televendas",
      prazoPrimeiraRespostaMin: 15,
      distribuicao: "carga",
      ordem: 1,
    },
  });
  const outraFila = await prismaSemTenant.fila.create({
    data: { empresaId: empresa.id, nome: "Pós-venda", prazoPrimeiraRespostaMin: 60, ordem: 2 },
  });

  for (const usuarioId of [anaId, brunoId, desligadoId]) {
    await prismaSemTenant.membroFila.create({
      data: { empresaId: empresa.id, filaId: fila.id, usuarioId },
    });
  }

  const canal = await prismaSemTenant.canal.create({
    data: { empresaId: empresa.id, unidadeId: unidade.id, tipo: "whatsapp_oficial", nome: "WA" },
  });
  const cliente = await prismaSemTenant.cliente.create({
    data: { empresaId: empresa.id, nome: "Mercado do Zé", telefone: `11${sufixo.slice(-9)}` },
  });
  const identidade = await prismaSemTenant.identidadeCanal.create({
    data: { empresaId: empresa.id, clienteId: cliente.id, tipo: "whatsapp", valor: `id-${sufixo}` },
  });

  return {
    empresaId: empresa.id,
    unidadeId: unidade.id,
    canalId: canal.id,
    clienteId: cliente.id,
    identidadeId: identidade.id,
    filaId: fila.id,
    outraFilaId: outraFila.id,
    anaId,
    brunoId,
    desligadoId,
    deForaId,
  };
}

/** Uma conversa em atendimento com `dono`, entrada há `minutosAtras`. */
async function conversa(
  c: Cenario,
  dono: string | null,
  opcoes: {
    estado?: "fila_humano" | "humano" | "encerrada" | "bot_ia" | "bot_arvore";
    minutosAtras?: number;
    prazoMin?: number | null;
    respondida?: boolean;
    filaId?: string;
  } = {},
): Promise<string> {
  const { prismaSemTenant } = await import("../unsafe");
  const entrouEm = new Date(Date.now() - (opcoes.minutosAtras ?? 5) * 60_000);
  const prazoMin = opcoes.prazoMin === undefined ? 15 : opcoes.prazoMin;

  const criada = await prismaSemTenant.conversa.create({
    data: {
      empresaId: c.empresaId,
      canalId: c.canalId,
      clienteId: c.clienteId,
      identidadeCanalId: c.identidadeId,
      filaId: opcoes.filaId ?? c.filaId,
      atendenteUsuarioId: dono,
      estado: opcoes.estado ?? (dono ? "humano" : "fila_humano"),
      criadoEm: entrouEm,
      prazoPrimeiraRespostaEm: prazoMin === null ? null : new Date(entrouEm.getTime() + prazoMin * 60_000),
      primeiraRespostaEm: opcoes.respondida ? new Date(entrouEm.getTime() + 60_000) : null,
      encerradaEm: opcoes.estado === "encerrada" ? new Date() : null,
    } as never,
    select: { id: true },
  });
  return criada.id;
}

describe.skipIf(!url)("supervisão — leitura do time e das filas", () => {
  beforeAll(() => {
    process.env.DATABASE_URL = url;
  });

  it("a carga do time conta conversas abertas por pessoa, e as sem dono à parte", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { cargaDoTime } = await import("./supervisao");
    const c = await montarCenario(`carga-${Date.now()}`);

    await conversa(c, c.anaId);
    await conversa(c, c.anaId);
    await conversa(c, c.brunoId);
    await conversa(c, null);
    // Encerrada não é carga: quem terminou o trabalho não continua ocupado.
    await conversa(c, c.anaId, { estado: "encerrada" });

    const r = await runWithTenant({ empresaId: c.empresaId }, () => cargaDoTime());

    const porId = new Map(r.pessoas.map((p) => [p.usuarioId, p]));
    expect(porId.get(c.anaId)!.conversasAbertas).toBe(2);
    expect(porId.get(c.brunoId)!.conversasAbertas).toBe(1);
    expect(r.semDono).toBe(1);

    // O nome vem junto: uma tela de supervisão que mostra cuid não é uma tela.
    expect(porId.get(c.anaId)!.nome).toBe("ana");
  });

  it("quem perdeu o vínculo com a empresa some do time, mesmo ainda sendo membro da fila", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { cargaDoTime } = await import("./supervisao");
    const c = await montarCenario(`vinculo-${Date.now()}`);

    const r = await runWithTenant({ empresaId: c.empresaId }, () => cargaDoTime());
    const ids = r.pessoas.map((p) => p.usuarioId);

    expect(ids).toContain(c.anaId);
    expect(ids).toContain(c.deForaId); // vínculo ativo, ainda que sem fila
    expect(ids).not.toContain(c.desligadoId);
  });

  it("o semáforo separa esperando, em atendimento e estourando, por fila", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { esperaPorFila } = await import("./supervisao");
    const c = await montarCenario(`semaforo-${Date.now()}`);

    await conversa(c, null, { minutosAtras: 2 }); // esperando, no prazo
    await conversa(c, null, { minutosAtras: 90 }); // esperando e ESTOURADA (prazo 15)
    await conversa(c, c.anaId, { minutosAtras: 3 }); // em atendimento
    // NO BOT: aberta, sem atendente, e NÃO está esperando gente — a IA está
    // atendendo. Contá-la como fila humana inflaria o semáforo justamente onde
    // o supervisor decide se precisa chamar reforço.
    //
    // DENTRO do prazo de propósito: esta linha isola "esperando × com bot". Se
    // ela nascesse atrasada, testaria duas coisas ao mesmo tempo e a falha não
    // diria qual delas quebrou. O atraso no bot tem teste próprio abaixo.
    await conversa(c, null, { estado: "bot_ia", minutosAtras: 3 });
    // Reservada pela distribuição: `fila_humano` COM dono. O cliente continua
    // esperando alguém abrir — o estado é que manda, não a coluna de dono.
    await conversa(c, c.brunoId, { estado: "fila_humano", minutosAtras: 4 });
    // Já respondida: estourada não é, porque o compromisso era a PRIMEIRA
    // resposta e ela aconteceu.
    await conversa(c, c.anaId, { minutosAtras: 200, respondida: true });
    await conversa(c, null, { minutosAtras: 400, filaId: c.outraFilaId });

    const filas = await runWithTenant({ empresaId: c.empresaId }, () => esperaPorFila());
    const porId = new Map(filas.map((f) => [f.filaId, f]));

    const televendas = porId.get(c.filaId)!;
    expect(televendas.nome).toBe("Televendas");
    // Três em `fila_humano` (duas sem dono, uma reservada) — a do bot não entra.
    expect(televendas.esperando).toBe(3);
    // Duas em `humano`: a de 3 min e a já respondida.
    expect(televendas.emAtendimento).toBe(2);
    expect(televendas.estourando).toBe(1);
    // O bot aparece à parte: o supervisor precisa saber que existe conversa
    // viva ali, sem confundi-la com gente esperando.
    expect(televendas.comBot).toBe(1);

    // A outra fila aparece com o que é dela — o semáforo é por fila, não do
    // tenant somado.
    expect(porId.get(c.outraFilaId)!.esperando).toBe(1);
  });


  // O PRAZO É PROMESSA AO CLIENTE, NÃO AO MOTOR.
  //
  // Conversa parada no bot sem primeira resposta e com o prazo vencido CONTA
  // como atrasada. Não é detalhe: é a mesma régua que o filtro "estourado" da
  // inbox usa, e um semáforo que discordasse dela faria o supervisor ver 3 e a
  // lista mostrar 4. O cliente não sabe nem se importa se quem devia responder
  // era gente ou máquina.
  it("atraso conta mesmo quando quem está com a conversa é o bot", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { esperaPorFila } = await import("./supervisao");
    const c = await montarCenario(`prazobot-${Date.now()}`);

    await conversa(c, null, { estado: "bot_ia", minutosAtras: 300 });

    const filas = await runWithTenant({ empresaId: c.empresaId }, () => esperaPorFila());
    const televendas = filas.find((f) => f.filaId === c.filaId)!;

    expect(televendas.comBot).toBe(1);
    expect(televendas.esperando).toBe(0);
    expect(televendas.estourando).toBe(1);
  });

  it("os destinos possíveis são os membros ativos DAQUELA fila, e mais ninguém", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { destinosDeTransferencia } = await import("./supervisao");
    const c = await montarCenario(`destinos-${Date.now()}`);
    const id = await conversa(c, c.anaId);

    const destinos = await runWithTenant({ empresaId: c.empresaId }, () =>
      destinosDeTransferencia(id),
    );
    const ids = destinos.map((d) => d.usuarioId);

    expect(ids).toContain(c.brunoId);
    // O dono atual não é destino: transferir para quem já tem é ruído.
    expect(ids).not.toContain(c.anaId);
    // Membro da fila, mas desligado da empresa.
    expect(ids).not.toContain(c.desligadoId);
    // Da empresa, mas não desta fila.
    expect(ids).not.toContain(c.deForaId);
  });
});

describe.skipIf(!url)("supervisão — transferir", () => {
  beforeAll(() => {
    process.env.DATABASE_URL = url;
  });

  it("transfere o dono e NÃO mexe no relógio do cliente nem na fila", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { transferirConversa } = await import("./supervisao");
    const c = await montarCenario(`move-${Date.now()}`);
    const id = await conversa(c, c.anaId, { minutosAtras: 40 });

    const antes = await prismaSemTenant.conversa.findFirstOrThrow({ where: { id } });

    await runWithTenant({ empresaId: c.empresaId, usuarioId: c.brunoId }, () =>
      transferirConversa({ conversaId: id, paraUsuarioId: c.brunoId, motivo: "cliente da carteira do Bruno" }),
    );

    const depois = await prismaSemTenant.conversa.findFirstOrThrow({ where: { id } });
    expect(depois.atendenteUsuarioId).toBe(c.brunoId);
    expect(depois.estado).toBe("humano");

    // O INVARIANTE CENTRAL: passar de mão em mão não limpa o atraso.
    expect(depois.prazoPrimeiraRespostaEm?.getTime()).toBe(antes.prazoPrimeiraRespostaEm?.getTime());
    expect(depois.criadoEm.getTime()).toBe(antes.criadoEm.getTime());
    expect(depois.filaId).toBe(antes.filaId);
  });

  it("deixa trilha: auditoria e uma nota de sistema na conversa", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { transferirConversa } = await import("./supervisao");
    const c = await montarCenario(`trilha-${Date.now()}`);
    const id = await conversa(c, c.anaId);

    await runWithTenant({ empresaId: c.empresaId, usuarioId: c.brunoId }, () =>
      transferirConversa({ conversaId: id, paraUsuarioId: c.brunoId, motivo: "pediu o vendedor dele" }),
    );

    const auditoria = await prismaSemTenant.auditLog.findFirst({
      where: { empresaId: c.empresaId, entidade: "Conversa", entidadeId: id },
    });
    expect(auditoria, "transferência sem trilha é o que ninguém consegue explicar depois").not.toBeNull();
    expect(auditoria!.acao).toMatch(/transferir/i);

    // A nota é para o ATENDENTE que recebe: sem ela, a conversa aparece na
    // caixa dele sem explicação nenhuma.
    const nota = await prismaSemTenant.notaConversa.findFirst({ where: { conversaId: id } });
    expect(nota).not.toBeNull();
    expect(nota!.texto).toContain("pediu o vendedor dele");
  });

  it("recusa destino que não pode receber, sem tocar na conversa", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { transferirConversa } = await import("./supervisao");
    const c = await montarCenario(`recusa-${Date.now()}`);
    const id = await conversa(c, c.anaId);

    for (const destino of [c.desligadoId, c.deForaId]) {
      await expect(
        runWithTenant({ empresaId: c.empresaId, usuarioId: c.brunoId }, () =>
          transferirConversa({ conversaId: id, paraUsuarioId: destino }),
        ),
      ).rejects.toThrow();
    }

    const depois = await prismaSemTenant.conversa.findFirstOrThrow({ where: { id } });
    expect(depois.atendenteUsuarioId).toBe(c.anaId);
    expect(await prismaSemTenant.notaConversa.count({ where: { conversaId: id } })).toBe(0);
  });

  it("recusa transferir conversa encerrada", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { transferirConversa } = await import("./supervisao");
    const c = await montarCenario(`fim-${Date.now()}`);
    const id = await conversa(c, c.anaId, { estado: "encerrada" });

    await expect(
      runWithTenant({ empresaId: c.empresaId, usuarioId: c.brunoId }, () =>
        transferirConversa({ conversaId: id, paraUsuarioId: c.brunoId }),
      ),
    ).rejects.toThrow(/encerrada/i);
  });

  it("transferir conversa que está na FILA também funciona — e ela passa a ter dono", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { transferirConversa } = await import("./supervisao");
    const c = await montarCenario(`dafila-${Date.now()}`);
    const id = await conversa(c, null);

    await runWithTenant({ empresaId: c.empresaId, usuarioId: c.anaId }, () =>
      transferirConversa({ conversaId: id, paraUsuarioId: c.anaId }),
    );

    const depois = await prismaSemTenant.conversa.findFirstOrThrow({ where: { id } });
    expect(depois.atendenteUsuarioId).toBe(c.anaId);
    expect(depois.estado).toBe("humano");
  });

  it("isolamento: não transfere conversa de outro tenant (regra 1)", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { transferirConversa } = await import("./supervisao");

    const s = Date.now();
    const a = await montarCenario(`iso-a-${s}`);
    const b = await montarCenario(`iso-b-${s}`);
    const id = await conversa(a, a.anaId);

    await expect(
      runWithTenant({ empresaId: b.empresaId, usuarioId: b.anaId }, () =>
        transferirConversa({ conversaId: id, paraUsuarioId: b.brunoId }),
      ),
    ).rejects.toThrow();

    const intacta = await prismaSemTenant.conversa.findFirstOrThrow({ where: { id } });
    expect(intacta.atendenteUsuarioId).toBe(a.anaId);
  });

  it("isolamento: a carga e o semáforo de um tenant não veem o outro", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { cargaDoTime, esperaPorFila } = await import("./supervisao");

    const s = Date.now();
    const a = await montarCenario(`isoler-a-${s}`);
    const b = await montarCenario(`isoler-b-${s}`);
    await conversa(a, a.anaId);
    await conversa(a, null);

    const visto = await runWithTenant({ empresaId: b.empresaId }, async () => ({
      time: await cargaDoTime(),
      filas: await esperaPorFila(),
    }));

    expect(visto.time.pessoas.map((p) => p.usuarioId)).not.toContain(a.anaId);
    expect(visto.time.semDono).toBe(0);
    expect(visto.filas.map((f) => f.filaId)).not.toContain(a.filaId);
    expect(visto.filas.every((f) => f.esperando === 0 && f.emAtendimento === 0)).toBe(true);
  });
});
