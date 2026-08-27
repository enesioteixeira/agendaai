import Link from "next/link";

import { consultarConvite } from "@mensvra/db";

import { MolduraDeEntrada } from "@/componentes/MolduraDeEntrada";
import { AceitarConviteForm } from "@/modules/identidade/AceitarConviteForm";

/**
 * Página pública de aceite de convite — a primeira tela que um membro novo da
 * equipe vê do produto. Por isso ela veste a `MolduraDeEntrada`, e não mais um
 * `<main>` com `font-family: system-ui`.
 *
 * O token do link É a credencial (32 bytes aleatórios, 7 dias, hash no banco).
 * Token inválido/expirado mostra aviso — nunca detalhe do porquê, para não
 * vazar a existência de um convite.
 */
export default async function ConvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const convite = await consultarConvite(token);

  const rodape = (
    <>
      Já tem conta?{" "}
      <Link href="/login" className="font-medium text-acento underline-offset-4 hover:underline">
        Entrar
      </Link>
    </>
  );

  if (!convite) {
    return (
      <MolduraDeEntrada
        titulo="Este convite não vale mais"
        descricao="O link não existe, expirou ou já foi usado. Cada convite vale por 7 dias e serve uma vez."
        rodape={rodape}
      >
        <div className="rounded-2 border border-borda bg-superficie p-4 text-[13px] leading-relaxed text-texto-suave">
          Peça um convite novo a quem administra o painel da sua empresa — ele gera o link em{" "}
          <span className="text-texto">Ajustes → Equipe</span> e o envia para você.
        </div>
      </MolduraDeEntrada>
    );
  }

  return (
    <MolduraDeEntrada
      titulo="Você foi convidado"
      descricao={
        <>
          <strong className="font-semibold text-texto">{convite.empresaNome}</strong> convidou{" "}
          <strong className="font-semibold text-texto">{convite.email}</strong> para entrar como{" "}
          <strong className="font-semibold text-texto">{convite.papelNome}</strong>.
        </>
      }
      rodape={rodape}
    >
      {convite.emailJaCadastrado ? (
        <p className="mb-4 rounded-2 border border-borda bg-superficie-2 px-3 py-2 text-[12.5px] leading-snug text-texto-suave">
          Esse e-mail já tem conta no Mensvra Channel. Ao aceitar, a empresa é adicionada ao seu
          acesso — confirme com a senha que você já usa.
        </p>
      ) : null}
      <AceitarConviteForm token={token} emailJaCadastrado={convite.emailJaCadastrado} />
    </MolduraDeEntrada>
  );
}
