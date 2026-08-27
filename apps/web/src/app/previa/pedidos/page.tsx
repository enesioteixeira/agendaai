import { PEDIDOS_DE_EXEMPLO, Pedidos } from "@/modules/catalogo/Pedidos";

export default function PreviaPedidos() {
  return (
    <div className="min-h-0 flex-1 overflow-auto barra-fina">
      <Pedidos pedidos={PEDIDOS_DE_EXEMPLO} />
    </div>
  );
}
