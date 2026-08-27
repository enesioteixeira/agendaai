import { CONHECIMENTO_DE_EXEMPLO, Conhecimento } from "@/modules/conhecimento/Conhecimento";

export default function PreviaConhecimento() {
  return (
    <div className="min-h-0 flex-1 overflow-auto barra-fina">
      <Conhecimento bases={CONHECIMENTO_DE_EXEMPLO} />
    </div>
  );
}
