import Link from "next/link";

import { Simbolo } from "@/componentes/Marca";

/**
 * 404 do app. Ganha uso imediato: `/atendimento` (a inbox antiga, duplicada)
 * foi removida, e quem tiver o link salvo cai aqui em vez de ver a página
 * padrão do Next.
 *
 * O `not-found.tsx` da raiz renderiza DENTRO do layout raiz — o `globals.css`
 * e as fontes estão carregados —, então ele veste os mesmos tokens de todas as
 * outras telas. A versão anterior supunha o contrário e escrevia cor crua e
 * `system-ui`; era a única tela do produto em outra tipografia.
 */
export default function NaoEncontrado() {
  return (
    <main className="grid min-h-dvh place-items-center bg-fundo p-6">
      <div className="flex w-full max-w-[400px] flex-col items-center gap-4 text-center">
        <Simbolo tamanho={40} className="rounded-3" />
        <div>
          <p className="font-dado text-[10.5px] uppercase tracking-[0.18em] text-texto-fraco">
            404
          </p>
          <h1 className="mt-2 font-display text-[22px] font-bold tracking-[-0.03em] text-texto">
            Página não encontrada
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-texto-suave">
            O endereço não existe ou foi movido.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Link href="/inbox" className="ie-botao ie-botao--primario">
            Ir para a Inbox
          </Link>
          <Link href="/painel" className="ie-botao">
            Ir para o Painel
          </Link>
        </div>
      </div>
    </main>
  );
}
