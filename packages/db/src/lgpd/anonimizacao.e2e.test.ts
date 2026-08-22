// E2E DA ANONIMIZAÇÃO — o que faz o soft-delete deixar de ser fachada.
//
// Até 2026-08-22 `deletedAt` era lido em ~30 consultas e **escrito em nenhuma**.
// O produto filtrava por uma coluna que ninguém preenchia: a impressão era de
// exclusão resolvida, e não havia caminho nenhum para tirar um titular de
// circulação — nem soft, nem duro, nem auditado. O art. 18 VI da LGPD dá esse
// direito ao titular e o prazo do art. 19 é de 15 dias.
//
// O que estes casos prendem, e por quê:
//
//   1. A TRILHA SOBREVIVE AO TITULAR. É a razão de os models LGPD não terem
//      `@relation` (regra 6): apagar o cliente não pode levar junto a prova de
//      que ele foi apagado.
//   2. O DADO PESSOAL SAI, A LINHA FICA. Deletar a linha quebraria o histórico
//      da conversa, o dedupe de webhook e o relatório do mês passado. A régua é
//      "ninguém consegue mais dizer quem era", não "sumiu do banco".
//   3. A AUDITORIA VEM ANTES (regra 5) e no MESMO commit da mutação.
//   4. Nada disso atravessa tenant (regra 1).

import { describe, expect, it, beforeAll } from "vitest";

const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;

interface Cenario {
  empresaId: string;
  clienteId: string;
  conversaId: string;
  identidadeId: string;
  mensagemId: string;
  notaId: string;
  operadorId: string;
}

async function montarCenario(sufixo: string): Promise<Cenario> {
  const { prismaSemTenant } = await import("../unsafe");

  const empresa = await prismaSemTenant.empresa.create({
    data: { slug: `anon-${sufixo}`, nome: `Anon ${sufixo}`, vertical: "distribuidor_alimentos" },
  });
  const unidade = await prismaSemTenant.unidade.create({
    data: { empresaId: empresa.id, nome: "CD" },
  });
  const papel = await prismaSemTenant.papel.create({
    data: { empresaId: empresa.id, nome: "Admin" },
  });
  const operador = await prismaSemTenant.usuario.create({
    data: { email: `op-${sufixo}@ex.com`, nome: "Operador", senhaHash: "x" },
  });
  await prismaSemTenant.vinculoUsuarioEmpresa.create({
    data: { empresaId: empresa.id, usuarioId: operador.id, papelId: papel.id },
  });

  const canal = await prismaSemTenant.canal.create({
    data: { empresaId: empresa.id, unidadeId: unidade.id, tipo: "whatsapp_oficial", nome: "WA" },
  });
  const cliente = await prismaSemTenant.cliente.create({
    data: {
      empresaId: empresa.id,
      nome: "José da Silva",
      telefone: `5511${sufixo.slice(-9)}`,
      email: `jose-${sufixo}@ex.com`,
      cpf: `${sufixo.slice(-11)}`,
      observacoes: "Compra sempre às terças",
      endereco: { rua: "Rua das Flores, 100" },
    } as never,
  });
  const identidade = await prismaSemTenant.identidadeCanal.create({
    data: {
      empresaId: empresa.id,
      clienteId: cliente.id,
      tipo: "whatsapp",
      valor: `55119${sufixo.slice(-8)}`,
    },
  });
  const conversa = await prismaSemTenant.conversa.create({
    data: {
      empresaId: empresa.id,
      canalId: canal.id,
      clienteId: cliente.id,
      identidadeCanalId: identidade.id,
      estado: "fila_humano",
    } as never,
    select: { id: true },
  });
  const mensagem = await prismaSemTenant.mensagem.create({
    data: {
      empresaId: empresa.id,
      canalId: canal.id,
      conversaId: conversa.id,
      direcao: "entrada",
      origemMotor: "cliente",
      texto: "Meu CPF é 123.456.789-00, pode faturar",
      statusEntrega: "entregue",
    } as never,
    select: { id: true },
  });
  const nota = await prismaSemTenant.notaCliente.create({
    data: { empresaId: empresa.id, clienteId: cliente.id, autorUsuarioId: operador.id, texto: "Ligou reclamando" } as never,
    select: { id: true },
  });

  return {
    empresaId: empresa.id,
    clienteId: cliente.id,
    conversaId: conversa.id,
    identidadeId: identidade.id,
    mensagemId: mensagem.id,
    notaId: nota.id,
    operadorId: operador.id,
  };
}

describe.skipIf(!url)("anonimização do titular", () => {
  beforeAll(() => {
    process.env.DATABASE_URL = url;
  });

  it("apaga o dado pessoal e MARCA o soft-delete em toda a cadeia", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { anonimizarTitular } = await import("./anonimizacao");
    const c = await montarCenario(`cadeia-${Date.now()}`);

    await runWithTenant({ empresaId: c.empresaId, usuarioId: c.operadorId }, () =>
      anonimizarTitular({ clienteId: c.clienteId, motivo: "pedido do titular por e-mail" }),
    );

    const cliente = await prismaSemTenant.cliente.findFirstOrThrow({ where: { id: c.clienteId } });
    // A LINHA FICA — o histórico da conversa não pode virar órfão.
    expect(cliente.deletedAt).not.toBeNull();
    // E ninguém mais consegue dizer quem era.
    expect(cliente.nome).not.toContain("José");
    expect(cliente.telefone).toBeNull();
    expect(cliente.email).toBeNull();
    expect(cliente.cpf).toBeNull();
    expect(cliente.observacoes).toBeNull();
    expect(cliente.endereco).toBeNull();

    const identidade = await prismaSemTenant.identidadeCanal.findFirstOrThrow({
      where: { id: c.identidadeId },
    });
    expect(identidade.deletedAt).not.toBeNull();

    const conversa = await prismaSemTenant.conversa.findFirstOrThrow({ where: { id: c.conversaId } });
    expect(conversa.deletedAt).not.toBeNull();

    // O TEXTO DA MENSAGEM É DADO PESSOAL. Marcar `deletedAt` e deixar o corpo
    // no banco não anonimiza nada — o CPF continua lá, legível.
    const mensagem = await prismaSemTenant.mensagem.findFirstOrThrow({ where: { id: c.mensagemId } });
    expect(mensagem.deletedAt).not.toBeNull();
    expect(mensagem.texto).not.toContain("123.456.789");

    const nota = await prismaSemTenant.notaCliente.findFirstOrThrow({ where: { id: c.notaId } });
    expect(nota.deletedAt).not.toBeNull();
    expect(nota.texto).not.toContain("reclamando");
  });

  it("a trilha sobrevive ao titular e é gravada ANTES (regra 5 e regra 6)", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { anonimizarTitular } = await import("./anonimizacao");
    const c = await montarCenario(`trilha-${Date.now()}`);

    await runWithTenant({ empresaId: c.empresaId, usuarioId: c.operadorId }, () =>
      anonimizarTitular({ clienteId: c.clienteId, motivo: "pedido do titular" }),
    );

    const log = await prismaSemTenant.auditLog.findFirstOrThrow({
      where: { empresaId: c.empresaId, entidade: "Cliente", entidadeId: c.clienteId },
    });
    expect(log.acao).toBe("titular.anonimizar");
    expect(log.usuarioId).toBe(c.operadorId);

    // O QUE A TRILHA GUARDA, e o que ela NÃO pode guardar: o "antes" precisa
    // provar que havia dado pessoal, sem virar uma cópia dele em texto puro
    // numa tabela que existe para ser exportada. Guardamos a CONTAGEM.
    const antes = log.dadosAntes as Record<string, unknown>;
    expect(antes.motivo).toBe("pedido do titular");
    expect(JSON.stringify(antes)).not.toContain("José");
  });

  it("é idempotente: anonimizar de novo não estoura nem reescreve a trilha", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { anonimizarTitular } = await import("./anonimizacao");
    const c = await montarCenario(`idem-${Date.now()}`);

    await runWithTenant({ empresaId: c.empresaId, usuarioId: c.operadorId }, async () => {
      await anonimizarTitular({ clienteId: c.clienteId, motivo: "primeira" });
      await expect(
        anonimizarTitular({ clienteId: c.clienteId, motivo: "segunda" }),
      ).rejects.toThrow(/já foi anonimizad/i);
    });

    expect(
      await prismaSemTenant.auditLog.count({
        where: { empresaId: c.empresaId, entidadeId: c.clienteId },
      }),
    ).toBe(1);
  });

  // Dois titulares anonimizados no mesmo tenant colidiriam se o CPF virasse "" —
  // `Cliente` tem `@@unique([empresaId, cpf])`. Por isso vira NULL, não vazio.
  it("dois titulares anonimizados no mesmo tenant não colidem no unique de CPF", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { anonimizarTitular } = await import("./anonimizacao");
    const s = Date.now();
    const a = await montarCenario(`col-a-${s}`);
    const { prismaSemTenant } = await import("../unsafe");
    const segundo = await prismaSemTenant.cliente.create({
      data: {
        empresaId: a.empresaId,
        nome: "Maria",
        cpf: `${String(s).slice(-10)}9`,
        telefone: `5521${String(s).slice(-9)}`,
      } as never,
      select: { id: true },
    });

    await runWithTenant({ empresaId: a.empresaId, usuarioId: a.operadorId }, async () => {
      await anonimizarTitular({ clienteId: a.clienteId, motivo: "um" });
      await anonimizarTitular({ clienteId: segundo.id, motivo: "dois" });
    });

    const dois = await prismaSemTenant.cliente.findMany({
      where: { empresaId: a.empresaId, deletedAt: { not: null } },
      select: { cpf: true, telefone: true },
    });
    expect(dois).toHaveLength(2);
    expect(dois.every((d) => d.cpf === null && d.telefone === null)).toBe(true);
  });

  it("isolamento: não anonimiza titular de outro tenant (regra 1)", async () => {
    const { prismaSemTenant } = await import("../unsafe");
    const { runWithTenant } = await import("../tenancy");
    const { anonimizarTitular } = await import("./anonimizacao");
    const s = Date.now();
    const a = await montarCenario(`iso-a-${s}`);
    const b = await montarCenario(`iso-b-${s}`);

    await expect(
      runWithTenant({ empresaId: b.empresaId, usuarioId: b.operadorId }, () =>
        anonimizarTitular({ clienteId: a.clienteId, motivo: "tentativa" }),
      ),
    ).rejects.toThrow();

    const intacto = await prismaSemTenant.cliente.findFirstOrThrow({ where: { id: a.clienteId } });
    expect(intacto.deletedAt).toBeNull();
    expect(intacto.nome).toContain("José");
  });
});
