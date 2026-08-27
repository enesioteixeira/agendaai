"use client";

// TRANSFERIR — a ação que faltava, e a razão de ela ter uma tela própria.
//
// Até aqui o produto respondia "esta conversa está com quem não pode atendê-la"
// com uma frase de erro: "peça para ele devolver para a fila". O supervisor
// tinha de sair do sistema, pedir por WhatsApp, e esperar — enquanto o cliente
// esperava também.
//
// O DESTINO NÃO É UM CAMPO DE TEXTO, é uma lista fechada vinda do servidor: só
// membro ativo da fila DESTA conversa, com vínculo ativo na empresa — o mesmo
// cruzamento que a distribuição automática usa. Oferecer a dedo um destino que
// o roteador recusaria seria a tela abrindo uma porta que o motor fecha.
//
// A CARGA DE CADA UM VEM JUNTO porque a pergunta real não é "quem existe", é
// "quem aguenta mais uma". Um seletor com nomes soltos empurraria a conversa
// para quem já está afogado — que é exatamente o problema que se está tentando
// resolver ao transferir.

import { useActionState, useState } from "react";

import { Botao, Icone, Modal } from "@mensvra/ui";

import { transferirConversaAction, type EstadoAtendimento } from "@/modules/atendimento/actions";

export interface DestinoVisivel {
  readonly usuarioId: string;
  readonly nome: string;
  readonly conversasAbertas: number;
}

export function TransferirConversa({
  conversaId,
  destinos,
}: {
  readonly conversaId: string;
  readonly destinos: readonly DestinoVisivel[];
}) {
  const [aberto, definirAberto] = useState(false);
  const [escolhido, definirEscolhido] = useState<string | null>(null);
  const [estado, agir, enviando] = useActionState<EstadoAtendimento, FormData>(
    transferirConversaAction,
    {},
  );

  // Sem ninguém para receber, o botão não aparece. Um botão que abre um modal
  // vazio é pior que a ausência dele: ele promete uma saída que não existe.
  if (destinos.length === 0) return null;

  return (
    <>
      <Botao onClick={() => definirAberto(true)} title="Passar esta conversa para outro atendente">
        <Icone nome="atualizar" aria-hidden />
        Transferir
      </Botao>

      <Modal
        aberto={aberto}
        titulo="Transferir conversa"
        subtitulo="O prazo do cliente continua o mesmo — transferir não zera o relógio."
        aoFechar={() => definirAberto(false)}
        travado={enviando}
      >
        <form action={agir} className="flex flex-col gap-3">
          <input type="hidden" name="conversaId" value={conversaId} />
          <input type="hidden" name="paraUsuarioId" value={escolhido ?? ""} />

          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-texto-fraco">
              Para quem
            </legend>
            {destinos.map((d) => (
              <label
                key={d.usuarioId}
                className={`flex cursor-pointer items-center gap-3 rounded-2 border px-3 py-2 transition-colors ${
                  escolhido === d.usuarioId
                    ? "border-acento bg-acento-fraco"
                    : "border-borda bg-superficie hover:border-borda-forte"
                }`}
              >
                <input
                  type="radio"
                  name="destino"
                  value={d.usuarioId}
                  checked={escolhido === d.usuarioId}
                  onChange={() => definirEscolhido(d.usuarioId)}
                  className="accent-acento"
                />
                <span className="min-w-0 flex-1 truncate text-[13px] text-texto">{d.nome}</span>
                <span className="shrink-0 font-dado text-[11.5px] tabular-nums text-texto-fraco">
                  {d.conversasAbertas}{" "}
                  {d.conversasAbertas === 1 ? "conversa" : "conversas"}
                </span>
              </label>
            ))}
          </fieldset>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-texto-fraco">
              Motivo <span className="font-normal normal-case tracking-normal">(opcional)</span>
            </span>
            <input
              name="motivo"
              maxLength={140}
              placeholder="ex.: cliente é da carteira do Bruno"
              className="rounded-2 border border-borda bg-superficie px-3 py-2 text-[13px] text-texto placeholder:text-texto-fraco"
            />
            <span className="text-[11px] text-texto-fraco">
              Vira uma nota na conversa. Sem ela, quem recebe não sabe por que a conversa apareceu
              na caixa dele.
            </span>
          </label>

          {estado.erro ? (
            <p role="alert" className="text-[12px] text-perigo">
              {estado.erro}
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            <Botao type="button" onClick={() => definirAberto(false)} disabled={enviando}>
              Cancelar
            </Botao>
            <Botao type="submit" variante="primario" disabled={!escolhido || enviando}>
              {enviando ? "Transferindo…" : "Transferir"}
            </Botao>
          </div>
        </form>
      </Modal>
    </>
  );
}
