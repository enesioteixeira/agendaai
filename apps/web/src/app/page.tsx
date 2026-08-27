import Link from "next/link";

import { Logotipo } from "@/componentes/Marca";
import { cadastroAberto } from "@/lib/flags";

import "./globals.css";

export const metadata = {
  title: "Mensvra Channel",
  description: "Atendimento e venda por conversa, em todos os canais.",
};

/**
 * Homepage pública.
 *
 * Não é uma página de marketing: é o mínimo para a porta da frente não mentir
 * sobre o estado do produto e levar quem chega ao lugar certo — com a marca em
 * curvas e a frase do produto, as mesmas das telas de entrada, para que o
 * caminho `/` → `/login` pareça um lugar só.
 */
export default function Home() {
  return (
    <main
      className="grid min-h-dvh place-items-center bg-fundo p-6"
      style={{ backgroundImage: "var(--grad-topo)" }}
    >
      <div className="flex w-full max-w-[520px] flex-col items-center gap-7 text-center">
        <span className="text-texto">
          <Logotipo altura={26} />
        </span>

        <div>
          <p className="font-dado text-[10.5px] uppercase tracking-[0.18em] text-latao">
            Mensvra Channel
          </p>
          <h1 className="mt-3 font-display text-[34px] font-bold leading-[1.05] tracking-[-0.035em] text-texto">
            Do primeiro “oi” até o pedido.
          </h1>
          <p className="mx-auto mt-4 max-w-[46ch] text-[14px] leading-relaxed text-texto-suave">
            Atenda e venda pela conversa — WhatsApp, Instagram, Messenger e mais, numa caixa de
            entrada só, com agentes de IA que a sua empresa cria e treina. Cada etapa, medida.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <Link href="/login" className="ie-botao ie-botao--primario">
            Entrar
          </Link>
          <Link href="/cadastro" className="ie-botao">
            {cadastroAberto() ? "Criar conta" : "Pedir acesso"}
          </Link>
        </div>
      </div>
    </main>
  );
}
