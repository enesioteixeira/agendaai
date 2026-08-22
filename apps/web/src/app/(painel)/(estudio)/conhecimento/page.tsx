import { CONHECIMENTO_DE_EXEMPLO, Conhecimento } from "@/modules/conhecimento/Conhecimento";

export const dynamic = "force-dynamic";

/**
 * A tela é a definitiva; os dados são de exemplo.
 *
 * `BaseConhecimento`, `DocumentoConhecimento` e `ChunkConhecimento` são da Fase
 * D e dependem de pgvector e do job `ingest-rag`. Criar as tabelas agora, sem a
 * ingestão que as preenche, entregaria um cadastro que aceita arquivo e nunca
 * responde nada — pior que dizer honestamente o que falta.
 */
export default function ConhecimentoPage() {
  return <Conhecimento bases={CONHECIMENTO_DE_EXEMPLO} />;
}
