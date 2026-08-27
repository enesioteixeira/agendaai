import type { ReactNode } from "react";

/**
 * O CABEÇALHO DE UMA TELA — título, o que ela faz, e o que se pode fazer nela.
 *
 * Antes cada página escrevia o seu: `text-[19px]` numa, `text-[20px]` noutra,
 * `text-[22px]` sem `font-display` na de equipe. Pequeno, mas é o tipo de
 * diferença que faz duas telas do mesmo produto parecerem de fornecedores
 * diferentes. Aqui a escala é uma só, e a página só decide o texto.
 *
 * O SLOT `acoes` É O PONTO FUNCIONAL. A ação primária de uma lista — "Novo
 * agente", "Nova fila", "Convidar pessoa" — morava num formulário no FIM da
 * página, abaixo da dobra. Quem chega para criar precisa achar o botão no
 * primeiro segundo, e o lugar onde todo produto o põe é o canto direito do
 * cabeçalho. Este slot é esse canto.
 *
 * Server component: não tem estado, e as páginas que o usam são de servidor.
 * O que tem estado (o painel que o botão abre) mora em `Revelavel`.
 */
export function CabecalhoDaTela({
  titulo,
  descricao,
  acoes,
  selo,
  children,
}: {
  readonly titulo: string;
  /** Uma ou duas frases; a tela explica o que faz, não o que é. */
  readonly descricao?: ReactNode;
  /** Botões da ação primária e secundárias — já montados pela página. */
  readonly acoes?: ReactNode;
  /** Selo ao lado do título — `<Badge>`, contagem, estado. */
  readonly selo?: ReactNode;
  /** Conteúdo solto abaixo da descrição (aviso, faixa de demonstração). */
  readonly children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        {/* `basis-[260px]`: com `flex-1` sozinho, numa linha `flex-wrap` cheia
            de botões o título encolhe até o nada antes de quebrar a linha — foi
            assim que o cabeçalho da conversa colapsou a 1440px. A base mínima
            força a quebra antes do colapso. */}
        <div className="min-w-0 flex-1 basis-[260px]">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-[20px] font-bold tracking-[-0.03em] text-texto">
              {titulo}
            </h1>
            {selo}
          </div>
          {descricao ? (
            <p className="mt-1 max-w-[68ch] text-[13px] leading-relaxed text-texto-suave">
              {descricao}
            </p>
          ) : null}
        </div>

        {acoes ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{acoes}</div>
        ) : null}
      </div>

      {children}
    </header>
  );
}
