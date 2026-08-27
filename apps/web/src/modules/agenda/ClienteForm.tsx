"use client";

import { useActionState } from "react";

import { Botao } from "@mensvra/ui";

import {
  Campo,
  Entrada,
  ErroDoFormulario,
  LinhaDeCampos,
} from "@/componentes/Campo";

import { clienteCriarAction, type EstadoAgendaForm } from "./actions";

export function ClienteForm() {
  const [estado, action, pending] = useActionState<EstadoAgendaForm, FormData>(
    clienteCriarAction,
    {},
  );

  return (
    // Sem moldura própria: o único lugar que o usa é o `PainelRevelavel` de
    // Contatos, que já é o cartão.
    <form action={action} className="flex flex-col gap-3">
      <LinhaDeCampos>
        <Campo rotulo="Nome">
          <Entrada name="nome" required placeholder="Ana Souza" />
        </Campo>
        <Campo rotulo="WhatsApp / telefone">
          <Entrada name="telefone" inputMode="tel" placeholder="11999998888" />
        </Campo>
      </LinhaDeCampos>

      <Campo rotulo="E-mail" dica="Opcional.">
        <Entrada name="email" type="email" autoComplete="off" />
      </Campo>

      <div className="flex flex-wrap items-center gap-3">
        <Botao type="submit" variante="primario" disabled={pending}>
          {pending ? "Salvando…" : "Adicionar contato"}
        </Botao>
        <ErroDoFormulario>{estado.erro}</ErroDoFormulario>
      </div>
    </form>
  );
}
