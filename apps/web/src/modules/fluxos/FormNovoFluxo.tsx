"use client";

import { useActionState } from "react";

import { Botao } from "@mensvra/ui";

import { criarFluxoAction, type EstadoFluxo } from "./actions";

/**
 * Criar um fluxo pede uma coisa só: o nome.
 *
 * Tudo o mais — nó de início, versão 1 em rascunho — o `criarFluxo` monta. Pedir
 * mais aqui empurraria decisões de desenho para antes de existir um canvas onde
 * vê-las, e ninguém escolhe canal de gatilho antes de saber o que o fluxo faz.
 */
export function FormNovoFluxo() {
  const [estado, action, enviando] = useActionState<EstadoFluxo, FormData>(criarFluxoAction, {});

  return (
    // Sem moldura própria: vive dentro do `PainelRevelavel` da lista, que já é
    // o cartão.
    <form action={action} className="flex flex-wrap items-end gap-2">
      <div className="flex min-w-[220px] flex-1 flex-col gap-1">
        <label htmlFor="nome-do-fluxo" className="text-[11px] font-medium text-texto-suave">
          Nome do fluxo
        </label>
        <input
          id="nome-do-fluxo"
          name="nome"
          required
          minLength={2}
          maxLength={60}
          placeholder="Ex.: Atendimento do WhatsApp"
          className="rounded-2 border border-borda bg-superficie-2 px-3 py-2 text-[13px] outline-none placeholder:text-texto-fraco focus:border-acento"
        />
      </div>

      <Botao type="submit" variante="primario" disabled={enviando}>
        {enviando ? "Criando…" : "Criar fluxo"}
      </Botao>

      {estado.erro ? (
        <p role="alert" className="w-full text-[12px] text-perigo">
          {estado.erro}
        </p>
      ) : null}
    </form>
  );
}
