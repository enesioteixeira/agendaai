'use client'

import { Icone } from '@mensvra/ui'

import { useTema } from '@/componentes/tema'

/**
 * O botão diz o que ACONTECE ao clicar, não o estado atual — "Tema claro" quando
 * está escuro. Rótulo de estado num botão é a fonte clássica de confusão: metade
 * das pessoas lê "Escuro" como "estou no escuro" e a outra metade como "vou para
 * o escuro", e as duas leituras são defensáveis.
 *
 * O ÍCONE É SVG DO CHASSI, não o glifo `☀`/`☾` que havia aqui. Glifo de texto
 * depende da fonte do sistema, e a mesma tela renderizava um sol diferente em
 * cada máquina — ou caixa vazia, quando a fonte não tinha o caractere.
 */
export function AlternadorDeTema({ compacto = false }: { readonly compacto?: boolean }) {
  const [tema, alternar] = useTema()
  const vaiPara = tema === 'escuro' ? 'claro' : 'escuro'
  const icone = tema === 'escuro' ? 'sol' : 'lua'

  // Na espinha de 60px não cabe o rótulo, e é o único lugar onde o botão fica
  // reduzido ao ícone. Aí o nome da ação passa para o `aria-label` e para o
  // `title` — quem usa leitor de tela continua ouvindo "Tema claro", e quem usa
  // mouse descobre passando por cima. Um `<span>` de texto invisível não
  // resolveria o segundo caso.
  if (compacto) {
    return (
      <button
        type="button"
        onClick={alternar}
        aria-label={`Tema ${vaiPara}`}
        title={`Tema ${vaiPara}`}
        className="flex h-8 w-8 items-center justify-center rounded-2 text-[16px] text-texto-fraco transition-colors hover:bg-superficie-2 hover:text-texto"
      >
        <Icone nome={icone} aria-hidden />
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={alternar}
      className="flex w-full items-center gap-2 rounded-2 px-2.5 py-1.5 text-[13px] text-texto-suave transition-colors hover:bg-superficie-2 hover:text-texto"
    >
      <Icone nome={icone} aria-hidden />
      <span>Tema {vaiPara}</span>
    </button>
  )
}
