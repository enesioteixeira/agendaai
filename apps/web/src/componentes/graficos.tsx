import { cn } from "@mensvra/ui";

/**
 * OS GRÁFICOS — SVG autoral, sem biblioteca.
 *
 * O chassi do ERP tem 4,2 mil linhas de gráfico que este projeto decidiu não
 * portar (o motivo está no cabeçalho de `packages/ui/src/index.ts`: entra quando
 * houver métrica para desenhar, não antes). Agora há — o desempenho do agente —
 * e o que ele pede são três formas, não uma biblioteca de vinte.
 *
 * TRÊS DECISÕES QUE VALEM PARA OS TRÊS:
 *
 *   · A cor vem de `--serie-1..8`, declaradas no `globals.css`. A ordem das
 *     séries é a MESMA nos dois temas de propósito — o mesmo painel aberto em
 *     duas abas com temas diferentes precisa dizer a mesma coisa sobre a mesma
 *     série.
 *   · Nada de tooltip que segue o mouse. O valor fica escrito, sempre. Tooltip
 *     esconde dado atrás de um gesto que não existe no celular e que leitor de
 *     tela não alcança.
 *   · O SVG tem `role="img"` e um `aria-label` que RESUME o gráfico em números.
 *     Um gráfico sem isso é, para quem não enxerga, uma caixa vazia.
 */

// ─────────────────────────────────────────────────────────────── barras

export interface BarraDeSerie {
  readonly rotulo: string;
  readonly valor: number;
}

export function GraficoDeBarras({
  dados,
  cor = "var(--serie-1)",
  altura = 96,
  formatar = (v: number) => String(v),
  className,
  descricao,
}: {
  readonly dados: readonly BarraDeSerie[];
  readonly cor?: string;
  readonly altura?: number;
  readonly formatar?: (v: number) => string;
  readonly className?: string;
  readonly descricao: string;
}) {
  const maximo = Math.max(...dados.map((d) => d.valor), 1);
  const largura = 100 / Math.max(dados.length, 1);

  return (
    <figure className={cn("flex flex-col gap-1.5", className)}>
      <div
        role="img"
        aria-label={`${descricao}. ${dados.map((d) => `${d.rotulo}: ${formatar(d.valor)}`).join("; ")}`}
        className="flex items-end gap-[3px]"
        style={{ height: altura }}
      >
        {dados.map((d) => (
          <div key={d.rotulo} className="group relative flex h-full flex-1 items-end">
            <span
              className="w-full rounded-t-[3px] transition-[height]"
              style={{
                // `max` de 2px: um dia com zero conversas precisa aparecer como
                // uma linha, não sumir. Barra ausente lê-se como "sem dado", que
                // é outra coisa — e é a diferença entre "ninguém falou com a
                // gente" e "o canal caiu".
                height: `max(2px, ${(d.valor / maximo) * 100}%)`,
                background: cor,
                minWidth: 3,
              }}
            />
          </div>
        ))}
      </div>
      <div aria-hidden className="flex gap-[3px]">
        {dados.map((d, i) => (
          <span
            key={d.rotulo}
            className="flex-1 truncate text-center font-dado text-[8.5px] text-texto-fraco"
            // Em série longa, um rótulo a cada três — todos empilhados viram
            // borrão e nenhum se lê.
            style={{ visibility: dados.length > 12 && i % 3 !== 0 ? "hidden" : undefined }}
          >
            {d.rotulo}
          </span>
        ))}
      </div>
      <figcaption className="sr-only">{descricao}</figcaption>
    </figure>
  );
}

// ───────────────────────────────────────────────────────────── proporção

export interface FatiaDeProporcao {
  readonly rotulo: string;
  readonly valor: number;
  readonly cor: string;
}

/**
 * A BARRA DE PROPORÇÃO — para "de tudo que entrou, quanto virou o quê".
 *
 * Escolhida no lugar de pizza de propósito: comparar ângulo é notoriamente pior
 * que comparar comprimento, e a pergunta desta métrica ("o agente resolveu mais
 * do que passou adiante?") é exatamente uma comparação entre duas fatias.
 */
export function BarraDeProporcao({
  fatias,
  className,
  descricao,
}: {
  readonly fatias: readonly FatiaDeProporcao[];
  readonly className?: string;
  readonly descricao: string;
}) {
  const total = fatias.reduce((s, f) => s + f.valor, 0) || 1;

  return (
    <figure className={cn("flex flex-col gap-2", className)}>
      <div
        role="img"
        aria-label={`${descricao}. ${fatias
          .map((f) => `${f.rotulo}: ${Math.round((f.valor / total) * 100)}%`)
          .join("; ")}`}
        className="flex h-2.5 overflow-hidden rounded-cheio bg-superficie-3"
      >
        {fatias.map((f) => (
          <span
            key={f.rotulo}
            style={{ width: `${(f.valor / total) * 100}%`, background: f.cor }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {fatias.map((f) => (
          <li key={f.rotulo} className="flex items-baseline gap-1.5 text-[11.5px]">
            <span
              aria-hidden
              className="h-2 w-2 shrink-0 translate-y-px rounded-cheio"
              style={{ background: f.cor }}
            />
            <span className="text-texto-suave">{f.rotulo}</span>
            <span className="font-dado tabular-nums text-texto">
              {Math.round((f.valor / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
      <figcaption className="sr-only">{descricao}</figcaption>
    </figure>
  );
}

// ───────────────────────────────────────────────────────────── sparkline

/**
 * A LINHA MINÚSCULA — tendência ao lado de um número, sem eixo.
 *
 * Deliberadamente sem escala escrita: ela responde "está subindo ou caindo?", e
 * quem precisa do valor exato tem o número grande logo ao lado. Pôr eixo aqui
 * transformaria um adorno de 20px de altura num gráfico ilegível.
 */
export function Sparkline({
  valores,
  cor = "var(--serie-1)",
  largura = 72,
  altura = 22,
  descricao,
}: {
  readonly valores: readonly number[];
  readonly cor?: string;
  readonly largura?: number;
  readonly altura?: number;
  readonly descricao: string;
}) {
  if (valores.length < 2) return null;

  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const amplitude = max - min || 1;
  const passo = largura / (valores.length - 1);

  const pontos = valores.map((v, i) => {
    const x = i * passo;
    // O SVG cresce para baixo; a inversão é o que faz o valor maior ficar em cima.
    const y = altura - ((v - min) / amplitude) * (altura - 2) - 1;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg
      role="img"
      aria-label={descricao}
      width={largura}
      height={altura}
      viewBox={`0 0 ${largura} ${altura}`}
      className="overflow-visible"
    >
      <polyline
        points={pontos.join(" ")}
        fill="none"
        stroke={cor}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* O último ponto marcado: é o "agora", e é para ele que o olho vai. */}
      <circle
        cx={(valores.length - 1) * passo}
        cy={altura - ((valores[valores.length - 1]! - min) / amplitude) * (altura - 2) - 1}
        r={2}
        fill={cor}
      />
    </svg>
  );
}
