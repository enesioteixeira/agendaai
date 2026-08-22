import { PEDIDOS_DE_EXEMPLO, Pedidos } from "@/modules/catalogo/Pedidos";

export const dynamic = "force-dynamic";

/**
 * `Pedido` e `Cobranca` são da Fase F, junto com o `PaymentProvider`. A coluna
 * que importa — quem fechou, agente ou pessoa — já está desenhada: é ela que
 * responde "quantos atendimentos viraram pedido", que é a pergunta que o produto
 * existe para responder.
 */
export default function PedidosPage() {
  return <Pedidos pedidos={PEDIDOS_DE_EXEMPLO} />;
}
