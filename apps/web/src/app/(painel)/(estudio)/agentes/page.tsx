import Link from "next/link";
import { redirect } from "next/navigation";

import { temEscopo, crypto as cryptoCore } from "@mensvra/core";
import { prisma, runWithTenant } from "@mensvra/db";
import { Badge, EstadoVazio, Icone, formatarDataHora } from "@mensvra/ui";

import { CabecalhoDaTela } from "@/componentes/CabecalhoDaTela";
import { GatilhoRevelavel, PainelRevelavel, Revelavel } from "@/componentes/Revelavel";
import { FormChaveIa } from "@/modules/agentes/FormChaveIa";
import { FormNovoAgente } from "@/modules/agentes/FormAgente";
import { alternarAgenteAction } from "@/modules/agentes/actions";
import { lerSessao } from "@/lib/sessao";

const { decifrarSegredo } = cryptoCore;

const CHAVE_ILEGIVEL =
  "A chave está gravada mas não abre — a ENCRYPTION_KEY mudou desde que ela foi salva. Cadastre a chave de novo abaixo.";

/** A credencial ainda abre com a chave de cifra atual? O valor não sai daqui. */
function chaveAbre(credenciaisCifradas: string): boolean {
  try {
    return Boolean((JSON.parse(decifrarSegredo(credenciaisCifradas)) as { apiKey?: string }).apiKey);
  } catch {
    return false;
  }
}

export const dynamic = "force-dynamic";

/**
 * A LISTA DE AGENTES — e só a lista.
 *
 * O que esta página fazia antes era editar a persona num `<textarea>` embutido
 * no item da lista, e publicar por um botão ao lado. Isso deixava a tela sendo
 * duas coisas ao mesmo tempo: um índice do que existe e um editor do que está
 * aberto — e nenhuma das duas cabia direito, tanto que ferramentas, bases,
 * horário e handoff simplesmente não tinham onde entrar.
 *
 * Agora a lista responde "o que eu tenho e o que está no ar", e cada item leva ao
 * Estúdio, onde há espaço para as cinco abas.
 */
export default async function AgentesPage() {
  const sessao = await lerSessao();
  if (!sessao) redirect("/login");

  if (!temEscopo(sessao, "config:canais")) {
    return (
      <div className="p-6">
        <EstadoVazio
          icone="escudo"
          titulo="Sem acesso"
          descricao="Seu papel não configura agentes. Peça a um administrador o escopo config:canais."
        />
      </div>
    );
  }

  const { agentes, chaves } = await runWithTenant(
    { empresaId: sessao.empresaId, usuarioId: sessao.usuarioId },
    async () => ({
      agentes: await prisma.agenteIA.findMany({
        where: { deletedAt: null },
        orderBy: { criadoEm: "asc" },
        include: { versoes: { orderBy: { numero: "desc" } } },
      }),
      // A credencial cifrada ENTRA no select, e só aqui: é preciso tentar
      // abri-la para saber se ela ainda serve. Uma chave gravada com uma
      // ENCRYPTION_KEY que depois mudou continua no banco, e a tela dizia
      // "configurada" sobre um segredo que ninguém consegue ler — o agente
      // então respondia com a mensagem de transbordo e o dono não tinha como
      // saber por quê. Aconteceu.
      //
      // O valor decifrado NÃO sai deste componente: vira um booleano. O que não
      // atravessa a fronteira não vaza em log nem em erro serializado.
      chaves: await prisma.integracaoExterna.findMany({
        where: { categoria: "ia" },
        select: { tipo: true, ultimoErro: true, credenciaisCifradas: true },
      }),
    }),
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6">
      {/* A criação mora atrás do botão do cabeçalho e abre sozinha quando ainda
          não há agente nenhum: no primeiro dia a tela convida; depois, a lista
          é o assunto e o formulário não ocupa o fim da página. */}
      <Revelavel abertoInicialmente={agentes.length === 0}>
        <CabecalhoDaTela
          titulo="Agentes de IA"
          descricao={
            <>
              Um agente atende no seu lugar quando ninguém está disponível. Você escreve quem ele
              é; ele responde dentro desse papel.{" "}
              <strong className="font-semibold text-texto">Publicar congela a versão</strong> —
              quem já está conversando termina com a persona com que começou.
            </>
          }
          acoes={<GatilhoRevelavel icone="agente">Novo agente</GatilhoRevelavel>}
        />
        <PainelRevelavel
          titulo="Novo agente"
          descricao="Ele nasce em rascunho e não atende ninguém até você publicar."
        >
          <FormNovoAgente />
        </PainelRevelavel>
      </Revelavel>

      <FormChaveIa
        configurados={chaves.map((c) => c.tipo)}
        erros={Object.fromEntries(
          chaves.map((c) => [
            c.tipo,
            c.ultimoErro ?? (chaveAbre(c.credenciaisCifradas) ? null : CHAVE_ILEGIVEL),
          ]),
        )}
      />

      {agentes.length === 0 ? (
        <EstadoVazio
          icone="agente"
          titulo="Nenhum agente ainda"
          descricao="Crie o primeiro em “Novo agente”, acima. Ele nasce em rascunho e não atende ninguém até você publicar."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {agentes.map((a) => {
            const publicada = a.versoes.find((v) => v.status === "publicada");
            const rascunho = a.versoes.find((v) => v.status === "rascunho");
            const abrir = rascunho ?? publicada;

            return (
              <li
                key={a.id}
                className="flex flex-wrap items-center gap-3 rounded-2 border border-borda bg-superficie px-4 py-3 transition-colors hover:border-borda-forte"
              >
                <Link
                  href={`/agentes/${abrir?.id ?? a.id}`}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-2 bg-roxo-fraco text-roxo">
                    <Icone nome="agente" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold text-texto">
                      {a.nome}
                    </span>
                    <span className="block text-[11px] text-texto-fraco">
                      {publicada?.publicadaEm
                        ? `no ar desde ${formatarDataHora(publicada.publicadaEm)}`
                        : "nunca publicado"}
                      {rascunho ? ` · rascunho v${rascunho.numero}` : ""}
                    </span>
                  </span>
                </Link>

                {publicada ? (
                  <Badge tom="sucesso">v{publicada.numero} no ar</Badge>
                ) : (
                  <Badge tom="neutro">rascunho</Badge>
                )}
                {a.ativo ? null : <Badge tom="atencao">desligado</Badge>}

                <form action={alternarAgenteAction}>
                  <input type="hidden" name="id" value={a.id} />
                  <input type="hidden" name="ativar" value={a.ativo ? "0" : "1"} />
                  <button type="submit" className="ie-botao">
                    {a.ativo ? "Desligar" : "Ligar"}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}

      <p className="rounded-2 border border-borda bg-superficie-2 p-3 text-[12px] leading-relaxed text-texto-suave">
        <strong className="font-semibold text-texto">Como colocar no ar:</strong> salve a chave,
        publique uma versão do agente e escolha esse agente em{" "}
        <Link href="/configuracoes/canais" className="text-acento underline">
          Canais
        </Link>
        . A partir daí ele responde as conversas novas daquele canal. Assumir uma conversa na Inbox
        tira o agente dela na hora — e a IA não volta a responder até você devolvê-la.
      </p>
    </div>
  );
}
