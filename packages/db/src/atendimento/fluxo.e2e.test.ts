// E2E do construtor de fluxo contra Postgres real.
//
// O QUE ESTES CASOS PRENDEM, e por que são estes:
//
// O banco guarda aresta por `id` de nó; o domínio fala por `chave`. A tradução
// acontece duas vezes — ao gravar e ao ler — e é o único ponto de todo o
// construtor onde um erro NÃO quebra nada: uma aresta apontando para o nó
// errado grava, lê, e desenha um fluxo torto que só se descobre quando um
// cliente real percorre o caminho errado. Por isso o primeiro caso é a
// ida-e-volta completa.
//
// Os demais existem porque cada um já seria um bug de produção:
//   2. ordem das arestas — a DSL avalia EM ORDEM, e a primeira verdadeira
//      vence; se a ordem não sobrevive ao banco, o roteamento inverte;
//   3. publicar congela — a versão publicada não aceita mais escrita, senão
//      editar um fluxo no ar troca o roteiro no meio da conversa;
//   4. isolamento — regra inviolável 1: fluxo de um tenant é invisível ao outro.

import { describe, it, expect, beforeAll } from "vitest";

import type { GrafoDeFluxo } from "@mensvra/core/fluxo";

const url = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;

interface Cenario {
  empresaId: string;
  fluxoId: string;
  versaoId: string;
}

/** Um distribuidor com um fluxo recém-criado, na versão 1 em rascunho. */
async function montarCenario(sufixo: string): Promise<Cenario> {
  const { prisma } = await import("../client");
  const { runWithTenant } = await import("../tenancy");
  const { prismaSemTenant } = await import("../unsafe");

  const empresa = await prismaSemTenant.empresa.create({
    data: { slug: `fluxo-${sufixo}`, nome: `Fluxo ${sufixo}`, vertical: "distribuidor_alimentos" },
  });

  return runWithTenant({ empresaId: empresa.id }, async () => {
    const fluxo = await prisma.fluxoArvore.create({
      data: { empresaId: empresa.id, nome: "Atendimento padrão" },
      select: { id: true },
    });
    const versao = await prisma.versaoFluxo.create({
      data: { empresaId: empresa.id, fluxoId: fluxo.id, numero: 1, status: "rascunho" },
      select: { id: true },
    });
    return { empresaId: empresa.id, fluxoId: fluxo.id, versaoId: versao.id };
  });
}

/**
 * Um grafo pequeno mas com as três coisas que a tradução pode estragar: aresta
 * condicional, aresta padrão, e saída NOMEADA de nó de agente.
 */
const GRAFO: GrafoDeFluxo = {
  nos: [
    {
      chave: "inicio_1",
      x: 320,
      y: 40,
      config: { tipo: "inicio", canais: [], palavrasChave: ["orçamento"], soForaDoHorario: false },
    },
    {
      chave: "pergunta_1",
      x: 320,
      y: 200,
      config: {
        tipo: "pergunta",
        texto: "O que você procura?",
        variavel: "intencao",
        opcoes: [],
        validacao: "texto_livre",
        maxTentativas: 2,
      },
    },
    {
      chave: "agente_1",
      x: 120,
      y: 360,
      config: {
        tipo: "agente",
        origem: "inline",
        rotulo: "Vendas",
        persona: "Você atende comerciantes que compram para revender, com objetividade.",
        provedor: "anthropic",
        toolsHabilitadas: ["buscarCatalogo"],
        basesVinculadas: [],
        maxFalhas: 2,
      },
    },
    { chave: "humano_1", x: 520, y: 360, config: { tipo: "humano", motivo: "Pediu atendente" } },
    { chave: "fim_1", x: 120, y: 520, config: { tipo: "fim", mensagemDespedida: "Até logo!" } },
  ],
  arestas: [
    { de: "inicio_1", para: "pergunta_1", ordem: 0, ehPadrao: true, logica: "e", condicoes: [] },
    {
      de: "pergunta_1",
      para: "agente_1",
      ordem: 0,
      ehPadrao: false,
      logica: "e",
      rotulo: "quer comprar",
      condicoes: [{ campo: "intencao", operador: "contem", valor: "comprar" }],
    },
    { de: "pergunta_1", para: "humano_1", ordem: 1, ehPadrao: true, logica: "e", condicoes: [] },
    {
      de: "agente_1",
      para: "fim_1",
      ordem: 0,
      ehPadrao: true,
      logica: "e",
      saida: "resolveu",
      condicoes: [],
    },
  ],
};

describe.skipIf(!url)("construtor de fluxo — persistência", () => {
  beforeAll(() => {
    process.env.DATABASE_URL = url;
  });

  it("ida e volta: o grafo que sai do banco é o que entrou", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { gravarGrafo, carregarVersao } = await import("./fluxo");
    const c = await montarCenario(`ida-${Date.now()}`);

    const lido = await runWithTenant({ empresaId: c.empresaId }, async () => {
      await gravarGrafo(c.versaoId, GRAFO);
      return carregarVersao(c.versaoId);
    });

    expect(lido).not.toBeNull();

    // Os nós, comparados por chave — a ordem de leitura do banco não é contrato.
    const porChave = new Map(lido!.grafo.nos.map((n) => [n.chave, n]));
    expect([...porChave.keys()].sort()).toEqual(GRAFO.nos.map((n) => n.chave).sort());
    for (const original of GRAFO.nos) {
      const voltou = porChave.get(original.chave)!;
      expect(voltou.config, original.chave).toEqual(original.config);
      expect([voltou.x, voltou.y], original.chave).toEqual([original.x, original.y]);
    }

    // As arestas, comparadas por CHAVE de origem e destino: é exatamente a
    // tradução id↔chave que este teste existe para provar.
    const arestas = [...lido!.grafo.arestas].sort((a, b) =>
      `${a.de}${a.ordem}`.localeCompare(`${b.de}${b.ordem}`),
    );
    const esperadas = [...GRAFO.arestas].sort((a, b) =>
      `${a.de}${a.ordem}`.localeCompare(`${b.de}${b.ordem}`),
    );
    expect(arestas.map((a) => [a.de, a.para, a.ordem])).toEqual(
      esperadas.map((a) => [a.de, a.para, a.ordem]),
    );
  });

  it("preserva a condição, o rótulo e a saída nomeada do nó de agente", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { gravarGrafo, carregarVersao } = await import("./fluxo");
    const c = await montarCenario(`cond-${Date.now()}`);

    const lido = await runWithTenant({ empresaId: c.empresaId }, async () => {
      await gravarGrafo(c.versaoId, GRAFO);
      return carregarVersao(c.versaoId);
    });

    const condicional = lido!.grafo.arestas.find((a) => a.de === "pergunta_1" && !a.ehPadrao)!;
    expect(condicional.rotulo).toBe("quer comprar");
    expect(condicional.condicoes).toEqual([
      { campo: "intencao", operador: "contem", valor: "comprar" },
    ]);

    // Sem `saida`, "resolveu" e "falhou" do agente sairiam pela mesma alça.
    const doAgente = lido!.grafo.arestas.find((a) => a.de === "agente_1")!;
    expect(doAgente.saida).toBe("resolveu");
  });

  it("a ordem das arestas sobrevive — é ela que decide o roteamento", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { gravarGrafo, carregarVersao } = await import("./fluxo");
    const c = await montarCenario(`ordem-${Date.now()}`);

    const lido = await runWithTenant({ empresaId: c.empresaId }, async () => {
      await gravarGrafo(c.versaoId, GRAFO);
      return carregarVersao(c.versaoId);
    });

    const saidas = lido!.grafo.arestas
      .filter((a) => a.de === "pergunta_1")
      .sort((a, b) => a.ordem - b.ordem);

    // A condicional é avaliada ANTES da padrão. Invertido, todo mundo cairia
    // no humano e o agente nunca atenderia.
    expect(saidas.map((s) => s.para)).toEqual(["agente_1", "humano_1"]);
    expect(saidas[0]!.ehPadrao).toBe(false);
    expect(saidas[1]!.ehPadrao).toBe(true);
  });

  it("regravar substitui o desenho inteiro, sem deixar nó órfão", async () => {
    const { prisma } = await import("../client");
    const { runWithTenant } = await import("../tenancy");
    const { gravarGrafo, carregarVersao } = await import("./fluxo");
    const c = await montarCenario(`regrava-${Date.now()}`);

    const menor: GrafoDeFluxo = {
      nos: [GRAFO.nos[0]!, GRAFO.nos[4]!],
      arestas: [
        { de: "inicio_1", para: "fim_1", ordem: 0, ehPadrao: true, logica: "e", condicoes: [] },
      ],
    };

    const { lido, nos, arestas } = await runWithTenant({ empresaId: c.empresaId }, async () => {
      await gravarGrafo(c.versaoId, GRAFO);
      await gravarGrafo(c.versaoId, menor);
      return {
        lido: await carregarVersao(c.versaoId),
        nos: await prisma.noFluxo.count({ where: { versaoId: c.versaoId } }),
        arestas: await prisma.arestaFluxo.count({ where: { versaoId: c.versaoId } }),
      };
    });

    expect(lido!.grafo.nos).toHaveLength(2);
    expect(nos).toBe(2);
    expect(arestas).toBe(1);
  });

  it("versão publicada não aceita mais escrita — publicar é congelar", async () => {
    const { prisma } = await import("../client");
    const { runWithTenant } = await import("../tenancy");
    const { gravarGrafo } = await import("./fluxo");
    const c = await montarCenario(`congela-${Date.now()}`);

    await expect(
      runWithTenant({ empresaId: c.empresaId }, async () => {
        await gravarGrafo(c.versaoId, GRAFO);
        await prisma.versaoFluxo.update({
          where: { id: c.versaoId },
          data: { status: "publicada", publicadaEm: new Date() },
        });
        return gravarGrafo(c.versaoId, GRAFO);
      }),
    ).rejects.toThrow(/publicad/i);
  });

  it("isolamento: o fluxo de um tenant é invisível ao outro (regra 1)", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { gravarGrafo, carregarVersao, listarFluxos } = await import("./fluxo");

    const a = await montarCenario(`iso-a-${Date.now()}`);
    const b = await montarCenario(`iso-b-${Date.now()}`);

    await runWithTenant({ empresaId: a.empresaId }, () => gravarGrafo(a.versaoId, GRAFO));

    const visto = await runWithTenant({ empresaId: b.empresaId }, async () => ({
      versaoAlheia: await carregarVersao(a.versaoId),
      meusFluxos: await listarFluxos(),
    }));

    // Não é erro de permissão: a query simplesmente não acha.
    expect(visto.versaoAlheia).toBeNull();
    expect(visto.meusFluxos.map((f) => f.id)).not.toContain(a.fluxoId);
    expect(visto.meusFluxos.map((f) => f.id)).toContain(b.fluxoId);
  });

  // PUBLICAR É CONGELAR — a promessa central do módulo, e a que mais dói se
  // quebrar: um fluxo publicado que muda sozinho troca o roteiro no meio da
  // conversa de um cliente real. Os três casos abaixo cobrem as três formas
  // de quebrá-la: não congelar, não copiar, e copiar por referência.

  it("publicar congela a versão e abre a próxima em rascunho, com o mesmo desenho", async () => {
    const { prisma } = await import("../client");
    const { runWithTenant } = await import("../tenancy");
    const { gravarGrafo, carregarVersao, publicarVersao } = await import("./fluxo");
    const c = await montarCenario(`publica-${Date.now()}`);

    const r = await runWithTenant({ empresaId: c.empresaId }, async () => {
      await gravarGrafo(c.versaoId, GRAFO);
      const { proximaVersaoId } = await publicarVersao(c.versaoId);
      return {
        proximaVersaoId,
        congelada: await carregarVersao(c.versaoId),
        proxima: await carregarVersao(proximaVersaoId),
        fluxo: await prisma.fluxoArvore.findFirst({
          where: { id: c.fluxoId },
          select: { versaoAtivaId: true },
        }),
      };
    });

    expect(r.congelada!.status).toBe("publicada");
    expect(r.proxima!.status).toBe("rascunho");
    expect(r.proxima!.numero).toBe(r.congelada!.numero + 1);

    // É a versão PUBLICADA que atende, não o rascunho recém-aberto.
    expect(r.fluxo!.versaoAtivaId).toBe(c.versaoId);

    // O rascunho nasce com o desenho inteiro — quem publica e volta a editar
    // não pode encontrar a tela em branco.
    const chaves = (v: typeof r.proxima) => v!.grafo.nos.map((n) => n.chave).sort();
    expect(chaves(r.proxima)).toEqual(chaves(r.congelada));
    expect(r.proxima!.grafo.arestas).toHaveLength(GRAFO.arestas.length);

    // A cópia das arestas refaz a tradução id↔chave contra os NÓS NOVOS. Um
    // erro aqui religa a aresta ao nó da versão anterior e o rascunho nasce
    // torto — por isso a comparação é por chave de origem e destino.
    const porOrigem = (v: typeof r.proxima) =>
      [...v!.grafo.arestas]
        .map((a) => `${a.de}->${a.para}#${a.ordem}`)
        .sort();
    expect(porOrigem(r.proxima)).toEqual(porOrigem(r.congelada));
  });

  it("editar o rascunho seguinte NÃO altera a versão publicada", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { gravarGrafo, carregarVersao, publicarVersao } = await import("./fluxo");
    const c = await montarCenario(`independe-${Date.now()}`);

    const menor: GrafoDeFluxo = {
      nos: [GRAFO.nos[0]!, GRAFO.nos[4]!],
      arestas: [
        { de: "inicio_1", para: "fim_1", ordem: 0, ehPadrao: true, logica: "e", condicoes: [] },
      ],
    };

    const r = await runWithTenant({ empresaId: c.empresaId }, async () => {
      await gravarGrafo(c.versaoId, GRAFO);
      const { proximaVersaoId } = await publicarVersao(c.versaoId);
      await gravarGrafo(proximaVersaoId, menor);
      return {
        publicada: await carregarVersao(c.versaoId),
        rascunho: await carregarVersao(proximaVersaoId),
      };
    });

    // Se a cópia fosse por referência, esvaziar o rascunho esvaziaria o que
    // está no ar. Este é o teste que prova que ela é profunda.
    expect(r.publicada!.grafo.nos).toHaveLength(GRAFO.nos.length);
    expect(r.publicada!.grafo.arestas).toHaveLength(GRAFO.arestas.length);
    expect(r.rascunho!.grafo.nos).toHaveLength(2);
  });

  it("publicar duas vezes a mesma versão é recusado", async () => {
    const { runWithTenant } = await import("../tenancy");
    const { gravarGrafo, publicarVersao } = await import("./fluxo");
    const c = await montarCenario(`duplo-${Date.now()}`);

    await expect(
      runWithTenant({ empresaId: c.empresaId }, async () => {
        await gravarGrafo(c.versaoId, GRAFO);
        await publicarVersao(c.versaoId);
        return publicarVersao(c.versaoId);
      }),
    ).rejects.toThrow(/já foi publicada/i);
  });
});
