import { FLUXO_DE_EXEMPLO } from "@/modules/fluxos/exemplo";
import { TelaDoEditor } from "@/modules/fluxos/TelaDoEditor";

/**
 * A prévia continua no exemplo de propósito: ela existe para avaliar o desenho
 * sem sessão e sem banco. Salvar e publicar respondem com erro de sessão, que é
 * a verdade — não há tenant aqui.
 */
export default function PreviaFluxos() {
  return (
    <TelaDoEditor
      versaoId="previa"
      grafoInicial={FLUXO_DE_EXEMPLO}
      nome="Atendimento padrão"
      numero={1}
      status="rascunho"
    />
  );
}
