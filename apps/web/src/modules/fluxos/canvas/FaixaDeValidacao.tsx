"use client";

import type { ProblemaDeFluxo } from "@mensvra/core/fluxo";
import { Icone, cn } from "@mensvra/ui";

/**
 * O QUE IMPEDE ESTE FLUXO DE IR AO AR.
 *
 * Fica visível o tempo todo, e não atrás de um botão "validar". Validação sob
 * demanda ensina a pessoa a desenhar tudo e conferir no fim, que é quando o
 * conserto é mais caro — o nó problemático já tem seis vizinhos.
 *
 * CADA PROBLEMA É CLICÁVEL e leva ao nó. A lista que diz "nó órfão" sem dizer
 * qual obriga a caçar, e num fluxo de quarenta caixas a caça é o trabalho todo.
 *
 * ERRO BLOQUEIA, AVISO NÃO. A separação está no `@mensvra/core`, junto com os
 * testes: erro é o que deixaria uma conversa presa ou o cliente lendo "Olá !".
 * Aviso é o que provavelmente é engano — mas pode ser escolha, e o produto não
 * tem autoridade para decidir isso pelo tenant.
 */

export function FaixaDeValidacao({
  problemas,
  aoSelecionarNo,
  className,
}: {
  readonly problemas: readonly ProblemaDeFluxo[];
  readonly aoSelecionarNo: (chave: string) => void;
  readonly className?: string;
}) {
  const erros = problemas.filter((p) => p.gravidade === "erro");
  const avisos = problemas.filter((p) => p.gravidade === "aviso");

  if (problemas.length === 0) {
    return (
      <div
        className={cn(
          "flex shrink-0 items-center gap-2 border-t border-borda bg-sucesso-fraco px-4 py-2 text-[12px] text-sucesso",
          className,
        )}
      >
        <Icone nome="check" aria-hidden className="text-[14px]" />
        <span className="font-medium">Pronto para publicar.</span>
        <span className="text-texto-suave">
          Nenhum caminho fica sem saída e nenhuma variável é usada antes de existir.
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex max-h-[124px] shrink-0 flex-col overflow-y-auto border-t px-4 py-2 barra-fina",
        erros.length > 0 ? "border-perigo/40 bg-perigo-fraco" : "border-borda bg-superficie-2",
        className,
      )}
      role={erros.length > 0 ? "alert" : undefined}
    >
      <p className="mb-1 flex items-center gap-2 text-[11px] font-semibold">
        {erros.length > 0 ? (
          <span className="text-perigo">
            {erros.length} {erros.length === 1 ? "erro impede" : "erros impedem"} a publicação
          </span>
        ) : (
          <span className="text-texto-suave">
            {avisos.length} {avisos.length === 1 ? "aviso" : "avisos"} — dá para publicar assim
          </span>
        )}
      </p>

      <ul className="flex flex-col gap-0.5">
        {[...erros, ...avisos].map((p, i) => (
          <li key={`${p.codigo}-${p.chaveDoNo ?? i}`}>
            <button
              type="button"
              disabled={!p.chaveDoNo}
              onClick={() => p.chaveDoNo && aoSelecionarNo(p.chaveDoNo)}
              className={cn(
                "flex w-full items-start gap-1.5 rounded-1 px-1 py-0.5 text-left text-[11.5px] leading-snug",
                p.chaveDoNo && "hover:bg-superficie-3",
                p.gravidade === "erro" ? "text-texto" : "text-texto-suave",
              )}
            >
              <Icone
                nome={p.gravidade === "erro" ? "alerta" : "info"}
                aria-hidden
                className={cn(
                  "mt-px shrink-0 text-[12px]",
                  p.gravidade === "erro" ? "text-perigo" : "text-texto-fraco",
                )}
              />
              <span className="min-w-0">{p.mensagem}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
