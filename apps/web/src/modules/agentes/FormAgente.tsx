"use client";

// O editor embutido de versão saiu daqui quando o Estúdio nasceu: persona,
// provedor, ferramentas, bases, limites e playground não cabiam num item de
// lista, e mantê-lo vivo criaria dois lugares para editar a mesma versão — que
// é como uma delas passa a divergir em silêncio.

import { useActionState } from "react";

import { Botao } from "@mensvra/ui";

import { criarAgenteAction, type EstadoAgente } from "./actions";


const EXEMPLO_PERSONA =
  "Você é a Ana, atendente da Barbearia Central. Fale de forma simples e direta, " +
  "sem formalidade excessiva. Responda dúvidas sobre serviços e preços, e quando o " +
  "cliente quiser fechar, monte o pedido e peça confirmação antes de gerar a cobrança.";

export function FormNovoAgente() {
  const [estado, action, enviando] = useActionState<EstadoAgente, FormData>(criarAgenteAction, {});

  return (
    // Sem moldura própria: o formulário vive dentro do `PainelRevelavel` da
    // lista, que já é o cartão — cartão dentro de cartão é ruído.
    <form action={action} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="nome" className="text-[12px] font-semibold text-texto-suave">
          Nome do agente
        </label>
        <input
          id="nome"
          name="nome"
          required
          minLength={2}
          maxLength={60}
          placeholder="Ex.: Atendente da loja"
          className="rounded-2 border border-borda bg-superficie-2 px-3 py-2 text-[13px] outline-none focus:border-acento"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="persona" className="text-[12px] font-semibold text-texto-suave">
          Persona — quem ele é e como fala
        </label>
        <textarea
          id="persona"
          name="persona"
          required
          minLength={20}
          maxLength={8000}
          rows={6}
          placeholder={EXEMPLO_PERSONA}
          className="resize-y rounded-2 border border-borda bg-superficie-2 px-3 py-2 text-[13px] leading-snug outline-none placeholder:text-texto-fraco focus:border-acento"
        />
        <p className="text-[11px] text-texto-fraco">
          Escreva como se explicasse o trabalho a uma pessoa nova. O agente nasce em rascunho —
          nada vai ao ar até você publicar.
        </p>
      </div>

      <div className="flex items-center gap-3">
        <Botao type="submit" variante="primario" disabled={enviando}>
          {enviando ? "Criando…" : "Criar agente"}
        </Botao>
        {estado.erro ? (
          <p role="alert" className="text-[12px] text-perigo">
            {estado.erro}
          </p>
        ) : null}
      </div>
    </form>
  );
}
