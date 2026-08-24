"use client";

import { FAMILIA_DO_NO, ROTULO_DE_TIPO, type TipoNo } from "@mensvra/core/fluxo";
import { Icone } from "@mensvra/ui";

import { EXPLICACAO_DO_TIPO, ICONE_DO_TIPO, NOME_DA_FAMILIA, VAR_DA_FAMILIA } from "./tipos";

/**
 * A PALETA — de onde os nós saem.
 *
 * AGRUPADA POR FAMÍLIA, e não por ordem de uso ou alfabeto. A família é a
 * mesma coisa que a cor no canvas: agrupar por ela ensina o vocabulário de cor
 * enquanto a pessoa procura o que arrastar, sem legenda nenhuma. Quem arrastou
 * "Agente" do bloco roxo já sabe, no primeiro nó, que roxo é IA.
 *
 * `inicio` NÃO ESTÁ AQUI. Todo fluxo tem exatamente um, criado com ele — deixar
 * arrastar um segundo só produziria o erro "início duplicado" que o validador
 * recusa. Bloquear no gesto é melhor do que explicar depois.
 */

const ORDEM: readonly TipoNo[] = [
  "mensagem",
  "pergunta",
  "condicao",
  "acao",
  "agente",
  "humano",
  "cobrar",
  "fim",
];

/** O `dataTransfer` que o canvas lê no `onDrop`. */
export const TIPO_ARRASTADO = "application/mensvra-no";

export function PaletaDeNos({
  aoAcrescentar,
}: {
  /** Acrescenta a peça no centro do que está à vista — o caminho do CLIQUE. */
  readonly aoAcrescentar: (tipo: TipoNo) => void;
}) {
  const porFamilia = new Map<string, TipoNo[]>();
  for (const tipo of ORDEM) {
    const f = FAMILIA_DO_NO[tipo];
    (porFamilia.get(f) ?? porFamilia.set(f, []).get(f)!).push(tipo);
  }

  return (
    <div className="flex h-full w-[188px] shrink-0 flex-col gap-4 overflow-y-auto border-r border-borda bg-superficie p-3 barra-fina">
      <div>
        <h2 className="font-display text-[13px] font-bold tracking-[-0.01em] text-texto">
          Peças
        </h2>
        <p className="mt-0.5 text-[10.5px] leading-snug text-texto-fraco">
          Arraste para o canvas — ou clique, que ele nasce no centro. A cor diz
          que tipo de coisa acontece ali.
        </p>
      </div>

      {[...porFamilia].map(([familia, tipos]) => (
        <section key={familia} className="flex flex-col gap-1">
          <h3
            className="flex items-center gap-1.5 px-1 text-[9px] font-semibold uppercase tracking-[0.1em]"
            style={{ color: VAR_DA_FAMILIA[familia as keyof typeof VAR_DA_FAMILIA] }}
          >
            <span
              aria-hidden
              className="h-2 w-2 rounded-cheio"
              style={{ background: VAR_DA_FAMILIA[familia as keyof typeof VAR_DA_FAMILIA] }}
            />
            {NOME_DA_FAMILIA[familia as keyof typeof NOME_DA_FAMILIA]}
          </h3>
          {tipos.map((tipo) => (
            <PecaArrastavel key={tipo} tipo={tipo} aoClicar={aoAcrescentar} />
          ))}
        </section>
      ))}
    </div>
  );
}

function PecaArrastavel({
  tipo,
  aoClicar,
}: {
  readonly tipo: TipoNo;
  readonly aoClicar: (tipo: TipoNo) => void;
}) {
  const cor = VAR_DA_FAMILIA[FAMILIA_DO_NO[tipo]];

  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(TIPO_ARRASTADO, tipo);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => aoClicar(tipo)}
      // `title` e não tooltip próprio: a explicação é longa demais para caber na
      // peça e curta demais para merecer um popover que precisaria de foco,
      // escape e posicionamento.
      title={`${EXPLICACAO_DO_TIPO[tipo]} — arraste para o canvas, ou clique para acrescentar no centro.`}
      className="flex w-full cursor-grab items-center gap-2 rounded-2 border border-borda bg-superficie-2 px-2 py-1.5 text-left text-[12px] text-texto-suave transition-colors hover:border-borda-forte hover:text-texto active:cursor-grabbing"
    >
      <Icone nome={ICONE_DO_TIPO[tipo]} className="shrink-0 text-[13px]" style={{ color: cor }} aria-hidden />
      <span className="truncate">{ROTULO_DE_TIPO[tipo]}</span>
    </button>
  );
}
