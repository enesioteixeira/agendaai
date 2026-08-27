"use client";

import { useActionState } from "react";

import { Campo, Entrada, ErroDoFormulario } from "@/componentes/Campo";

import { aceitarConviteAction, type EstadoAceite } from "./convites-actions";

// Conta nova: nome + criação de senha. Conta existente: a senha ATUAL do dono
// — o link do convite não vale como credencial de quem já tem conta (decisão
// de segurança em packages/db/src/identidade/convites.ts).
export function AceitarConviteForm({
  token,
  emailJaCadastrado,
}: {
  readonly token: string;
  readonly emailJaCadastrado: boolean;
}) {
  const [estado, action, pending] = useActionState<EstadoAceite, FormData>(
    aceitarConviteAction,
    {},
  );

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />

      {emailJaCadastrado ? (
        <Campo rotulo="Senha da sua conta">
          <Entrada
            name="senha"
            type="password"
            required
            minLength={8}
            autoComplete="current-password"
          />
        </Campo>
      ) : (
        <>
          <Campo rotulo="Seu nome">
            <Entrada name="nome" required autoComplete="name" defaultValue={estado.valores?.nome} />
          </Campo>
          <Campo rotulo="Crie uma senha" dica="Mínimo de 8 caracteres.">
            <Entrada name="senha" type="password" required minLength={8} autoComplete="new-password" />
          </Campo>
        </>
      )}

      <ErroDoFormulario>{estado.erro}</ErroDoFormulario>

      <button
        type="submit"
        disabled={pending}
        className="ie-botao ie-botao--primario mt-1 w-full justify-center"
      >
        {pending
          ? "Entrando…"
          : emailJaCadastrado
            ? "Confirmar senha e aceitar"
            : "Criar conta e entrar"}
      </button>
    </form>
  );
}
