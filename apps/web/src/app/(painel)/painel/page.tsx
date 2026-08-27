import { redirect } from "next/navigation";

import { empresaDaSessao } from "@mensvra/db";

import { PAINEL_DE_EXEMPLO, Painel } from "@/modules/painel/Painel";
import { lerSessao } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/**
 * A primeira tela depois do login.
 *
 * Os números ainda são de demonstração. As duas primeiras etapas do funil
 * (recebidas e atendidas) já são calculáveis com `Conversa` e `Mensagem`, que
 * existem; "qualificadas" depende do agente pontuando (Fase D) e "pedidos" do
 * `Pedido` (Fase F). Ligar só metade do funil desenharia uma queda a pique
 * inexistente no fim — pior que dizer honestamente que é demonstração.
 */
export default async function PainelPage() {
  const sessao = await lerSessao();
  if (!sessao) redirect("/login");
  const empresa = await empresaDaSessao(sessao.empresaId);

  return <Painel dados={PAINEL_DE_EXEMPLO} nomeDaEmpresa={empresa?.nome ?? "Sua empresa"} />;
}
