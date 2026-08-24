"use client";

import { useActionState, useState, type ReactNode } from "react";

import { Badge, Icone, cn, formatarRelativo } from "@mensvra/ui";

import {
  assumirConversaAction,
  devolverConversaAction,
  reabrirConversaAction,
  type EstadoAtendimento,
} from "@/modules/atendimento/actions";

import { EncerrarConversa } from "./EncerrarConversa";
import { EtiquetasDaConversa, type EtiquetaDaInbox } from "./EtiquetasDaConversa";
import { ReguaDeEspera } from "./ReguaDeEspera";
import {
  CANAIS,
  ESTADOS,
  PRAZOS,
  type EstadoConversa,
  type SituacaoPrazo,
  type TipoCanal,
} from "./vocabulario";

/**
 * O cabeçalho da conversa aberta: quem é, por onde fala, de que fila veio, em
 * que situação está o prazo, como está etiquetada e o que dá para fazer agora.
 *
 * DUAS LINHAS, E ISSO É CORREÇÃO DE BUG, NÃO ESTÉTICA. A versão anterior punha
 * tudo numa linha `flex-wrap` só: título com `flex-1`, dois selos, a régua (168px
 * mínimos) e quatro botões. Com `flex-1` sem base mínima, o título era o único
 * item que cedia — e cedia até o nada: a 1440px, com a lista e o contato ao
 * lado, o nome do cliente virava "+…" e a linha de canal/fila quebrava palavra
 * por palavra, uma por linha. Agora:
 *
 *   linha 1 — identidade (com base mínima de 220px, que força a quebra antes
 *             do colapso) e as ações, nas pontas;
 *   linha 2 — estado, prazo, régua de espera e etiquetas.
 *
 * NO CELULAR, SÓ A AÇÃO PRIMÁRIA FICA À VISTA. Quatro botões (Contato,
 * Transferir, Assumir, Encerrar) em 390px viravam duas linhas e o cabeçalho
 * comia um terço da tela antes da primeira bolha. "Assumir" — o que o
 * atendente faz ao abrir a conversa — continua exposto; o resto abre por
 * "Mais". É UM conjunto de elementos, reordenado por CSS: duplicar os botões
 * para cada largura duplicaria os formulários e os modais por trás deles.
 *
 * As ações são decididas pelo ESTADO, não empilhadas todas com metade
 * desabilitada: botão cinza obriga o operador a descobrir por tentativa por que
 * não pode clicar. Cada estado mostra só o que faz sentido a partir dele.
 *
 * É client component porque perder a corrida do claim ("já foi assumida por
 * outra pessoa") é caminho normal entre dois atendentes, e precisa aparecer
 * como aviso aqui — não como tela de erro.
 *
 * ENCERRAR NÃO É UM BOTÃO DE AÇÃO DIRETA: é `EncerrarConversa`, que abre a
 * escolha do motivo — encerramento sem motivo deixa o relatório do mês cego.
 */

/** Botão de ação com estado próprio, para o erro nascer ao lado do clique. */
function AcaoComEstado({
  action,
  conversaId,
  rotulo,
  variante,
}: {
  readonly action: (
    prev: EstadoAtendimento,
    fd: FormData,
  ) => Promise<EstadoAtendimento>;
  readonly conversaId: string;
  readonly rotulo: string;
  readonly variante?: "primario";
}) {
  const [estado, enviar, pendente] = useActionState<EstadoAtendimento, FormData>(action, {});

  return (
    <form action={enviar} className="flex items-center gap-2">
      <input type="hidden" name="id" value={conversaId} />
      <button
        type="submit"
        disabled={pendente}
        className={`ie-botao${variante === "primario" ? " ie-botao--primario" : ""}`}
      >
        {pendente ? "…" : rotulo}
      </button>
      {estado.erro ? (
        <span role="alert" className="text-[11px] text-atencao">
          {estado.erro}
        </span>
      ) : null}
    </form>
  );
}

export function BarraDaConversa({
  conversa,
  slotContato,
  podeAssumir,
  podeDevolver,
  motivos,
  etiquetas,
  catalogoDeEtiquetas,
  agora,
}: {
  readonly conversa: {
    readonly id: string;
    readonly estado: string;
    readonly cliente: { readonly nome: string };
    readonly canal: { readonly tipo: string; readonly nome: string };
    readonly atendente: { readonly nome: string } | null;
    readonly fila: { readonly nome: string } | null;
    readonly situacaoPrazo: SituacaoPrazo;
    readonly prazoPrimeiraRespostaEm: Date | null;
    readonly criadoEm: Date;
    readonly primeiraRespostaEm: Date | null;
  };
  readonly podeAssumir: boolean;
  /**
   * Decidido por `podeDevolverParaFila` do núcleo, na página — a MESMA
   * função que a server action consulta. A barra não recalcula: quando ela
   * recalculava (`estado === "humano" && souOAtendente`), a tela e o endpoint
   * divergiram e o endpoint ficou aberto.
   */
  readonly podeDevolver: boolean;
  readonly motivos: readonly { readonly id: string; readonly nome: string }[];
  readonly etiquetas: readonly EtiquetaDaInbox[];
  readonly catalogoDeEtiquetas: readonly EtiquetaDaInbox[];
  /** Instante da renderização, vindo de quem renderiza (ver `ReguaDeEspera`). */
  readonly agora: Date;
  /**
   * O acesso ao contato onde a terceira coluna não cabe.
   *
   * Entra como slot em vez de a barra montar a gaveta: assim ela continua
   * conhecendo só o NOME do cliente, e não o telefone, o e-mail e as
   * identidades por canal — que é o que a mantém uma barra e não um painel.
   */
  readonly slotContato?: ReactNode;
}) {
  const canal = CANAIS[conversa.canal.tipo as TipoCanal];
  const estado = ESTADOS[conversa.estado as EstadoConversa];
  const prazo = PRAZOS[conversa.situacaoPrazo];

  // Só vale abaixo de `sm`: o botão que o alterna some a partir daí e as
  // ações secundárias ficam sempre à vista.
  const [maisAberto, setMaisAberto] = useState(false);
  const mostrarAssumir = conversa.estado === "fila_humano" && podeAssumir;

  // Uma string só, e não nós soltos com " · " entre eles: dentro de um `<p>`
  // flexível cada nó de texto virava um item que quebrava sozinho, e a linha
  // "WhatsApp · fila Televendas · com Bruno" saía empilhada em seis linhas.
  const origem = [
    `${canal.rotulo} · ${conversa.canal.nome}`,
    // A fila responde "por que esta conversa é minha" — e é ela que define o
    // prazo prometido. Escondê-la aqui obrigaria a voltar para a lista só
    // para conferir.
    conversa.fila ? `fila ${conversa.fila.nome}` : null,
    conversa.atendente ? `com ${conversa.atendente.nome}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const prazoUrgente =
    conversa.situacaoPrazo === "estourado" || conversa.situacaoPrazo === "perto_do_estouro";

  return (
    <header className="flex flex-col gap-2.5 border-b border-borda bg-superficie px-4 py-3">
      {/* ───────────────────────────── linha 1: quem é · o que fazer */}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-[220px]">
          <h1 className="truncate font-display text-[15px] font-bold tracking-[-0.02em] text-texto">
            {conversa.cliente.nome}
          </h1>
          <p
            className="flex min-w-0 items-center gap-1.5 text-[11px] text-texto-fraco"
            title={origem}
          >
            <Icone nome={canal.icone} className="shrink-0" aria-hidden />
            <span className="truncate">{origem}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* A primária vem primeiro no DOM (é a primeira que o leitor de tela
              encontra e a única à vista no celular) e por último no desktop
              (`sm:order-last`), onde a convenção põe a ação principal na ponta
              direita. */}
          {mostrarAssumir ? (
            <div className="sm:order-last">
              <AcaoComEstado
                action={assumirConversaAction}
                conversaId={conversa.id}
                rotulo="Assumir"
                variante="primario"
              />
            </div>
          ) : null}

          {/* O `sm:hidden` fica num invólucro, e não no botão: `.ie-botao` do
              chassi declara `display: inline-flex` e a folha dele carrega
              DEPOIS do Tailwind (ordem obrigatória — ver `app/layout.tsx`),
              então uma utilitária de `display` no mesmo elemento perde. */}
          <span className="sm:hidden">
            <button
              type="button"
              onClick={() => setMaisAberto((a) => !a)}
              aria-expanded={maisAberto}
              aria-controls={`acoes-${conversa.id}`}
              className="ie-botao"
            >
              <Icone nome={maisAberto ? "fechar" : "mais"} aria-hidden />
              {maisAberto ? "Menos" : "Mais"}
            </button>
          </span>

          <div
            id={`acoes-${conversa.id}`}
            className={cn(
              "flex-wrap items-center gap-2",
              // Fechado: some no celular, aparece a partir de `sm`. Aberto:
              // ocupa a linha inteira abaixo da primária, em qualquer largura.
              maisAberto ? "flex w-full sm:w-auto" : "hidden sm:flex",
            )}
          >
            {slotContato}

            {/* Devolver só aparece para quem está atendendo: um atendente tirar a
                conversa da mão de outro é decisão de supervisão, não de inbox. */}
            {podeDevolver ? (
              <AcaoComEstado
                action={devolverConversaAction}
                conversaId={conversa.id}
                rotulo="Devolver à fila"
              />
            ) : null}

            {conversa.estado === "encerrada" ? (
              <AcaoComEstado
                action={reabrirConversaAction}
                conversaId={conversa.id}
                rotulo="Reabrir"
              />
            ) : (
              <EncerrarConversa conversaId={conversa.id} motivos={motivos} />
            )}
          </div>
        </div>
      </div>

      {/* ───────────────────── linha 2: em que pé está · como está marcada */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tom={estado.tom}>{estado.rotulo}</Badge>

          {/* Ao contrário da lista, aqui o prazo aparece SEMPRE, inclusive
              "sem prazo" e "já respondida": são duas pílulas em UMA tela, não em
              cem linhas, e a pergunta "esta conversa tem compromisso?" é a que o
              atendente faz antes de decidir se responde agora ou termina a outra. */}
          <Badge
            tom={prazo.tom}
            title={
              conversa.prazoPrimeiraRespostaEm
                ? `${prazo.rotulo} · ${formatarRelativo(conversa.prazoPrimeiraRespostaEm)}`
                : prazo.rotulo
            }
          >
            {prazoUrgente && conversa.prazoPrimeiraRespostaEm
              ? `${prazo.rotulo} ${formatarRelativo(conversa.prazoPrimeiraRespostaEm)}`
              : prazo.rotulo}
          </Badge>
        </div>

        <ReguaDeEspera
          esperandoDesde={conversa.criadoEm}
          prazoEm={conversa.prazoPrimeiraRespostaEm}
          respondidaEm={conversa.primeiraRespostaEm}
          agora={agora}
          // Sem `hidden sm:flex`. A régua responde "há quanto tempo este
          // cliente espera, contra o prazo prometido" — e quem mais precisa
          // dessa resposta é o vendedor em campo, que atende pelo celular e era
          // justamente quem não a via. Ela ocupa uma linha própria no estreito,
          // e essa linha vale mais que o espaço que economizava.
          className="w-full sm:w-auto"
        />

        {/* As etiquetas fecham a linha pela direita; quando não cabem, descem
            para a linha seguinte inteiras — nunca espremem a régua. */}
        <div className="min-w-0 sm:ml-auto">
          <EtiquetasDaConversa
            conversaId={conversa.id}
            aplicadas={etiquetas}
            catalogo={catalogoDeEtiquetas}
          />
        </div>
      </div>
    </header>
  );
}
