// ANONIMIZAÇÃO DO TITULAR — o que faz o soft-delete existir.
//
// Até 2026-08-22 `deletedAt` era lido em cerca de trinta consultas e escrito em
// NENHUMA. O produto filtrava por uma coluna que ninguém preenchia: parecia que
// a exclusão estava resolvida, e não havia caminho algum para tirar um titular
// de circulação. Esta função é esse caminho.
//
// ANONIMIZAR, E NÃO DELETAR. A régua é "ninguém consegue mais dizer quem era",
// não "sumiu do banco". Apagar as linhas quebraria três coisas de uma vez: o
// histórico da conversa vira órfão, o `@@unique([empresaId, canalId, idExterno])`
// deixa de matar a reentrega da Meta (a mesma mensagem voltaria e seria criada
// de novo), e o relatório do mês passado muda de resposta. A lei pede que o dado
// pessoal deixe de existir, não que o registro contábil desapareça.
//
// DUAS ARMADILHAS DE UNICIDADE, e é por elas que o "valor anônimo" não é
// constante:
//   - `Cliente` tem `@@unique([empresaId, cpf])` e `@@unique([empresaId, cnpj])`.
//     Zerar para `""` faria o SEGUNDO titular anonimizado do mesmo tenant
//     estourar violação de unique. Vai para NULL: no Postgres, nulos não
//     colidem.
//   - `IdentidadeCanal` tem `@@unique([empresaId, tipo, valor])` e `valor` é
//     obrigatório. Aqui não dá para NULL, então o valor carrega o id da própria
//     linha — único por construção e sem nenhuma informação sobre a pessoa.

import { Prisma } from "@prisma/client";

import { redigirParaTrilha, type AcaoAuditada } from "@mensvra/core";

import { prisma } from "../client";
import { contextoTenantAtual } from "../tenancy";

/** O que sobra no lugar do nome. Texto, e não vazio, para a tela não quebrar. */
const NOME_ANONIMO = "Titular anonimizado";
const TEXTO_REMOVIDO = "[conteúdo removido a pedido do titular]";

export interface ResultadoAnonimizacao {
  readonly clienteId: string;
  readonly conversas: number;
  readonly mensagens: number;
  readonly identidades: number;
  readonly notas: number;
}

/**
 * Anonimiza o titular e toda a cadeia dele neste tenant.
 *
 * A ORDEM IMPORTA e é a da regra inviolável 5: a auditoria entra PRIMEIRO,
 * dentro da mesma transação. Fora dela, uma falha no meio deixaria dado apagado
 * sem registro de quem apagou; depois dela, uma falha deixaria registro de uma
 * exclusão que não aconteceu. Dentro e antes é o único arranjo em que as duas
 * coisas são verdade juntas.
 *
 * A TRILHA NÃO GUARDA O DADO. `dadosAntes` leva contagens e o motivo — provar
 * que havia dado pessoal sem virar uma cópia dele em texto puro numa tabela que
 * existe justamente para ser exportada em auditoria (regra 8).
 *
 * O que NÃO é tocado, de propósito: `AuditLog`, `ConsentimentoLGPD` e
 * `SolicitacaoLGPD`. São a prova de que o pedido foi atendido, e a regra 6
 * (models de trilha sem `@relation`) existe exatamente para que apagar o titular
 * não leve a prova junto.
 */
export async function anonimizarTitular(entrada: {
  readonly clienteId: string;
  readonly motivo: string;
}): Promise<ResultadoAnonimizacao> {
  const { empresaId, usuarioId } = contextoTenantAtual();

  // A extension injeta `empresaId` — id de outro tenant simplesmente não é
  // encontrado, e a recusa é "não existe", não "sem permissão".
  const cliente = await prisma.cliente.findFirst({
    where: { id: entrada.clienteId },
    select: { id: true, deletedAt: true },
  });
  if (!cliente) throw new Error("Cliente não encontrado.");
  if (cliente.deletedAt) {
    throw new Error("Este titular já foi anonimizado — a operação não se repete.");
  }

  const [conversas, identidades, notas] = await Promise.all([
    prisma.conversa.findMany({ where: { clienteId: cliente.id }, select: { id: true } }),
    prisma.identidadeCanal.findMany({ where: { clienteId: cliente.id }, select: { id: true } }),
    prisma.notaCliente.findMany({ where: { clienteId: cliente.id }, select: { id: true } }),
  ]);
  const idsDeConversa = conversas.map((c) => c.id);

  const mensagens =
    idsDeConversa.length === 0
      ? 0
      : await prisma.mensagem.count({ where: { conversaId: { in: idsDeConversa } } });

  const agora = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.auditLog.create({
      data: {
        empresaId,
        usuarioId: usuarioId ?? null,
        acao: "titular.anonimizar" satisfies AcaoAuditada,
        entidade: "Cliente",
        entidadeId: cliente.id,
        dadosAntes: redigirParaTrilha({
          motivo: entrada.motivo,
          conversas: conversas.length,
          identidades: identidades.length,
          notas: notas.length,
          mensagens,
        }) as object,
        dadosDepois: { anonimizadoEm: agora.toISOString() },
      },
    });

    // `updateMany` e não `update` em toda parte: só ele aceita o `where` que a
    // extension complementa com o tenant, e a contagem devolvida confirma o que
    // de fato mudou.
    await tx.cliente.updateMany({
      where: { id: cliente.id, deletedAt: null },
      data: {
        nome: NOME_ANONIMO,
        telefone: null,
        email: null,
        cpf: null,
        cnpj: null,
        razaoSocial: null,
        dataNascimento: null,
        // Campo `Json?` não aceita `null` de JavaScript para dizer "coluna NULL":
        // o Prisma exige este sentinela.
        endereco: Prisma.JsonNull,
        observacoes: null,
        deletedAt: agora,
      },
    });

    // `valor` é obrigatório e único por (tenant, tipo, valor): carrega o id da
    // própria linha, que é único e não diz nada sobre a pessoa.
    for (const i of identidades) {
      await tx.identidadeCanal.updateMany({
        where: { id: i.id },
        data: { valor: `anonimo:${i.id}`, deletedAt: agora },
      });
    }

    await tx.notaCliente.updateMany({
      where: { clienteId: cliente.id },
      data: { texto: TEXTO_REMOVIDO, deletedAt: agora },
    });

    if (idsDeConversa.length > 0) {
      // O TEXTO DA MENSAGEM É O DADO PESSOAL. Marcar `deletedAt` e deixar o
      // corpo no banco não anonimiza nada: o CPF que o cliente digitou continua
      // lá, legível para qualquer consulta que esqueça o filtro — e várias
      // esquecem.
      await tx.mensagem.updateMany({
        where: { conversaId: { in: idsDeConversa } },
        data: { texto: TEXTO_REMOVIDO, deletedAt: agora },
      });
      await tx.conversa.updateMany({
        where: { id: { in: idsDeConversa } },
        data: { deletedAt: agora },
      });
    }
  });

  return {
    clienteId: cliente.id,
    conversas: conversas.length,
    mensagens,
    identidades: identidades.length,
    notas: notas.length,
  };
}
