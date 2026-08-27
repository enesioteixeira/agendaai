"use client";

import { useActionState, useState } from "react";

import { Botao } from "@mensvra/ui";

import { Campo, Entrada, ErroDoFormulario, Selecao } from "@/componentes/Campo";

import { convidarAction, type EstadoConvite } from "./convites-actions";

/**
 * Convidar alguém para a equipe: e-mail e papel, e o link que sai.
 *
 * O LINK É ENTREGUE AQUI, NA TELA, e não por e-mail — o módulo de e-mail é da
 * Fase D. Enquanto isso, quem convida copia o link e manda por onde quiser. O
 * botão de copiar confirma ("Copiado") em vez de ficar mudo: `clipboard.writeText`
 * não tem feedback visual nenhum, e o gesto mais comum depois de um botão de
 * copiar silencioso é clicar de novo, em dúvida.
 */
export function ConvidarForm({
  papeis,
}: {
  readonly papeis: readonly { readonly id: string; readonly nome: string }[];
}) {
  const [estado, action, pending] = useActionState<EstadoConvite, FormData>(convidarAction, {});
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    if (!estado.linkConvite) return;
    try {
      await navigator.clipboard.writeText(estado.linkConvite);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2200);
    } catch {
      /* sem clipboard (http sem TLS, permissão negada): o link continua selecionável no <code> */
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <form
        action={action}
        className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px_auto] sm:items-end"
      >
        <Campo rotulo="E-mail de quem entra">
          <Entrada
            name="email"
            type="email"
            required
            autoComplete="off"
            placeholder="pessoa@empresa.com.br"
          />
        </Campo>

        <Campo rotulo="Papel">
          <Selecao name="papelId" required>
            {papeis.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </Selecao>
        </Campo>

        <Botao type="submit" variante="primario" disabled={pending}>
          {pending ? "Gerando…" : "Gerar convite"}
        </Botao>
      </form>

      <ErroDoFormulario>{estado.erro}</ErroDoFormulario>

      {estado.linkConvite ? (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-2 border border-sucesso/40 bg-sucesso-fraco p-3"
        >
          <p className="text-[12.5px] leading-snug text-texto">
            <strong className="font-semibold">Convite criado para {estado.emailConvidado}.</strong>{" "}
            Vale por 7 dias. Envie este link para a pessoa:
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-2 border border-borda bg-superficie px-2.5 py-1.5 font-dado text-[11.5px] text-texto">
              {estado.linkConvite}
            </code>
            <Botao icone={copiado ? "check" : undefined} onClick={copiar}>
              {copiado ? "Copiado" : "Copiar link"}
            </Botao>
          </div>
          <p className="text-[11.5px] text-texto-fraco">
            O envio automático por e-mail entra com o módulo de e-mail; até lá, o link é entregue
            por você.
          </p>
        </div>
      ) : null}
    </div>
  );
}
