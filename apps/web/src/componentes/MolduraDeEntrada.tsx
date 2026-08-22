import Link from "next/link";
import type { ReactNode } from "react";

import { Logotipo, Simbolo } from "@/componentes/Marca";

/**
 * A MOLDURA DAS PORTAS DE ENTRADA — login, cadastro, convite.
 *
 * O QUE HAVIA: um `<main>` de 380px encostado no topo de uma tela navy vazia.
 * Sem marca, sem nome do produto, sem nada que dissesse onde a pessoa estava —
 * e a pessoa que mais vê esta tela é a que acabou de receber um convite e nunca
 * viu o produto.
 *
 * O QUE ESTA MOLDURA FAZ, E O QUE NÃO FAZ. A partir de `md` a tela divide em
 * duas: à esquerda, a marca em curvas e a frase do produto sobre a superfície
 * mais escura; à direita, o formulário. No celular, o símbolo em cima e o
 * formulário embaixo. Só isso. Não há régua aqui de propósito — a régua é a
 * assinatura da marca, e ela só aparece onde há algo real para medir (spec
 * §2.3). Uma régua decorativa na porta ensinaria que ela é enfeite, e aí a do
 * canvas e a da inbox passariam a parecer enfeite também.
 *
 * O painel de marca é `aria-hidden`: a frase é a mesma em todas as portas e o
 * leitor de tela já anuncia o `<h1>` da direita. Lê-la duas vezes em toda
 * visita seria ruído.
 */
export function MolduraDeEntrada({
  titulo,
  descricao,
  children,
  rodape,
  largura = "estreita",
}: {
  readonly titulo: string;
  readonly descricao?: ReactNode;
  readonly children: ReactNode;
  /** Links de saída — "Já tem conta? Entrar". */
  readonly rodape?: ReactNode;
  /** `larga` para o cadastro, que tem dois grupos de campos. */
  readonly largura?: "estreita" | "larga";
}) {
  return (
    <main className="grid min-h-dvh bg-fundo md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      {/* ─────────────────────────────────────────────── a marca */}
      <aside
        aria-hidden
        className="relative hidden flex-col justify-between overflow-hidden border-r border-borda bg-fundo-2 p-10 md:flex"
        style={{ backgroundImage: "var(--grad-topo)" }}
      >
        <Link href="/" className="w-fit text-texto" tabIndex={-1}>
          <Logotipo altura={22} />
        </Link>

        <div className="max-w-[34ch]">
          <p className="font-dado text-[10.5px] uppercase tracking-[0.18em] text-latao">
            Mensvra Channel
          </p>
          <p className="mt-3 font-display text-[34px] font-bold leading-[1.05] tracking-[-0.035em] text-texto">
            Do primeiro “oi” até o pedido.
          </p>
          <p className="mt-4 text-[14px] leading-relaxed text-texto-suave">
            Atendimento e venda por conversa, em todos os canais, com agentes de IA que a sua
            empresa treina — e cada etapa do caminho medida.
          </p>
        </div>

        <p className="text-[11px] text-texto-fraco">
          <span className="font-semibold text-texto-suave">Mensvra</span> · <em>mensura</em>, medida.
        </p>
      </aside>

      {/* ─────────────────────────────────────────── o formulário */}
      <div className="flex min-h-dvh flex-col md:min-h-0">
        <div className="flex items-center gap-2.5 px-6 pt-6 md:hidden">
          <Simbolo tamanho={28} className="rounded-2" />
          <span className="font-display text-[14px] font-bold tracking-[-0.02em] text-texto">
            Mensvra Channel
          </span>
        </div>

        <div className="flex flex-1 items-center justify-center px-6 py-10 md:px-12">
          <div
            className={
              largura === "larga" ? "w-full max-w-[520px]" : "w-full max-w-[400px]"
            }
          >
            <h1 className="font-display text-[26px] font-bold tracking-[-0.03em] text-texto">
              {titulo}
            </h1>
            {descricao ? (
              <p className="mt-1.5 text-[13px] leading-relaxed text-texto-suave">{descricao}</p>
            ) : null}

            <div className="mt-7">{children}</div>

            {rodape ? (
              <div className="mt-7 border-t border-borda pt-5 text-[12.5px] text-texto-suave">
                {rodape}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </main>
  );
}
