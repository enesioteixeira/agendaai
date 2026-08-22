import { RASCUNHO_DE_EXEMPLO, Estudio } from "@/modules/agentes/estudio/Estudio";

export default function PreviaEstudio() {
  return (
    // Sem `nome={RASCUNHO_DE_EXEMPLO.nome}`: lido aqui, no servidor, o export do
    // módulo `"use client"` é referência e a propriedade chega `undefined`. O
    // Estúdio mostra `rascunho.nome`.
    <Estudio
      versao={{ id: "previa", numero: 1, status: "rascunho" }}
      rascunhoInicial={RASCUNHO_DE_EXEMPLO}
      temCatalogo
      temErp
    />
  );
}
