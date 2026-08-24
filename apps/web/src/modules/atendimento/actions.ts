"use server";

// Server Actions do atendimento (Bloco 3.4). Padrão: sessão → escopo (matriz
// doc 02 §13) → Zod → runWithTenant → revalidatePath. O envio NÃO fala com o
// worker: grava a Mensagem `pendente` (outbox) e o worker entrega.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  assumeAoResponder,
  podeDevolverParaFila,
  podeResponder,
  temEscopo,
  crypto as cryptoCore,
  type SessaoPayload,
} from "@mensvra/core";
import { prisma, runWithTenant, transferirConversa } from "@mensvra/db";
import { lerSessao } from "@/lib/sessao";

const { cifrarSegredo } = cryptoCore;

export interface EstadoAtendimento {
  erro?: string;
  ok?: boolean;
}

async function exigir(escopo: string): Promise<SessaoPayload> {
  const sessao = await lerSessao();
  if (!sessao) throw new Error("Sessão expirada — entre novamente.");
  if (!temEscopo(sessao, escopo)) throw new Error(`Seu papel não tem o escopo ${escopo}.`);
  return sessao;
}

function contexto(s: SessaoPayload) {
  return { empresaId: s.empresaId, usuarioId: s.usuarioId };
}

function comoEstado(fn: () => Promise<void>): Promise<EstadoAtendimento> {
  return fn()
    .then(() => ({ ok: true }) as EstadoAtendimento)
    .catch((e) => ({ erro: e instanceof Error ? e.message : "Erro inesperado." }));
}

// ── Conversas ────────────────────────────────────────────────

/**
 * Assumir, devolver e reabrir devolvem ESTADO em vez de lançar.
 *
 * Perder a corrida do claim é caminho **normal**: dois atendentes olhando a
 * mesma fila e clicando quase junto é o dia a dia de um time de atendimento.
 * Enquanto isso era `throw`, o segundo atendente via a tela de erro do Next —
 * um evento cotidiano sendo tratado como falha de sistema.
 */
export async function assumirConversaAction(
  _prev: EstadoAtendimento,
  formData: FormData,
): Promise<EstadoAtendimento> {
  return comoEstado(async () => {
    const sessao = await exigir("atendimento:assumir");
    const conversaId = String(formData.get("id") ?? "");
    await runWithTenant(contexto(sessao), async () => {
      // Claim atômico. Aceita `bot_ia` além de `fila_humano`: **assumir é o
      // freio do bot**. Sem isso o agente seguiria respondendo por cima do
      // atendente, e não haveria como interromper uma conversa que descarrilou
      // — é requisito operacional, não conforto.
      //
      // O turno em voo não é cancelado, mas `montarContexto` relê o estado e
      // desiste quando não é mais `bot_ia`.
      const claim = await prisma.conversa.updateMany({
        where: { id: conversaId, estado: { in: ["fila_humano", "bot_ia"] } },
        data: { estado: "humano", atendenteUsuarioId: sessao.usuarioId },
      });
      if (claim.count === 0) throw new Error("Conversa já foi assumida por outra pessoa.");
    });
    revalidatePath("/inbox");
    revalidatePath(`/inbox/${conversaId}`);
  });
}

// ENCERRAR MORA EM `modules/inbox/actions.ts` (`encerrarComMotivoAction`), e não
// mais aqui. O que existia neste ponto gravava `estado: "encerrada"` sem
// `motivoEncerramentoId`, e foi removido em vez de mantido por compatibilidade:
// `"use server"` publica cada export como ENDPOINT, então deixar a versão sem
// motivo no ar seria manter aberto exatamente o caminho que a regra nova fecha —
// bastaria um POST montado à mão para encerrar sem motivo e cegar o relatório do
// mês. A versão nova delega a `encerrarConversa` de `@mensvra/db`, que exige
// motivo ATIVO e DO TENANT, recusa reencerramento e preserva `encerradaEm`.

/**
 * Devolve a conversa — ao agente de IA se o canal tiver um publicado, senão à
 * fila humana.
 *
 * O destino depende do canal porque devolver para `bot_ia` num canal sem agente
 * deixaria a conversa sem ninguém: nem humano, nem máquina, e o cliente falando
 * sozinho. Com agente publicado, o bot retoma a partir da próxima mensagem do
 * cliente — o turno não é disparado agora, e é isso que se quer: devolver não é
 * responder.
 *
 * O claim é condicionado a `estado: "humano"` **e ao dono**: se a conversa já
 * mudou (outro atendente, encerramento), o `updateMany` casa zero linhas e a
 * ação recusa em vez de sobrescrever o que aconteceu no meio.
 *
 * QUEM PODE DEVOLVER: o dono, ou quem tem `atendimento:supervisionar`.
 *
 * Esta linha era um buraco. A ação exigia só `atendimento:responder` e o claim
 * filtrava apenas por `estado: "humano"` — nada conferia de quem era a conversa.
 * A tela escondia o botão para quem não é o dono (`souOAtendente` na
 * `BarraDaConversa`), mas `"use server"` publica cada export como ENDPOINT: um
 * POST montado à mão tirava a conversa da mão de qualquer colega, e o produto
 * não tinha como saber que isso aconteceu. É exatamente o raciocínio que o
 * comentário de "encerrar" registra vinte linhas acima, aplicado tarde demais
 * aqui.
 */
export async function devolverConversaAction(
  _prev: EstadoAtendimento,
  formData: FormData,
): Promise<EstadoAtendimento> {
  return comoEstado(async () => {
    const sessao = await exigir("atendimento:responder");
    const supervisiona = temEscopo(sessao, "atendimento:supervisionar");
    const conversaId = String(formData.get("id") ?? "");
    await runWithTenant(contexto(sessao), async () => {
      const conversa = await prisma.conversa.findUnique({
        where: { id: conversaId },
        select: {
          estado: true,
          atendenteUsuarioId: true,
          canal: { select: { agentePadraoId: true } },
        },
      });
      if (!conversa) throw new Error("Conversa não encontrada.");

      // A DECISÃO vem do núcleo, testada, e é a mesma que a tela consulta para
      // decidir se mostra o botão. O `where` abaixo repete a condição por outro
      // motivo — atomicidade —, não por desconfiança desta linha.
      if (!podeDevolverParaFila(conversa, { usuarioId: sessao.usuarioId, supervisiona })) {
        throw new Error(
          conversa.estado !== "humano"
            ? "Esta conversa não está em atendimento."
            : "Esta conversa está com outro atendente — só o dono ou um supervisor devolve.",
        );
      }

      let destino: "bot_ia" | "fila_humano" = "fila_humano";
      const agenteId = conversa.canal.agentePadraoId;
      if (agenteId) {
        // Exige versão PUBLICADA, não só o vínculo: um agente sem versão no ar
        // não tem persona, e a conversa voltaria para um bot que não responde.
        const agente = await prisma.agenteIA.findFirst({
          where: { id: agenteId, ativo: true, deletedAt: null },
          select: { versaoAtivaId: true },
        });
        if (agente?.versaoAtivaId) destino = "bot_ia";
      }

      const devolvida = await prisma.conversa.updateMany({
        // A propriedade entra no WHERE e não num `if` antes: um `if` deixaria a
        // janela entre a checagem e a escrita, e é exatamente nessa janela que
        // dois cliques simultâneos se atropelam. Quem DECIDE quem pode é
        // `podeDevolverParaFila` (núcleo, com teste); o `where` é o que torna a
        // decisão atômica.
        where: {
          id: conversaId,
          estado: "humano",
          ...(supervisiona ? {} : { atendenteUsuarioId: sessao.usuarioId }),
        },
        data: { estado: destino, atendenteUsuarioId: null },
      });
      // Chegar aqui com zero linhas significa que a conversa mudou ENTRE a
      // decisão e a escrita — o caso que o `if` acima não cobre e o `where`
      // cobre.
      if (devolvida.count === 0) {
        throw new Error("A conversa mudou enquanto você decidia — abra de novo e confira.");
      }
    });
    revalidatePath("/inbox");
    revalidatePath(`/inbox/${conversaId}`);
  });
}

/**
 * TRANSFERE a conversa para outro atendente.
 *
 * A ação que faltava. Até aqui o produto respondia a "esta conversa está com
 * quem não pode atendê-la agora" com uma frase de erro — literalmente, em
 * `filas.ts`: "peça para ele devolver para a fila". Isso obriga o supervisor a
 * pedir por fora do sistema um passo que ele deveria poder dar dentro dele, e
 * deixa a conversa parada enquanto o pedido não chega.
 *
 * Exige `atendimento:supervisionar`, e não `responder`: mover o trabalho de
 * outra pessoa é a definição do escopo. A regra, a validação do destino e a
 * trilha moram em `transferirConversa` (`@mensvra/db`), com e2e em cima — aqui
 * ficam sessão, escopo e borda.
 */
const transferirSchema = z.object({
  conversaId: z.string().min(1),
  paraUsuarioId: z.string().min(1),
  // Curto de propósito: é a linha que o colega vai ler na conversa, não um
  // relatório. Opcional porque exigir justificativa para toda transferência
  // ensina a escrever "ok" e esvazia o campo.
  motivo: z.string().trim().max(140).optional(),
});

export async function transferirConversaAction(
  _prev: EstadoAtendimento,
  formData: FormData,
): Promise<EstadoAtendimento> {
  return comoEstado(async () => {
    const sessao = await exigir("atendimento:supervisionar");
    const p = transferirSchema.safeParse({
      conversaId: formData.get("conversaId"),
      paraUsuarioId: formData.get("paraUsuarioId"),
      motivo: formData.get("motivo") || undefined,
    });
    if (!p.success) throw new Error("Escolha para quem transferir.");

    await runWithTenant(contexto(sessao), () =>
      transferirConversa({
        conversaId: p.data.conversaId,
        paraUsuarioId: p.data.paraUsuarioId,
        ...(p.data.motivo ? { motivo: p.data.motivo } : {}),
      }),
    );

    revalidatePath("/inbox");
    revalidatePath(`/inbox/${p.data.conversaId}`);
  });
}

/**
 * Reabre uma conversa encerrada, devolvendo-a à fila. O cliente que escreve de
 * novo depois do encerramento cria uma conversa nova pelo worker; isto aqui é
 * para o outro caso — encerrar por engano, ou perceber que faltou resolver algo.
 */
export async function reabrirConversaAction(
  _prev: EstadoAtendimento,
  formData: FormData,
): Promise<EstadoAtendimento> {
  return comoEstado(async () => {
    const sessao = await exigir("atendimento:responder");
    const conversaId = String(formData.get("id") ?? "");
    await runWithTenant(contexto(sessao), async () => {
      const reaberta = await prisma.conversa.updateMany({
        where: { id: conversaId, estado: "encerrada" },
        data: { estado: "fila_humano", encerradaEm: null, atendenteUsuarioId: null },
      });
      if (reaberta.count === 0) throw new Error("Esta conversa não está encerrada.");
    });
    revalidatePath("/inbox");
    revalidatePath(`/inbox/${conversaId}`);
  });
}

const responderSchema = z.object({
  conversaId: z.string().min(1),
  texto: z.string().min(1).max(4000),
});

export async function responderConversaAction(
  _prev: EstadoAtendimento,
  formData: FormData,
): Promise<EstadoAtendimento> {
  return comoEstado(async () => {
    const sessao = await exigir("atendimento:responder");
    const parsed = responderSchema.safeParse({
      conversaId: formData.get("conversaId"),
      texto: formData.get("texto"),
    });
    if (!parsed.success) throw new Error("Mensagem vazia ou longa demais.");

    await runWithTenant(contexto(sessao), async () => {
      const conversa = await prisma.conversa.findUnique({
        where: { id: parsed.data.conversaId },
      });
      if (!conversa || conversa.deletedAt) throw new Error("Conversa não encontrada.");
      if (conversa.estado === "encerrada") throw new Error("Conversa encerrada.");

      // RESPONDER TAMBÉM ASSUME — mas só o que está livre.
      //
      // Aqui havia um `update` incondicional que gravava
      // `atendenteUsuarioId: sessao.usuarioId` sempre que o estado fosse
      // `fila_humano`. O problema é que `fila_humano` NÃO significa "sem dono":
      // `rotearConversa` grava o atendente escolhido pela distribuição SEM tocar
      // no estado (decisão 4, documentada em filas.ts). Ou seja, a conversa que
      // a distribuição por CARTEIRA reservou para o vendedor do cliente ficava
      // em `fila_humano` já com dono — e o primeiro colega que digitasse levava
      // a conta, em silêncio, derrubando a própria razão de existir da carteira.
      //
      // Agora o dono só muda quando não havia dono, e a checagem entra no WHERE
      // do `updateMany` (claim condicional), não num `if` antes da transação.
      const quem = {
        usuarioId: sessao.usuarioId,
        supervisiona: temEscopo(sessao, "atendimento:supervisionar"),
      };
      if (!podeResponder(conversa, quem)) {
        throw new Error(
          conversa.atendenteUsuarioId
            ? "Esta conversa está reservada para outro atendente — peça a transferência a um supervisor."
            : "Você não pode responder nesta conversa.",
        );
      }
      const assumeAgora = assumeAoResponder(conversa, quem);

      // OUTBOX: a mensagem nasce `pendente`; o worker envia e atualiza o status.
      await prisma.$transaction([
        prisma.mensagem.create({
          data: {
            canalId: conversa.canalId,
            conversaId: conversa.id,
            direcao: "saida",
            origemMotor: "humano",
            texto: parsed.data.texto,
            autorUsuarioId: sessao.usuarioId,
            statusEntrega: "pendente",
          } as never,
        }),
        prisma.conversa.updateMany({
          // `updateMany` e não `update`: só ele aceita condição além do id, e é
          // a condição que arbitra a corrida entre dois atendentes respondendo
          // a mesma conversa da fila no mesmo segundo.
          where: assumeAgora
            ? { id: conversa.id, estado: "fila_humano", atendenteUsuarioId: null }
            : { id: conversa.id },
          data: assumeAgora
            ? { estado: "humano", atendenteUsuarioId: sessao.usuarioId }
            : { estado: conversa.estado }, // toque p/ atualizadoEm
        }),
      ]);
    });
    revalidatePath("/inbox");
    revalidatePath(`/inbox/${parsed.data.conversaId}`);
  });
}

/**
 * Define quem atende primeiro num canal.
 *
 * `""` significa "ninguém" — só humanos. É o desligado, e por isso a coluna é
 * nullable em vez de haver um booleano ao lado dela.
 */
export async function canalDefinirAgenteAction(formData: FormData): Promise<void> {
  const sessao = await exigir("config:canais");
  const canalId = String(formData.get("canalId") ?? "");
  const agenteId = String(formData.get("agenteId") ?? "");

  await runWithTenant(contexto(sessao), async () => {
    if (agenteId) {
      // Confere que o agente é DESTE tenant antes de vincular. A extension de
      // tenancy já isolaria a leitura, mas gravar um id que não resolve deixaria
      // o canal apontando para lugar nenhum — e o sintoma apareceria só na
      // primeira mensagem do cliente.
      const agente = await prisma.agenteIA.findFirst({
        where: { id: agenteId, deletedAt: null },
        select: { id: true },
      });
      if (!agente) throw new Error("Agente não encontrado.");
    }

    await prisma.canal.update({
      where: { id: canalId },
      data: { agentePadraoId: agenteId || null },
    });
  });
  revalidatePath("/configuracoes/canais");
}

// ── Canais (config:canais) ───────────────────────────────────

const canalSchema = z.object({
  nome: z.string().min(2).max(80),
});

export async function canalCriarAction(
  _prev: EstadoAtendimento,
  formData: FormData,
): Promise<EstadoAtendimento> {
  return comoEstado(async () => {
    const sessao = await exigir("config:canais");
    const parsed = canalSchema.safeParse({ nome: formData.get("nome") });
    if (!parsed.success) throw new Error("Nome inválido (2–80 caracteres).");
    await runWithTenant(contexto(sessao), async () => {
      await prisma.canal.create({
        data: {
          tipo: "whatsapp_baileys",
          nome: parsed.data.nome,
          statusConexao: "desconectado",
          // placeholder cifrado: o worker troca pelo QR ao abrir o socket
          configCifrada: cifrarSegredo(JSON.stringify({})),
        } as never,
      });
    });
    revalidatePath("/configuracoes/canais");
  });
}

export async function canalRemoverAction(formData: FormData): Promise<void> {
  const sessao = await exigir("config:canais");
  const canalId = String(formData.get("id") ?? "");
  await runWithTenant(contexto(sessao), async () => {
    // desativar (não deletar): conversas/mensagens históricas apontam p/ ele.
    // O gestor de sockets derruba a conexão na próxima reconciliação (≤15s)
    // e o logout limpa o auth-state.
    await prisma.$transaction([
      prisma.canal.update({ where: { id: canalId }, data: { ativo: false, statusConexao: "desconectado" } }),
      prisma.authStateBaileys.deleteMany({ where: { canalId } }),
    ]);
  });
  revalidatePath("/configuracoes/canais");
}
