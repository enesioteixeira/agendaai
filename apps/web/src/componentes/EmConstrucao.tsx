import Link from "next/link";

import { Icone, type NomeDeIcone } from "@mensvra/ui";

/**
 * A TELA QUE AINDA NÃO EXISTE, dita honestamente.
 *
 * Toda seção da espinha precisa responder alguma coisa — uma que devolve 404 faz
 * o usuário duvidar da navegação inteira, não só daquele item. Mas "em breve"
 * sozinho é um encolher de ombros: não diz o que virá, não diz quando, e não
 * oferece a próxima ação.
 *
 * Então esta tela diz três coisas: o que a seção VAI fazer, em que fase do plano
 * ela entra, e para onde ir agora. A terceira é a que importa — quem chegou aqui
 * queria fazer alguma coisa, e mandá-lo de volta ao menu é devolver o problema.
 */
export function EmConstrucao({
  icone,
  titulo,
  promessa,
  fase,
  atalho,
}: {
  readonly icone: NomeDeIcone;
  readonly titulo: string;
  /** O que a tela vai fazer, em uma frase, no presente. */
  readonly promessa: string;
  /** Onde ela entra no plano — "Fase F" ou "Entrega 5". */
  readonly fase: string;
  /** Para onde ir agora, já que aqui não dá. */
  readonly atalho?: { readonly href: string; readonly rotulo: string };
}) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 p-8 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-3 bg-superficie-2 text-[24px] text-texto-fraco">
        <Icone nome={icone} aria-hidden />
      </span>

      <div className="max-w-[46ch]">
        <h1 className="font-display text-[22px] font-bold tracking-[-0.03em] text-texto">
          {titulo}
        </h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-texto-suave">{promessa}</p>
      </div>

      {/* A fase em mono e em caixa: é um identificador do plano, não prosa. Quem
          conhece o roadmap encontra a linha; quem não conhece lê como "ainda
          não" sem precisar de mais nada. */}
      <span className="rounded-cheio border border-borda bg-superficie px-3 py-1 font-dado text-[11px] uppercase tracking-[0.08em] text-texto-fraco">
        {fase}
      </span>

      {atalho ? (
        <Link
          href={atalho.href}
          className="mt-1 text-[13px] font-medium text-acento underline-offset-4 hover:underline"
        >
          {atalho.rotulo} →
        </Link>
      ) : null}
    </div>
  );
}
