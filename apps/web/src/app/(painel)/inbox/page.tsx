import { redirect } from "next/navigation";

import { temEscopo } from "@mensvra/core";
import { cargaDoTime, esperaPorFila, listarFilas, runWithTenant } from "@mensvra/db";
import { EstadoVazio, Icone } from "@mensvra/ui";

import { PainelDoTime } from "@/modules/inbox/PainelDoTime";
import { PulsoDaInbox } from "@/modules/inbox/PulsoDaInbox";
import { ListaDeConversas } from "@/modules/inbox/ListaDeConversas";
import { lerFiltros } from "@/modules/inbox/filtros";
import { lerSessao } from "@/lib/sessao";

// Inbox sem conversa aberta: a lista viva à esquerda, convite a escolher no meio.
export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sessao = await lerSessao();
  if (!sessao) redirect("/login");

  if (!temEscopo(sessao, "atendimento:responder")) {
    return (
      <div className="p-6">
        <EstadoVazio
          icone="escudo"
          titulo="Sem acesso à inbox"
          descricao="Seu papel não atende conversas. Peça a um administrador o escopo atendimento:responder."
        />
      </div>
    );
  }

  const params = await searchParams;
  // As filas são lidas ANTES dos filtros porque `lerFiltros` usa a lista para
  // descartar um `?fila=` que não é deste tenant — sem isso, um id colado de
  // outra empresa mostraria "nenhuma conversa" como se a fila estivesse vazia.
  // O painel do time só é LIDO por quem pode vê-lo. O guard não é da tela: as
  // duas agregações não chegam a rodar para quem não supervisiona, então o
  // escopo economiza consulta além de fechar a porta.
  const supervisiona = temEscopo(sessao, "atendimento:supervisionar");

  const { filas, supervisao } = await runWithTenant(
    { empresaId: sessao.empresaId, usuarioId: sessao.usuarioId },
    async () => ({
      filas: await listarFilas(),
      supervisao: supervisiona
        ? { filas: await esperaPorFila(), time: await cargaDoTime() }
        : null,
    }),
  );
  const filtros = lerFiltros(params, filas);
  // O número que o resumo do celular mostra fechado. Calculado aqui e não
  // dentro do `<summary>` para o painel e a tira contarem a mesma coisa.
  const atrasadasNoTotal = supervisao?.filas.reduce((s, f) => s + f.estourando, 0) ?? 0;

  return (
    // No celular só a LISTA aparece: o convite "selecione uma conversa" ao lado
    // não tem lado nenhum numa tela de 390px, e ocuparia a altura toda dizendo
    // ao usuário para fazer algo que ele já está fazendo.
    <div
      className={`grid h-full grid-cols-1 overflow-hidden lg:grid-cols-[340px_1fr] ${
        supervisao ? "grid-rows-[auto_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]" : ""
      }`}
    >
      <PulsoDaInbox />

      {/*
        NO CELULAR o painel do time não teria onde aparecer: a coluna do meio é
        `lg:` e some. Como o dono e o supervisor são justamente quem abre o
        produto no telefone para perguntar "como está a operação agora",
        escondê-los ali seria repetir o erro que o painel do contato tinha.
        `<details>` nativo: sem estado, sem JS, e fechado por padrão para a
        lista continuar sendo o assunto principal da tela. O resumo carrega o
        número urgente, então ele já responde antes de ser aberto.
      */}
      {supervisao ? (
        <details className="border-b border-borda bg-superficie lg:hidden">
          <summary className="cursor-pointer list-none px-4 py-2.5 text-[12.5px] font-medium text-texto marker:content-['']">
            <span className="flex items-center gap-2">
              <Icone nome="pessoas" aria-hidden />
              <span className="flex-1">O time agora</span>
              {atrasadasNoTotal > 0 ? (
                <span className="font-dado text-[12px] font-semibold tabular-nums text-perigo">
                  {atrasadasNoTotal} atrasada{atrasadasNoTotal === 1 ? "" : "s"}
                </span>
              ) : (
                <span className="text-[11.5px] text-texto-fraco">no prazo</span>
              )}
            </span>
          </summary>
          <div className="max-h-[60vh] overflow-y-auto border-t border-borda barra-fina">
            <PainelDoTime filas={supervisao.filas} time={supervisao.time} />
          </div>
        </details>
      ) : null}
      <ListaDeConversas
        filtros={filtros}
        filas={filas}
        empresaId={sessao.empresaId}
        usuarioId={sessao.usuarioId}
      />
      {/*
        Sem conversa aberta, este espaço mostra o TIME para quem supervisiona e
        o convite de sempre para quem não supervisiona. É o mesmo pixel
        respondendo à pergunta de cada papel: o atendente escolhe uma conversa,
        o gerente olha a operação.
      */}
      <section
        aria-label={supervisao ? "Visão do time" : "Conversa"}
        className={
          supervisao
            ? "hidden min-h-0 bg-fundo lg:block"
            : "hidden min-h-0 place-items-center bg-fundo p-6 lg:grid"
        }
      >
        {supervisao ? (
          <PainelDoTime filas={supervisao.filas} time={supervisao.time} />
        ) : (
          <EstadoVazio
            icone="conversa"
            titulo="Selecione uma conversa"
            descricao="Escolha uma conversa à esquerda para ler o histórico e responder."
          />
        )}
      </section>
    </div>
  );
}
