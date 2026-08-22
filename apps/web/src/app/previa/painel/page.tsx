import { PAINEL_DE_EXEMPLO, Painel } from "@/modules/painel/Painel";

export default function PreviaPainel() {
  return (
    <div className="min-h-0 flex-1 overflow-auto barra-fina">
      <Painel dados={PAINEL_DE_EXEMPLO} nomeDaEmpresa="Aurora Distribuidora" />
    </div>
  );
}
