"use client";

import { useEffect } from "react";

import { Botao } from "@mensvra/ui";

import { Simbolo } from "@/componentes/Marca";

/**
 * Boundary da raiz. Sem ele, qualquer `throw` de server action vira a tela de
 * erro genérica do Next — e várias actions deste app lançam em caminho NORMAL
 * (dois atendentes assumindo a mesma conversa, por exemplo).
 *
 * As actions que erram por corrida foram corrigidas para devolver estado em vez
 * de lançar; este boundary é a rede para o que sobra: falha de banco, bug real.
 * Por isso o texto não promete que "não foi nada" — oferece tentar de novo e
 * seguir para a inbox.
 *
 * ELE RENDERIZA DENTRO DO LAYOUT RAIZ, e a versão anterior devolvia `<html>` e
 * `<body>` — HTML aninhado dentro do `<body>` que o layout já tinha aberto. Só
 * o `global-error.tsx` substitui o layout; o `error.tsx` da raiz é filho dele,
 * então os tokens do tema estão disponíveis e a tela pode vestir o chassi em
 * vez de cor crua e `system-ui`.
 */
export default function ErroGlobal({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[erro]", error);
  }, [error]);

  return (
    <main className="grid min-h-dvh place-items-center bg-fundo p-6">
      <div className="flex w-full max-w-[420px] flex-col items-center gap-4 text-center">
        <Simbolo tamanho={40} className="rounded-3" />
        <div>
          <h1 className="font-display text-[22px] font-bold tracking-[-0.03em] text-texto">
            Algo deu errado
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-texto-suave">
            A tela não conseguiu carregar. Você pode tentar de novo — se persistir, o problema está
            do nosso lado.
          </p>
        </div>
        {/* O digest é o que liga esta tela ao log do servidor. Sem ele, o
            relato do usuário ("deu erro") não tem como ser rastreado. */}
        {error.digest ? (
          <p className="font-dado text-[11px] text-texto-fraco">código {error.digest}</p>
        ) : null}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Botao variante="primario" onClick={reset}>
            Tentar de novo
          </Botao>
          <a href="/inbox" className="ie-botao">
            Ir para a Inbox
          </a>
        </div>
      </div>
    </main>
  );
}
