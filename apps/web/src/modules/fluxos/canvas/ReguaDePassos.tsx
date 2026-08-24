"use client";

import type { MedidaDePassos } from "@mensvra/core/fluxo";
import { cn } from "@mensvra/ui";

/**
 * A RÉGUA DE PASSOS — a tese do produto virando instrumento.
 *
 * O material comercial promete "do primeiro 'oi' até o pedido faturado. MEDIDO."
 * Esta faixa é a promessa dentro do editor: enquanto o tenant desenha, ela diz
 * quantos turnos o cliente atravessa até falar com gente, até fechar pedido, e
 * até o ponto mais fundo da árvore.
 *
 * POR QUE ISTO NÃO EXISTE EM OUTROS CONSTRUTORES. Camunda, n8n e afins medem o
 * processo do lado de quem o executa: quantas tarefas, quanto tempo de máquina.
 * Aqui o que importa é o lado do CLIENTE — quantas vezes ele teve que responder
 * antes de ser atendido. São números diferentes, e é o segundo que faz alguém
 * mudar o desenho.
 *
 * PASSO É TURNO, NÃO SALTO. Nó `condicao` e nó `acao` custam zero: o cliente não
 * os percebe. Contá-los faria "otimizar o fluxo" virar "apagar condições", que
 * não melhora nada para ninguém. A conta mora em `medirPassos` (@mensvra/core),
 * junto com o teste que prende essa regra.
 */

interface Trilha {
  readonly chave: string;
  readonly rotulo: string;
  readonly valor: number | undefined;
  readonly cor: string;
  /** O que dizer quando o fluxo não tem esse desfecho. */
  readonly ausente: string;
}

export function ReguaDePassos({
  medida,
  className,
}: {
  readonly medida: MedidaDePassos;
  readonly className?: string;
}) {
  const escala = Math.max(medida.maisDistante, 1);

  const trilhas: readonly Trilha[] = [
    {
      chave: "humano",
      rotulo: "até um atendente",
      valor: medida.ateHumano,
      cor: "var(--no-humano)",
      ausente: "este fluxo nunca chama gente",
    },
    {
      chave: "pedido",
      rotulo: "até o pedido",
      valor: medida.atePedido,
      cor: "var(--no-dinheiro)",
      ausente: "este fluxo não fecha pedido",
    },
    {
      chave: "fundo",
      rotulo: "ponto mais fundo",
      valor: medida.maisDistante,
      cor: "var(--no-externo)",
      ausente: "—",
    },
  ];

  return (
    <section
      className={cn(
        "shrink-0 border-t border-borda bg-superficie px-4 py-3",
        className,
      )}
      aria-label="Medida do fluxo em turnos do cliente"
    >
      <header className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="font-display text-[9.5px] font-bold uppercase tracking-[0.14em] text-latao">
          Passos do fluxo
        </h3>
        <p className="text-[10.5px] text-texto-fraco">
          Turnos que o cliente atravessa — condição e ação não contam
        </p>
      </header>

      <div className="flex flex-col gap-1.5">
        {/* A escala numerada, que é a régua propriamente dita. */}
        <div className="relative h-3.5" aria-hidden>
          <div className="absolute inset-x-0 top-1/2 h-px bg-borda" />
          {Array.from({ length: escala + 1 }, (_, i) => (
            <span
              key={i}
              className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
              style={{ left: `${(i / escala) * 100}%` }}
            >
              <span className="h-1.5 w-px bg-borda-forte" />
              <span className="font-dado text-[8.5px] leading-none tabular-nums text-texto-fraco">
                {i}
              </span>
            </span>
          ))}
        </div>

        {trilhas.map((t) => (
          <div key={t.chave} className="flex items-center gap-2">
            <div className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-cheio bg-superficie-3">
              {t.valor !== undefined ? (
                <span
                  className="absolute inset-y-0 left-0 rounded-cheio transition-[width]"
                  // `max` de 4px: um caminho de zero passo — chamar humano na
                  // hora — desenharia largura zero e sumiria da tela, quando é
                  // justamente o caso que merece ser visto.
                  style={{
                    width: `max(4px, ${(t.valor / escala) * 100}%)`,
                    background: t.cor,
                  }}
                />
              ) : null}
            </div>

            <p className="w-[168px] shrink-0 text-[11px] leading-tight">
              {t.valor !== undefined ? (
                <>
                  <span className="font-dado font-medium tabular-nums" style={{ color: t.cor }}>
                    {t.valor}
                  </span>{" "}
                  <span className="text-texto-suave">{t.rotulo}</span>
                </>
              ) : (
                <span className="text-texto-fraco">{t.ausente}</span>
              )}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
