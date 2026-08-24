import { notFound, redirect } from "next/navigation";

import { temEscopo } from "@mensvra/core";
import { carregarVersao, runWithTenant } from "@mensvra/db";

import { TelaDoEditor } from "@/modules/fluxos/TelaDoEditor";
import { lerSessao } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/**
 * O editor de UMA versão de fluxo.
 *
 * A rota é a VERSÃO, e não o fluxo, porque é a versão que se edita e que
 * congela ao publicar. Um `/fluxos/{fluxoId}` teria de decidir sozinho qual
 * versão abrir a cada carregamento — e um link compartilhado passaria a apontar
 * para conteúdo diferente depois de cada publicação.
 */
export default async function EditorDeFluxoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const sessao = await lerSessao();
  if (!sessao) redirect("/login");
  if (!temEscopo(sessao, "config:canais")) redirect("/fluxos");

  const versao = await runWithTenant(
    { empresaId: sessao.empresaId, usuarioId: sessao.usuarioId },
    () => carregarVersao(id),
  );

  // `null` cobre "não existe" e "é de outro tenant" — e são o mesmo 404 de
  // propósito: distinguir os dois já vazaria a existência do fluxo alheio.
  if (!versao) notFound();

  return (
    <TelaDoEditor
      versaoId={versao.versaoId}
      grafoInicial={versao.grafo}
      nome={versao.nomeDoFluxo}
      numero={versao.numero}
      status={versao.status}
    />
  );
}
