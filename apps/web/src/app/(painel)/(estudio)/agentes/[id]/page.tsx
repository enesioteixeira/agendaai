import { RASCUNHO_DE_EXEMPLO, Estudio } from "@/modules/agentes/estudio/Estudio";

export const dynamic = "force-dynamic";

/**
 * O estúdio de UM agente.
 *
 * A versão e o rascunho ainda vêm do exemplo: os campos que a tela edita
 * (ferramentas, bases, handoff) moram em `VersaoAgente.toolsHabilitadas` e
 * `handoffConfig`, e ligar a leitura exige o Postgres local de pé para conferir
 * a forma do JSON contra o banco antes de confiar nela. O contrato da tela já é
 * o definitivo — o que muda é de onde `rascunhoInicial` vem.
 */
export default async function EstudioDoAgentePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // `RASCUNHO_DE_EXEMPLO` vem de um módulo `"use client"`: passado INTEIRO como
  // prop ele é resolvido no cliente, mas uma propriedade lida aqui
  // (`RASCUNHO_DE_EXEMPLO.nome`) chega `undefined` — foi assim que o cabeçalho
  // do estúdio ficou sem nome. O nome sai do próprio rascunho, dentro do Estúdio.
  return <Estudio versao={{ id, numero: 1, status: "rascunho" }} rascunhoInicial={RASCUNHO_DE_EXEMPLO} />;
}
