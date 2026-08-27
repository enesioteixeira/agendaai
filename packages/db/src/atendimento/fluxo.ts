// Camada de dados do CONSTRUTOR DE FLUXO (doc 05 §3).
//
// Divisão de trabalho com `@mensvra/core/atendimento/fluxo`: a decisão é lá e é
// pura — o que é um grafo válido, quantos turnos o cliente atravessa, como uma
// condição se avalia. Aqui é só o I/O. Nenhuma regra de validação é
// reimplementada neste arquivo; se alguma aparecer, ela nasceu no lugar errado.
//
// Tenancy: todas as funções pressupõem `runWithTenant` já aberto pelo chamador
// (server action do painel / consumidor do worker). Elas NÃO recebem
// `empresaId` de propósito — a identidade vem da sessão (regra 3) e a extension
// injeta o filtro em toda query (regra 1). É por isso que "id de outro tenant"
// não vira leitura silenciosa: o `findFirst` não acha, e devolve `null`.
//
// ─────────────────────────────────────────────────────────────────────────
// A TRADUÇÃO QUE ESTE ARQUIVO EXISTE PARA FAZER
//
// O banco guarda aresta por `id` de nó (FK de verdade, com cascade); o domínio
// fala por `chave` (estável dentro da versão, sobrevive ao diff entre versões).
// A conversão acontece nos dois sentidos, e é o único ponto do construtor onde
// um erro NÃO quebra nada: uma aresta apontando para o nó errado grava, lê, e
// desenha um fluxo torto que só se descobre quando um cliente real percorre o
// caminho errado. Por isso ela mora aqui, num lugar só, com e2e em cima.
//
// Por que não guardar o grafo inteiro como um JSON na versão, que dispensaria a
// tradução: o editor grava a cada salvamento, e um fluxo de oitenta nós viraria
// centenas de KB reescritos por gesto. Em tabela, mover um nó é UPDATE de duas
// colunas — e a aresta ganha FK real, que é o que impede aresta órfã existir.

import { prisma } from "../client";

import type { ArestaDeFluxo, GrafoDeFluxo, NoDeFluxo, TipoNo } from "@mensvra/core/fluxo";

export interface FluxoResumido {
  readonly id: string;
  readonly nome: string;
  readonly ativo: boolean;
  readonly atualizadoEm: Date;
  /** A versão que o editor deve abrir: o rascunho, ou a publicada se não houver. */
  readonly versaoParaEditarId: string | null;
  readonly numeroDoRascunho: number | null;
  readonly numeroPublicado: number | null;
  readonly publicadoEm: Date | null;
}

export interface VersaoCarregada {
  readonly fluxoId: string;
  readonly nomeDoFluxo: string;
  readonly versaoId: string;
  readonly numero: number;
  readonly status: "rascunho" | "publicada" | "arquivada";
  readonly publicadaEm: Date | null;
  readonly grafo: GrafoDeFluxo;
}

/**
 * A lista da tela de fluxos.
 *
 * Traz as versões junto (o fluxo tem poucas, e o `include` evita o N+1 de
 * perguntar "qual o rascunho?" uma vez por linha). Fluxo apagado não aparece:
 * `deletedAt` é soft-delete e toda leitura o respeita.
 */
export async function listarFluxos(): Promise<FluxoResumido[]> {
  const fluxos = await prisma.fluxoArvore.findMany({
    where: { deletedAt: null },
    orderBy: { criadoEm: "asc" },
    include: {
      versoes: {
        orderBy: { numero: "desc" },
        select: { id: true, numero: true, status: true, publicadaEm: true },
      },
    },
  });

  return fluxos.map((f) => {
    const rascunho = f.versoes.find((v) => v.status === "rascunho");
    const publicada = f.versoes.find((v) => v.status === "publicada");
    return {
      id: f.id,
      nome: f.nome,
      ativo: f.ativo,
      atualizadoEm: f.atualizadoEm,
      versaoParaEditarId: (rascunho ?? publicada)?.id ?? null,
      numeroDoRascunho: rascunho?.numero ?? null,
      numeroPublicado: publicada?.numero ?? null,
      publicadoEm: publicada?.publicadaEm ?? null,
    };
  });
}

/**
 * Carrega uma versão e devolve o grafo no vocabulário do domínio.
 *
 * `null` quando a versão não existe OU é de outro tenant — e os dois casos são
 * o mesmo para quem chama, de propósito: distinguir "não existe" de "não é seu"
 * já é vazamento de informação entre tenants.
 */
export async function carregarVersao(versaoId: string): Promise<VersaoCarregada | null> {
  const versao = await prisma.versaoFluxo.findFirst({
    where: { id: versaoId },
    include: {
      fluxo: { select: { id: true, nome: true } },
      nos: { orderBy: { chave: "asc" } },
      arestas: { orderBy: { ordem: "asc" } },
    },
  });
  if (!versao) return null;

  // id → chave. É a metade da tradução que a leitura precisa: as arestas do
  // banco falam ids, e ninguém acima desta linha deveria saber que ids existem.
  const chavePorId = new Map(versao.nos.map((n) => [n.id, n.chave]));

  const nos: NoDeFluxo[] = versao.nos.map((n) => ({
    chave: n.chave,
    // O `config` é `Json` e já foi validado pelo schema Zod na ESCRITA (regra
    // 14: validação na borda). Reproduzir a validação aqui faria a leitura
    // falhar para um fluxo que já está no ar — e um fluxo no ar precisa ser
    // legível mesmo que uma versão futura do schema o considere inválido.
    config: n.config as NoDeFluxo["config"],
    x: n.x,
    y: n.y,
  }));

  const arestas: ArestaDeFluxo[] = [];
  for (const a of versao.arestas) {
    const de = chavePorId.get(a.deNoId);
    const para = chavePorId.get(a.paraNoId);
    // Impossível pelo cascade da FK, mas uma aresta sem ponta desenharia uma
    // seta para lugar nenhum — e é mais barato ignorá-la que descobrir depois.
    if (!de || !para) continue;
    arestas.push({
      de,
      para,
      ordem: a.ordem,
      ehPadrao: a.ehPadrao,
      logica: a.logica === "ou" ? "ou" : "e",
      condicoes: (a.condicoes ?? []) as ArestaDeFluxo["condicoes"],
      ...(a.rotulo ? { rotulo: a.rotulo } : {}),
      ...(a.saida ? { saida: a.saida } : {}),
    });
  }

  return {
    fluxoId: versao.fluxo.id,
    nomeDoFluxo: versao.fluxo.nome,
    versaoId: versao.id,
    numero: versao.numero,
    status: versao.status as VersaoCarregada["status"],
    publicadaEm: versao.publicadaEm,
    grafo: { nos, arestas },
  };
}

/**
 * SUBSTITUI o desenho inteiro da versão, numa transação.
 *
 * Por que substituição total e não diferencial: o editor manda o grafo
 * completo, as chaves são estáveis dentro da versão, e a versão em edição é
 * sempre um rascunho — não há conversa lendo estes nós enquanto se grava. Um
 * merge incremental teria de reconciliar nó removido com aresta pendurada, que
 * é exatamente a classe de bug que a substituição elimina de graça.
 *
 * Recusa versão publicada: publicar é congelar (doc 05 §3.1). Deixar gravar
 * trocaria o roteiro no meio das conversas que já estão andando por ele.
 */
export async function gravarGrafo(versaoId: string, grafo: GrafoDeFluxo): Promise<void> {
  const versao = await prisma.versaoFluxo.findFirst({
    where: { id: versaoId },
    select: { id: true, empresaId: true, fluxoId: true, status: true },
  });
  if (!versao) throw new Error("Versão de fluxo não encontrada.");
  if (versao.status !== "rascunho") {
    throw new Error(
      "Esta versão já foi publicada, e publicar congela. Edite o rascunho seguinte.",
    );
  }

  await prisma.$transaction(async (tx) => {
    // Aresta primeiro: ela morreria por cascade junto com o nó, e depender da
    // ordem que o banco escolhe é depender de coisa que não é contrato.
    await tx.arestaFluxo.deleteMany({ where: { versaoId: versao.id } });
    await tx.noFluxo.deleteMany({ where: { versaoId: versao.id } });

    // chave → id, a outra metade da tradução.
    const idPorChave = new Map<string, string>();
    for (const no of grafo.nos) {
      const criado = await tx.noFluxo.create({
        data: {
          empresaId: versao.empresaId,
          versaoId: versao.id,
          chave: no.chave,
          tipo: no.config.tipo as TipoNo,
          config: no.config,
          x: no.x,
          y: no.y,
        },
        select: { id: true },
      });
      idPorChave.set(no.chave, criado.id);
    }

    for (const a of grafo.arestas) {
      const deNoId = idPorChave.get(a.de);
      const paraNoId = idPorChave.get(a.para);
      // Aresta apontando para nó que o desenho não trouxe é inconsistência do
      // cliente; o validador já a reporta na próxima leitura. Estourar aqui
      // perderia o trabalho inteiro por causa de uma seta.
      if (!deNoId || !paraNoId) continue;
      await tx.arestaFluxo.create({
        data: {
          empresaId: versao.empresaId,
          versaoId: versao.id,
          deNoId,
          paraNoId,
          ordem: a.ordem,
          ehPadrao: a.ehPadrao,
          logica: a.logica,
          condicoes: a.condicoes,
          rotulo: a.rotulo ?? null,
          saida: a.saida ?? null,
        },
      });
    }
  });
}

/**
 * Cria o fluxo já com a versão 1 em rascunho e o nó de início dentro dela.
 *
 * Nascer sem nó nenhum deixaria o editor abrir numa faixa vermelha ("o fluxo
 * não tem nó de início") no primeiro segundo — e faixa de erro que aparece
 * antes de qualquer ação ensina a ignorar a faixa.
 */
export async function criarFluxo(nome: string): Promise<{ fluxoId: string; versaoId: string }> {
  return prisma.$transaction(async (tx) => {
    const empresa = await tx.fluxoArvore.create({
      data: { nome } as never,
      select: { id: true, empresaId: true },
    });
    const versao = await tx.versaoFluxo.create({
      data: { empresaId: empresa.empresaId, fluxoId: empresa.id, numero: 1, status: "rascunho" },
      select: { id: true },
    });
    await tx.noFluxo.create({
      data: {
        empresaId: empresa.empresaId,
        versaoId: versao.id,
        chave: "inicio_1",
        tipo: "inicio",
        config: { tipo: "inicio", canais: [], palavrasChave: [], soForaDoHorario: false },
        x: 320,
        y: 40,
      },
    });
    return { fluxoId: empresa.id, versaoId: versao.id };
  });
}

/**
 * PUBLICA a versão e abre o rascunho seguinte com uma cópia do conteúdo.
 *
 * A validação NÃO acontece aqui: quem decide se um grafo é publicável é
 * `podePublicar` do núcleo, e a server action o consulta antes de chamar esta
 * função. Duplicar a decisão daria duas respostas para a mesma pergunta — a da
 * tela e a do banco — e a tela diria "pronto para publicar" sobre algo que o
 * servidor recusa.
 */
export async function publicarVersao(versaoId: string): Promise<{ proximaVersaoId: string }> {
  const versao = await prisma.versaoFluxo.findFirst({
    where: { id: versaoId },
    include: { nos: true, arestas: true },
  });
  if (!versao) throw new Error("Versão de fluxo não encontrada.");
  if (versao.status !== "rascunho") throw new Error("Esta versão já foi publicada.");

  return prisma.$transaction(async (tx) => {
    await tx.versaoFluxo.update({
      where: { id: versao.id },
      data: { status: "publicada", publicadaEm: new Date() },
    });
    await tx.fluxoArvore.update({
      where: { id: versao.fluxoId },
      data: { versaoAtivaId: versao.id },
    });

    const proxima = await tx.versaoFluxo.create({
      data: {
        empresaId: versao.empresaId,
        fluxoId: versao.fluxoId,
        numero: versao.numero + 1,
        status: "rascunho",
      },
      select: { id: true },
    });

    const idPorChave = new Map<string, string>();
    for (const n of versao.nos) {
      const criado = await tx.noFluxo.create({
        data: {
          empresaId: versao.empresaId,
          versaoId: proxima.id,
          chave: n.chave,
          tipo: n.tipo,
          config: n.config as object,
          x: n.x,
          y: n.y,
        },
        select: { id: true },
      });
      idPorChave.set(n.chave, criado.id);
    }

    const chavePorId = new Map(versao.nos.map((n) => [n.id, n.chave]));
    for (const a of versao.arestas) {
      const deNoId = idPorChave.get(chavePorId.get(a.deNoId) ?? "");
      const paraNoId = idPorChave.get(chavePorId.get(a.paraNoId) ?? "");
      if (!deNoId || !paraNoId) continue;
      await tx.arestaFluxo.create({
        data: {
          empresaId: versao.empresaId,
          versaoId: proxima.id,
          deNoId,
          paraNoId,
          ordem: a.ordem,
          ehPadrao: a.ehPadrao,
          logica: a.logica,
          condicoes: a.condicoes as object,
          rotulo: a.rotulo,
          saida: a.saida,
        },
      });
    }

    return { proximaVersaoId: proxima.id };
  });
}
