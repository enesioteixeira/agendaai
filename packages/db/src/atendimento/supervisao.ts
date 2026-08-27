// SUPERVISÃO — o que o gerente vê do time, e a única escrita que age sobre o
// trabalho de outra pessoa.
//
// Este arquivo existe separado de `filas.ts` porque a natureza do que ele faz é
// outra. Tudo em `filas.ts` é alguém agindo sobre a própria fila: assumir a que
// está livre, devolver a que é minha, responder a que peguei. Aqui é um terceiro
// mexendo no que já está na mão de alguém — e isso muda o que pode dar errado:
// um bug aqui não atrapalha quem clicou, atrapalha quem nem estava na tela.
//
// TRÊS PERGUNTAS, E SÓ TRÊS. A supervisão deste produto responde: onde está o
// incêndio (`esperaPorFila`), quem está afogado e quem está livre
// (`cargaDoTime`), e consigo mover isto de um para o outro
// (`transferirConversa`). Média de primeira resposta, produtividade do mês e
// tempo de resolução ficaram DE FORA porque o dado não existe — não há coluna
// derivada, e `_avg` do Prisma não opera sobre diferença de datas. Inventar o
// número seria pior que não mostrá-lo.
//
// NENHUMA FUNÇÃO RECEBE `empresaId`, como em todo o pacote: a identidade do
// tenant vem da sessão via `runWithTenant` + AsyncLocalStorage (regra 1 e 3), e
// a extension já intercepta `count`, `groupBy` e `aggregate` — as agregações
// abaixo saem filtradas por tenant sem nenhum `where` escrito à mão.

import { prisma } from "../client";
import { contextoTenantAtual } from "../tenancy";

/**
 * "Conversa aberta" — a definição canônica, repetida aqui de propósito.
 *
 * São três condições e não uma: `encerradaEm` é o carimbo, `estado` é a máquina
 * e `deletedAt` é o soft-delete de titular (LGPD). Uma conversa reaberta tem
 * `encerradaEm: null` com estado `fila_humano`; uma conversa cujo cliente pediu
 * exclusão tem `deletedAt`. Contar por só uma das colunas dá números diferentes
 * do que o resto do produto já mostra.
 */
const ABERTA = {
  deletedAt: null,
  encerradaEm: null,
  estado: { not: "encerrada" },
} as const;

// Quem espalha `...ABERTA` e declara `estado` depois SOBRESCREVE a cláusula de
// estado — de propósito: `{ not: "encerrada" }` vira o filtro exato, e as duas
// outras condições (soft-delete e carimbo de encerramento) continuam valendo.
// Escrito aqui porque a ordem das chaves passa a importar, e ordem que importa
// em silêncio é a que alguém troca sem querer.

export interface PessoaDoTime {
  readonly usuarioId: string;
  readonly nome: string;
  readonly email: string;
  readonly conversasAbertas: number;
  /** Filas em que ela recebe conversa hoje — vazio significa que não recebe. */
  readonly filas: readonly string[];
}

export interface CargaDoTime {
  readonly pessoas: readonly PessoaDoTime[];
  /**
   * Conversas abertas sem atendente. Linha própria porque é a única da tela em
   * que o número alto não acusa ninguém — ele acusa a DISTRIBUIÇÃO.
   */
  readonly semDono: number;
}

/**
 * Quem está no time e quanto cada um carrega agora.
 *
 * "Estar no time" é ter **vínculo ativo com a empresa**, não ser membro de fila.
 * São coisas diferentes e a distinção importa duas vezes: quem foi desligado
 * continua como `MembroFila` (o registro é preservado para o relatório do mês
 * passado não mudar de resposta) e não pode aparecer como gente disponível; e
 * quem ainda não entrou em fila nenhuma É do time, só não recebe automático — a
 * tela precisa mostrá-lo, senão o gerente não descobre que contratou alguém e
 * esqueceu de colocá-lo numa fila.
 */
export async function cargaDoTime(): Promise<CargaDoTime> {
  const vinculos = await prisma.vinculoUsuarioEmpresa.findMany({
    where: { ativo: true },
    select: { usuarioId: true, usuario: { select: { nome: true, email: true } } },
  });

  const ids = vinculos.map((v) => v.usuarioId);

  // Duas agregações, nunca N+1: uma conta por atendente, a outra conta as
  // órfãs. `groupBy` não devolve linha para quem tem zero — por isso o mapa
  // começa vazio e o `?? 0` mora na montagem.
  const [porAtendente, semDono, membros] = await Promise.all([
    ids.length === 0
      ? Promise.resolve([])
      : prisma.conversa.groupBy({
          by: ["atendenteUsuarioId"],
          where: { ...ABERTA, atendenteUsuarioId: { in: ids } },
          _count: { _all: true },
        }),
    prisma.conversa.count({ where: { ...ABERTA, atendenteUsuarioId: null } }),
    ids.length === 0
      ? Promise.resolve([])
      : prisma.membroFila.findMany({
          where: { ativo: true, usuarioId: { in: ids } },
          select: { usuarioId: true, fila: { select: { nome: true, ativa: true } } },
        }),
  ]);

  const carga = new Map<string, number>();
  for (const linha of porAtendente) {
    if (linha.atendenteUsuarioId) carga.set(linha.atendenteUsuarioId, linha._count._all);
  }

  const filasPorUsuario = new Map<string, string[]>();
  for (const m of membros) {
    // Fila arquivada não entra: ela não recebe conversa nova, e listá-la ao
    // lado do nome sugeriria uma capacidade que não existe.
    if (!m.fila.ativa) continue;
    const lista = filasPorUsuario.get(m.usuarioId) ?? [];
    lista.push(m.fila.nome);
    filasPorUsuario.set(m.usuarioId, lista);
  }

  const pessoas = vinculos
    .map((v) => ({
      usuarioId: v.usuarioId,
      nome: v.usuario.nome,
      email: v.usuario.email,
      conversasAbertas: carga.get(v.usuarioId) ?? 0,
      filas: (filasPorUsuario.get(v.usuarioId) ?? []).sort(),
    }))
    // Mais carregado primeiro: a tela existe para achar quem está afogado, e
    // ordenar por nome faria o gerente procurar o que a ordenação já sabe.
    .sort((a, b) => b.conversasAbertas - a.conversasAbertas || a.nome.localeCompare(b.nome, "pt-BR"));

  return { pessoas, semDono };
}

export interface SituacaoDaFila {
  readonly filaId: string;
  readonly nome: string;
  readonly ativa: boolean;
  /**
   * Em `fila_humano`: o cliente está esperando uma PESSOA abrir a conversa.
   *
   * Conta pelo ESTADO, não por "sem atendente". São coisas diferentes, e
   * confundi-las erra dos dois lados: `rotearConversa` grava o atendente
   * escolhido pela distribuição sem tocar no estado, então há conversa
   * reservada que ainda não foi aberta por ninguém (e o cliente segue
   * esperando); e conversa no bot não tem atendente nenhum sem que ninguém
   * esteja esperando — a IA está atendendo.
   */
  readonly esperando: number;
  /** Em `humano`: alguém está com ela agora. */
  readonly emAtendimento: number;
  /**
   * Em `bot_ia` ou `bot_arvore`: viva, e sendo atendida por máquina.
   *
   * Linha própria porque o supervisor precisa saber que existe conversa ali —
   * uma fila "vazia" com trinta conversas no bot não é uma fila vazia — sem
   * que isso vire pedido de reforço humano.
   */
  readonly comBot: number;
  /**
   * Abertas, ainda SEM primeira resposta, cujo prazo já passou.
   *
   * É o único corte de prazo que o banco responde sozinho. "Perto do estouro"
   * (80% do prazo) depende do `prazoPrimeiraRespostaMin` da fila e é decisão do
   * núcleo — calcular aqui criaria uma segunda verdade sobre o mesmo
   * compromisso, e o semáforo passaria a discordar da lista da inbox.
   */
  readonly estourando: number;
}

/**
 * O semáforo: uma linha por fila, com o que está esperando e o que já estourou.
 *
 * Três agregações no total, independentes do número de filas — não uma consulta
 * por fila. O supervisor abre esta tela justamente quando a operação está
 * pesada, que é o pior momento para uma consulta por linha.
 */
export async function esperaPorFila(agora: Date = new Date()): Promise<readonly SituacaoDaFila[]> {
  const [filas, esperando, emAtendimento, comBot, estourando] = await Promise.all([
    prisma.fila.findMany({
      where: { ativa: true },
      select: { id: true, nome: true, ativa: true },
      orderBy: [{ ordem: "asc" }, { nome: "asc" }],
    }),
    prisma.conversa.groupBy({
      by: ["filaId"],
      where: { ...ABERTA, estado: "fila_humano" },
      _count: { _all: true },
    }),
    prisma.conversa.groupBy({
      by: ["filaId"],
      where: { ...ABERTA, estado: "humano" },
      _count: { _all: true },
    }),
    prisma.conversa.groupBy({
      by: ["filaId"],
      where: { ...ABERTA, estado: { in: ["bot_ia", "bot_arvore"] } },
      _count: { _all: true },
    }),
    prisma.conversa.groupBy({
      by: ["filaId"],
      // Mesmo predicado de `prefiltroDePrazo("estourado")` em `filas.ts`. Está
      // repetido, e não importado, porque aquela função é privada e serve à
      // listagem; o dia em que as duas divergirem, o número do semáforo passa a
      // discordar do filtro "estourado" da inbox — e é por isso que este
      // comentário existe: se mexer lá, mexa aqui.
      where: { ...ABERTA, primeiraRespostaEm: null, prazoPrimeiraRespostaEm: { lte: agora } },
      _count: { _all: true },
    }),
  ]);

  const conta = (linhas: { filaId: string | null; _count: { _all: number } }[]) => {
    const m = new Map<string, number>();
    for (const l of linhas) if (l.filaId) m.set(l.filaId, l._count._all);
    return m;
  };
  const aEsperar = conta(esperando);
  const aAtender = conta(emAtendimento);
  const noBot = conta(comBot);
  const aEstourar = conta(estourando);

  return filas.map((f) => ({
    filaId: f.id,
    nome: f.nome,
    ativa: f.ativa,
    esperando: aEsperar.get(f.id) ?? 0,
    emAtendimento: aAtender.get(f.id) ?? 0,
    comBot: noBot.get(f.id) ?? 0,
    estourando: aEstourar.get(f.id) ?? 0,
  }));
}

export interface DestinoDeTransferencia {
  readonly usuarioId: string;
  readonly nome: string;
  readonly conversasAbertas: number;
}

/**
 * Para quem esta conversa pode ir.
 *
 * Membro ATIVO da fila DELA **e** com vínculo ativo na empresa — o mesmo
 * cruzamento que `rotearConversa` faz para escolher o atendente automático. Um
 * destino que o roteador não escolheria não pode ser oferecido a dedo: seria a
 * tela abrindo uma porta que a distribuição fecha.
 *
 * O dono atual sai da lista. Transferir para quem já está com ela não é uma
 * operação, é um clique sem efeito com trilha de auditoria em cima.
 *
 * A carga vem junto porque a pergunta que o supervisor faz ao abrir esta lista
 * não é "quem existe", é "quem aguenta mais uma".
 */
export async function destinosDeTransferencia(
  conversaId: string,
): Promise<readonly DestinoDeTransferencia[]> {
  const conversa = await prisma.conversa.findFirst({
    where: { id: conversaId, deletedAt: null },
    select: { filaId: true, atendenteUsuarioId: true },
  });
  if (!conversa?.filaId) return [];

  const membros = await prisma.membroFila.findMany({
    where: { filaId: conversa.filaId, ativo: true },
    select: { usuarioId: true, usuario: { select: { nome: true } } },
  });

  const candidatos = membros.filter((m) => m.usuarioId !== conversa.atendenteUsuarioId);
  if (candidatos.length === 0) return [];

  const ids = candidatos.map((m) => m.usuarioId);
  const [vinculados, carga] = await Promise.all([
    prisma.vinculoUsuarioEmpresa.findMany({
      where: { usuarioId: { in: ids }, ativo: true },
      select: { usuarioId: true },
    }),
    prisma.conversa.groupBy({
      by: ["atendenteUsuarioId"],
      where: { ...ABERTA, atendenteUsuarioId: { in: ids } },
      _count: { _all: true },
    }),
  ]);

  const ativos = new Set(vinculados.map((v) => v.usuarioId));
  const abertas = new Map<string, number>();
  for (const l of carga) if (l.atendenteUsuarioId) abertas.set(l.atendenteUsuarioId, l._count._all);

  return candidatos
    .filter((m) => ativos.has(m.usuarioId))
    .map((m) => ({
      usuarioId: m.usuarioId,
      nome: m.usuario.nome,
      conversasAbertas: abertas.get(m.usuarioId) ?? 0,
    }))
    .sort((a, b) => a.conversasAbertas - b.conversasAbertas || a.nome.localeCompare(b.nome, "pt-BR"));
}

/**
 * TRANSFERE a conversa para outro atendente.
 *
 * O terceiro caminho de reatribuição do produto, e o único que age sobre o
 * trabalho alheio. Os outros dois — `assumirConversa` (pegar a que está livre) e
 * `devolverParaFila` + rotear de novo (o caminho documentado até aqui) — não
 * resolvem o caso real: o supervisor vê a conversa parada com quem está
 * afogado, e "peça para ele devolver" é a resposta que o produto dava.
 *
 * QUATRO INVARIANTES, todos sobre o cliente e não sobre quem clicou:
 *
 * 1. **O relógio não zera.** `prazoPrimeiraRespostaEm` e `criadoEm` não são
 *    tocados. Passar de mão em mão limparia o atraso, e a fila mais atrasada
 *    viraria a mais pontual bastando transferir tudo uma vez.
 * 2. **A fila não muda.** O prazo é da fila; trocar a fila em silêncio trocaria
 *    a promessa feita ao cliente. Mover entre filas é outra operação, e ainda
 *    não existe.
 * 3. **O destino é validado contra a fila DA CONVERSA**, nunca contra o texto
 *    que chegou (regra 3): `paraUsuarioId` é input do cliente.
 * 4. **Auditoria ANTES da mutação** (regra 5). Tirar trabalho da mão de alguém
 *    é destrutivo sobre o trabalho de um terceiro; sem trilha, ninguém consegue
 *    explicar depois por que a conversa mudou de dono.
 *
 * A nota de sistema não é enfeite: sem ela, a conversa aparece na caixa de quem
 * recebeu sem nenhuma explicação de por que ela está lá.
 */
export async function transferirConversa(entrada: {
  readonly conversaId: string;
  readonly paraUsuarioId: string;
  readonly motivo?: string;
}): Promise<void> {
  const { usuarioId: autorId } = contextoTenantAtual();

  const conversa = await prisma.conversa.findFirst({
    where: { id: entrada.conversaId, deletedAt: null },
    select: {
      id: true,
      estado: true,
      filaId: true,
      atendenteUsuarioId: true,
      empresaId: true,
    },
  });
  if (!conversa) throw new Error("Conversa não encontrada.");
  if (conversa.estado === "encerrada") {
    throw new Error("Conversa encerrada — reabra antes de transferir.");
  }
  if (conversa.atendenteUsuarioId === entrada.paraUsuarioId) {
    throw new Error("Esta conversa já está com essa pessoa.");
  }

  const destinos = await destinosDeTransferencia(conversa.id);
  const destino = destinos.find((d) => d.usuarioId === entrada.paraUsuarioId);
  if (!destino) {
    throw new Error(
      "Essa pessoa não pode receber esta conversa — ela precisa ser membro ativo da fila.",
    );
  }

  const motivo = entrada.motivo?.trim();
  const texto = motivo
    ? `Conversa transferida para ${destino.nome}. Motivo: ${motivo}`
    : `Conversa transferida para ${destino.nome}.`;

  await prisma.$transaction(async (tx) => {
    // Auditoria ANTES (regra 5). Fora da mutação não serviria: uma falha entre
    // as duas deixaria a conversa movida e a trilha em branco.
    await tx.auditLog.create({
      data: {
        empresaId: conversa.empresaId,
        usuarioId: autorId ?? null,
        acao: "atendimento.transferir",
        entidade: "Conversa",
        entidadeId: conversa.id,
        dadosAntes: { atendenteUsuarioId: conversa.atendenteUsuarioId, estado: conversa.estado },
        dadosDepois: { atendenteUsuarioId: entrada.paraUsuarioId, estado: "humano", motivo: motivo ?? null },
      },
    });

    // Claim condicional pelo dono ESPERADO: se alguém assumiu, devolveu ou
    // encerrou entre a leitura e aqui, o `updateMany` casa zero linhas e a
    // transferência recusa — em vez de sobrescrever o que aconteceu no meio.
    const movida = await tx.conversa.updateMany({
      where: {
        id: conversa.id,
        atendenteUsuarioId: conversa.atendenteUsuarioId,
        estado: conversa.estado,
      },
      data: { atendenteUsuarioId: entrada.paraUsuarioId, estado: "humano" },
    });
    if (movida.count === 0) {
      throw new Error("A conversa mudou enquanto você decidia — abra de novo e confira.");
    }

    // `autorUsuarioId` é obrigatório e não tem valor de sistema no schema. Sem
    // sessão (job, script), a nota fica com o destinatário como autor — o texto
    // continua dizendo o que aconteceu, e é melhor que perder o registro.
    await tx.notaConversa.create({
      data: {
        empresaId: conversa.empresaId,
        conversaId: conversa.id,
        autorUsuarioId: autorId ?? entrada.paraUsuarioId,
        texto,
      },
    });
  });
}
