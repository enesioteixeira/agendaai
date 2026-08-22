import { CATALOGO_DE_EXEMPLO, Catalogo } from "@/modules/catalogo/Catalogo";

export default function PreviaCatalogo() {
  return (
    <div className="min-h-0 flex-1 overflow-auto barra-fina">
      <Catalogo itens={CATALOGO_DE_EXEMPLO} erpConectado />
    </div>
  );
}
