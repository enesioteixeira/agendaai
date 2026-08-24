'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

import { Icone, cn, type NomeDeIcone } from '@mensvra/ui'

/**
 * A SEGUNDA COLUNA — o miolo de uma seção da espinha.
 *
 * A espinha (60px) responde "em que parte do produto estou". Esta coluna
 * responde "o que existe aqui dentro". Separar as duas perguntas é o que permite
 * a espinha ser estreita: ela não precisa listar treze destinos porque nenhuma
 * seção tem treze — tem duas, três ou seis, e elas aparecem só quando você está
 * dentro.
 *
 * QUEM DESENHA ESTA COLUNA É O `layout.tsx` DA SEÇÃO, e não a casca. A inbox,
 * por exemplo, NÃO usa este componente: a segunda coluna dela é a lista de
 * conversas, com filtro, busca e contador de não lidas — uma tela, não um menu.
 * Uma casca que impusesse "toda seção tem um menu aqui" obrigaria a inbox a
 * abrir mão da própria anatomia para caber no molde.
 *
 * No celular ela vira uma faixa horizontal rolável acima do conteúdo: empilhar
 * menu e conteúdo em coluna faria a pessoa rolar o menu inteiro toda vez que
 * quisesse ler a tela.
 */

export interface ItemContextual {
  readonly href: string
  readonly rotulo: string
  readonly icone?: NomeDeIcone
  /** Aviso curto ao lado do rótulo — "em breve", "3", "no ar". */
  readonly selo?: string
  /** Módulo ainda não entregue: aparece esmaecido e não navega. */
  readonly ativo?: boolean
  /** Casa exatamente, sem prefixo. Para a raiz da seção. */
  readonly exato?: boolean
}

export interface GrupoContextual {
  readonly titulo?: string
  readonly itens: readonly ItemContextual[]
}

export function ColunaContextual({
  titulo,
  descricao,
  grupos,
  acao,
  rodape,
}: {
  readonly titulo: string
  readonly descricao?: string
  readonly grupos: readonly GrupoContextual[]
  /** Botão de ação primária da seção — "Novo agente", "Novo fluxo". */
  readonly acao?: ReactNode
  readonly rodape?: ReactNode
}) {
  const rota = usePathname()

  return (
    <div className="flex shrink-0 flex-col gap-4 border-borda bg-superficie max-md:border-b md:h-full md:w-[212px] md:overflow-y-auto md:border-r md:p-4 barra-fina">
      <div className="max-md:px-4 max-md:pt-4">
        {/* O título da seção é o único display desta coluna — Archivo, apertado.
            Abaixo dele tudo é interface, 12–13px, porque é lista de navegação e
            não hierarquia de leitura. */}
        <h2 className="font-display text-[16px] font-bold tracking-[-0.02em] text-texto">
          {titulo}
        </h2>
        {descricao ? (
          <p className="mt-0.5 text-[11.5px] leading-snug text-texto-fraco">{descricao}</p>
        ) : null}
      </div>

      {acao ? <div className="max-md:px-4">{acao}</div> : null}

      <nav
        aria-label={titulo}
        className="flex gap-1 max-md:overflow-x-auto max-md:px-4 max-md:pb-3 sem-barra md:flex-col md:gap-4"
      >
        {grupos.map((grupo, i) => (
          <div
            key={grupo.titulo ?? i}
            className="flex gap-1 max-md:shrink-0 md:flex-col md:gap-0.5"
          >
            {grupo.titulo ? (
              <h3 className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.07em] text-texto-fraco max-md:hidden">
                {grupo.titulo}
              </h3>
            ) : null}
            {grupo.itens.map((item) => (
              <ItemLink key={item.href} item={item} rota={rota} />
            ))}
          </div>
        ))}
      </nav>

      {rodape ? <div className="mt-auto max-md:hidden">{rodape}</div> : null}
    </div>
  )
}

function ItemLink({ item, rota }: { readonly item: ItemContextual; readonly rota: string }) {
  const conteudo = (
    <>
      {item.icone ? <Icone nome={item.icone} className="shrink-0 text-[15px]" aria-hidden /> : null}
      <span className="flex-1 truncate">{item.rotulo}</span>
      {item.selo ? (
        <span className="shrink-0 rounded-cheio bg-superficie-3 px-1.5 py-px font-dado text-[9.5px] font-medium uppercase tracking-wide text-texto-fraco">
          {item.selo}
        </span>
      ) : null}
    </>
  )

  const base =
    'flex items-center gap-2 rounded-2 px-2 py-1.5 text-[12.5px] transition-colors max-md:whitespace-nowrap'

  if (item.ativo === false) {
    // Sem `<a>`: item que não navega não pode ser link — o leitor de tela
    // anunciaria um destino que não existe e o Tab pararia num alvo inerte.
    return (
      <span className={cn(base, 'cursor-default text-texto-fraco opacity-60')} aria-disabled>
        {conteudo}
      </span>
    )
  }

  const selecionado = item.exato
    ? rota === item.href
    : rota === item.href || rota.startsWith(`${item.href}/`)

  return (
    <Link
      href={item.href}
      aria-current={selecionado ? 'page' : undefined}
      className={cn(
        base,
        selecionado
          ? 'bg-acento-fraco font-semibold text-acento'
          : 'text-texto-suave hover:bg-superficie-2 hover:text-texto',
      )}
    >
      {conteudo}
    </Link>
  )
}
