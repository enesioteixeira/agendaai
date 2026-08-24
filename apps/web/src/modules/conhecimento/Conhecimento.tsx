"use client";

import { Badge, EstadoVazio, Icone, formatarDataHora, formatarNumero } from "@mensvra/ui";

/**
 * BASE DE CONHECIMENTO — o que o agente cita quando responde.
 *
 * A REGRA QUE ESTA TELA PRECISA ENSINAR, e que está escrita nela em vez de num
 * manual: número crítico — preço, estoque, status de pedido — NUNCA vem daqui.
 * Vem de ferramenta determinística. A base responde "como funciona a garantia";
 * o catálogo responde "quanto custa".
 *
 * Sem esse aviso, o caminho natural do usuário é subir a tabela de preços em PDF
 * e esperar que o agente a leia. Ele leria — e citaria o preço de seis meses
 * atrás para um cliente real, com toda a confiança do mundo. É o erro mais caro
 * que esta tela pode induzir, então ele é combatido no lugar onde se cometeria.
 *
 * O STATUS DE CADA DOCUMENTO FICA VISÍVEL porque a ingestão é assíncrona: sobe,
 * entra na fila, é fatiado, vira embedding. Um documento "pendente" que aparece
 * igual a um "indexado" faz o dono achar que o agente já sabe daquilo — e o
 * agente responde que não sabe.
 */

export type StatusDoDocumento = "pendente" | "processando" | "indexado" | "erro";

export interface DocumentoDaBase {
  readonly id: string;
  readonly titulo: string;
  readonly origem: "upload" | "faq" | "url";
  readonly status: StatusDoDocumento;
  readonly chunks: number;
  readonly atualizadoEm: Date;
  readonly erro?: string;
}

export interface BaseDeConhecimento {
  readonly id: string;
  readonly nome: string;
  readonly documentos: readonly DocumentoDaBase[];
  /** Agentes que citam esta base. Zero = trabalho indexado que ninguém usa. */
  readonly agentesVinculados: number;
}

const STATUS = {
  pendente: { rotulo: "na fila", tom: "neutro" as const },
  processando: { rotulo: "processando", tom: "info" as const },
  indexado: { rotulo: "pronto", tom: "sucesso" as const },
  erro: { rotulo: "falhou", tom: "perigo" as const },
};

const ORIGEM = {
  upload: { rotulo: "arquivo", icone: "nota" as const },
  faq: { rotulo: "FAQ", icone: "pergunta" as const },
  url: { rotulo: "página", icone: "externo" as const },
};

export function Conhecimento({ bases }: { readonly bases: readonly BaseDeConhecimento[] }) {
  const total = bases.reduce((s, b) => s + b.documentos.length, 0);
  const indexados = bases.reduce(
    (s, b) => s + b.documentos.filter((d) => d.status === "indexado").length,
    0,
  );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 p-4 md:p-6">
      <header>
        <h1 className="font-display text-[20px] font-bold tracking-[-0.03em] text-texto">
          Base de conhecimento
        </h1>
        <p className="mt-1 max-w-[68ch] text-[13px] leading-relaxed text-texto-suave">
          Os documentos, FAQs e páginas que o agente consulta antes de responder. Ele cita a fonte
          — e quando não encontra, diz que não sabe em vez de inventar.
        </p>
      </header>

      {/* O AVISO QUE EVITA O ERRO MAIS CARO DESTA TELA. */}
      <div className="flex items-start gap-2.5 rounded-2 border border-latao/40 bg-latao-fraco p-3">
        <Icone nome="dinheiro" className="mt-px shrink-0 text-[16px] text-latao" aria-hidden />
        <p className="text-[12px] leading-relaxed text-texto">
          <strong className="font-semibold">Não suba tabela de preços aqui.</strong> Preço, estoque
          e status de pedido vêm sempre do catálogo e do seu ERP, consultados na hora — um PDF
          indexado responderia com o valor do dia em que foi enviado, e o cliente receberia isso
          como se fosse verdade. Esta base é para política de entrega, garantia, forma de
          pagamento, condição comercial: o que muda devagar.
        </p>
      </div>

      {bases.length === 0 ? (
        <EstadoVazio
          icone="livro"
          titulo="Nenhuma base ainda"
          descricao="Crie a primeira e suba um PDF de política de entrega ou um FAQ. O agente passa a citá-lo na próxima conversa."
        />
      ) : (
        <>
          <p className="text-[11.5px] text-texto-fraco">
            {formatarNumero(indexados)} de {formatarNumero(total)} documentos prontos para uso.
          </p>

          <ul className="flex flex-col gap-4">
            {bases.map((base) => (
              <li key={base.id} className="rounded-2 border border-borda bg-superficie">
                <header className="flex flex-wrap items-center gap-3 border-b border-borda px-4 py-2.5">
                  <h2 className="min-w-0 flex-1 truncate font-display text-[14px] font-bold text-texto">
                    {base.nome}
                  </h2>
                  {/* Base indexada que agente nenhum usa é custo de embedding sem
                      retorno — e é invisível a não ser que a tela conte. */}
                  {base.agentesVinculados === 0 ? (
                    <Badge tom="atencao">nenhum agente usa</Badge>
                  ) : (
                    <span className="text-[11px] text-texto-fraco">
                      {base.agentesVinculados}{" "}
                      {base.agentesVinculados === 1 ? "agente usa" : "agentes usam"}
                    </span>
                  )}
                </header>

                <ul className="divide-y divide-borda">
                  {base.documentos.map((doc) => {
                    const st = STATUS[doc.status];
                    const or = ORIGEM[doc.origem];
                    return (
                      <li key={doc.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                        <Icone
                          nome={or.icone}
                          className="shrink-0 text-[15px] text-texto-fraco"
                          aria-label={or.rotulo}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] text-texto">
                            {doc.titulo}
                          </span>
                          <span className="block text-[10.5px] text-texto-fraco">
                            {doc.status === "indexado"
                              ? `${formatarNumero(doc.chunks)} trechos · indexado em ${formatarDataHora(doc.atualizadoEm)}`
                              : doc.status === "erro"
                                ? (doc.erro ?? "Não foi possível ler este arquivo.")
                                : "aguardando processamento"}
                          </span>
                        </span>
                        <Badge tom={st.tom}>{st.rotulo}</Badge>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}

      <section className="rounded-2 border border-dashed border-borda-forte bg-superficie-2 p-5 text-center">
        <Icone nome="livro" className="text-[22px] text-texto-fraco" aria-hidden />
        <p className="mt-2 text-[13px] font-medium text-texto">Acrescentar conhecimento</p>
        <p className="mx-auto mt-1 max-w-[52ch] text-[11.5px] leading-snug text-texto-fraco">
          PDF, Markdown, uma página do seu site, ou um FAQ escrito aqui mesmo. O arquivo vai para o
          seu armazenamento, é fatiado por seção e vira busca por significado — não por palavra
          exata.
        </p>
        <p className="mt-3 font-dado text-[10.5px] uppercase tracking-[0.08em] text-texto-fraco">
          Fase D
        </p>
      </section>
    </div>
  );
}

/** Cenário de demonstração — some quando `DocumentoConhecimento` existir. */
export const CONHECIMENTO_DE_EXEMPLO: readonly BaseDeConhecimento[] = [
  {
    id: "b1",
    nome: "Política comercial",
    agentesVinculados: 2,
    documentos: [
      {
        id: "d1",
        titulo: "Condições de entrega e pedido mínimo.pdf",
        origem: "upload",
        status: "indexado",
        chunks: 24,
        atualizadoEm: new Date("2026-08-14T10:20:00"),
      },
      {
        id: "d2",
        titulo: "Prazos de pagamento por faixa de cliente",
        origem: "faq",
        status: "indexado",
        chunks: 9,
        atualizadoEm: new Date("2026-08-14T10:22:00"),
      },
      {
        id: "d3",
        titulo: "Tabela de fretes 2026.xlsx",
        origem: "upload",
        status: "erro",
        chunks: 0,
        atualizadoEm: new Date("2026-08-20T16:41:00"),
        erro: "Planilha não é lida como texto. Exporte como PDF ou escreva como FAQ.",
      },
    ],
  },
  {
    id: "b2",
    nome: "Trocas e devoluções",
    agentesVinculados: 0,
    documentos: [
      {
        id: "d4",
        titulo: "politica-de-troca (site)",
        origem: "url",
        status: "processando",
        chunks: 0,
        atualizadoEm: new Date("2026-08-22T00:58:00"),
      },
    ],
  },
];
