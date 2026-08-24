'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

import { Icone, cn, type NomeDeIcone } from '@mensvra/ui'

/**
 * A ESPINHA — a navegação de primeiro nível, em 60px.
 *
 * POR QUE ESTREITA. Este app tem duas formas de uso que a lateral de 232px
 * atrapalhava das duas pontas. A inbox JÁ é de três colunas (lista, timeline,
 * contato): somando a lateral, virava quatro, e a timeline — que é onde o
 * atendente passa o dia — era a que cedia espaço. O canvas do construtor de
 * fluxo quer o contrário: a tela inteira. Uma lateral de 232px permanente
 * cobrava caro nos dois casos e não servia bem nenhum.
 *
 * O token `--larg-lateral-min: 60px` já existia no `globals.css` desde a Fase A
 * e nunca tinha sido usado. Era a medida certa esperando o momento.
 *
 * POR QUE ÍCONE **E** RÓTULO, e não só ícone. Trilho de ícone puro (VS Code,
 * Slack) transfere o custo para a memória do usuário: quem entra uma vez por
 * semana reaprende o vocabulário de símbolos toda vez, e um `title` que só
 * aparece depois de meio segundo de mouse parado não ajuda quem navega por
 * teclado. Nove pixels de rótulo cabem nos 60px e removem o problema inteiro.
 * O ícone continua fazendo o trabalho de reconhecimento rápido; o rótulo faz o
 * de aprendizado. Custa 12px de altura por item.
 *
 * A SEGUNDA COLUNA NÃO MORA AQUI. Seções com subitens (Estúdio, Catálogo,
 * Ajustes) desenham a própria coluna contextual no `layout.tsx` da seção — ver
 * `ColunaContextual`. A espinha não sabe o que existe dentro de cada seção, e é
 * isso que a mantém do tamanho que é.
 */

export interface SecaoDaEspinha {
  readonly href: string
  readonly rotulo: string
  readonly icone: NomeDeIcone
  /**
   * Prefixos de rota que TAMBÉM acendem esta seção.
   *
   * Existe porque uma seção da espinha agrupa rotas que não compartilham
   * prefixo: "Ajustes" cobre `/configuracoes` e `/integracoes`, e sem isto
   * `/integracoes` deixaria a espinha inteira apagada — o usuário some do mapa
   * exatamente quando está mais fundo nele.
   */
  readonly tambem?: readonly string[]
}

function estaAtiva(secao: SecaoDaEspinha, rota: string): boolean {
  const prefixos = [secao.href, ...(secao.tambem ?? [])]
  return prefixos.some((p) => rota === p || rota.startsWith(`${p}/`))
}

export function Espinha({
  secoes,
  topo,
  rodape,
}: {
  readonly secoes: readonly SecaoDaEspinha[]
  readonly topo?: ReactNode
  readonly rodape?: ReactNode
}) {
  const rota = usePathname()

  return (
    <>
      {/* DESKTOP — trilho vertical fixo. */}
      <nav
        aria-label="Seções do painel"
        className="hidden w-espinha shrink-0 flex-col items-center gap-1 border-r border-borda bg-superficie py-3 md:flex"
      >
        {topo ? <div className="mb-2">{topo}</div> : null}
        {secoes.map((s) => (
          <Item key={s.href} secao={s} ativa={estaAtiva(s, rota)} />
        ))}
        {rodape ? <div className="mt-auto flex flex-col items-center gap-1">{rodape}</div> : null}
      </nav>

      {/* CELULAR — a mesma espinha deitada no rodapé, onde o polegar alcança.
          `pb-[env(safe-area-inset-bottom)]` porque a barra de gestos do iOS
          come a última fileira de pixels e o item da direita fica inclicável. */}
      <nav
        aria-label="Seções do painel"
        className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-borda bg-superficie pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {secoes.map((s) => (
          <Item key={s.href} secao={s} ativa={estaAtiva(s, rota)} />
        ))}
      </nav>
    </>
  )
}

function Item({ secao, ativa }: { readonly secao: SecaoDaEspinha; readonly ativa: boolean }) {
  return (
    <Link
      href={secao.href}
      aria-current={ativa ? 'page' : undefined}
      className={cn(
        // 56px dentro dos 60px da espinha: "Contatos" e "Catálogo" têm oito
        // letras, e em 52px com 9px caixa alta saíam como "CONTAT…" — um rótulo
        // que existe para ensinar o ícone não pode ser ele mesmo uma abreviação.
        'group relative flex w-[56px] flex-col items-center gap-1 rounded-2 px-0.5 py-2 transition-colors',
        ativa
          ? 'bg-acento-fraco text-acento'
          : 'text-texto-fraco hover:bg-superficie-2 hover:text-texto-suave',
      )}
    >
      <Icone nome={secao.icone} className="text-[19px]" aria-hidden />
      {/* `leading-[1.2]` e não `leading-none`: com entrelinha 1 e `overflow: hidden`
          o acento de "ESTÚDIO" e "CATÁLOGO" em caixa alta saía cortado — o til e
          o agudo sobem acima da caixa do em. E sem `truncate`: os oito rótulos
          cabem nos 56px, e o que não couber deve quebrar o layout na hora de
          escrever, não virar reticência em produção. */}
      <span
        className={cn(
          'w-full whitespace-nowrap text-center text-[8.5px] font-semibold uppercase leading-[1.2] tracking-[0.02em]',
          ativa ? 'text-acento' : 'text-texto-fraco',
        )}
      >
        {secao.rotulo}
      </span>
    </Link>
  )
}
