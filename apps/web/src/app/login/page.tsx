import Link from "next/link";

import { MolduraDeEntrada } from "@/componentes/MolduraDeEntrada";
import { cadastroAberto } from "@/lib/flags";
import { LoginForm } from "@/modules/identidade/LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ motivo?: string }>;
}) {
  const { motivo } = await searchParams;

  return (
    <MolduraDeEntrada
      titulo="Entrar"
      descricao="Acesse o painel da sua empresa."
      rodape={
        cadastroAberto() ? (
          <>
            Não tem conta?{" "}
            <Link href="/cadastro" className="font-medium text-acento underline-offset-4 hover:underline">
              Criar agora
            </Link>
          </>
        ) : (
          <>
            Não tem conta? As contas são criadas por convite —{" "}
            <Link href="/cadastro" className="font-medium text-acento underline-offset-4 hover:underline">
              saiba como receber o seu acesso
            </Link>
            .
          </>
        )
      }
    >
      {/* O painel derruba a sessão quando o tenant do JWT não existe mais
          (empresa removida, ambiente recriado). Sem esta explicação, o usuário
          é devolvido ao login sem saber por quê e tenta a mesma senha de novo. */}
      {motivo === "sessao-invalida" ? (
        <div
          role="status"
          className="mb-4 rounded-2 border border-atencao/50 bg-atencao-fraco px-3 py-2 text-[12.5px] leading-relaxed text-texto"
        >
          Sua sessão não vale mais — a empresa vinculada a ela não está mais disponível. Entre de
          novo com outra conta.
        </div>
      ) : null}

      <LoginForm />
    </MolduraDeEntrada>
  );
}
