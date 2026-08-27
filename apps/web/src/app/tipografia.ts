/**
 * AS QUATRO FACES DO MENSVRA CHANNEL, e o trabalho de cada uma.
 *
 * O QUE HAVIA ANTES. O `globals.css` pedia `'Inter'` como primeira opção de
 * `--fonte`, mas o app nunca carregou Inter: era só uma string de família. Em
 * Windows a próxima da fila é a Segoe UI, e é ela que o produto vinha
 * renderizando — a tipografia do produto era, na prática, um acidente do sistema
 * operacional. Aqui ela passa a ser escolha, e as fontes são auto-hospedadas
 * pelo `next/font` (nenhuma requisição a servidor de fonte em tempo de execução,
 * nenhum salto de layout, nada que dependa de o Google estar no ar).
 *
 * POR QUE QUATRO, E NÃO UMA. Cada face responde por um tipo de conteúdo que a
 * anterior serviria mal. Não é variedade — é divisão de trabalho:
 *
 *   ARCHIVO — display. Títulos, numerais de KPI, o tipo do nó no canvas. É a
 *   face da marca no material comercial da Mensvra; trazê-la para cá é o produto
 *   voltando para a própria identidade em vez de divergir dela. Só existe em
 *   peso alto e tracking negativo, e só em tamanho grande: Archivo a 12px vira
 *   uma grotesca qualquer, e aí não paga o download.
 *
 *   IBM PLEX SANS — a interface. Tudo que é denso e operacional, de 11 a 15px.
 *   Foi desenhada para leitura técnica em tela e tem os terminais levemente
 *   quadrados que dão ao produto o ar de instrumento — que é exatamente o que
 *   ele afirma ser. Cobertura latin-ext completa: acento e cedilha em nome
 *   próprio de cliente não podem cair em fonte substituta.
 *
 *   IBM PLEX MONO — dado literal. A DSL de condição das arestas, os nomes de
 *   variável interpolada, os identificadores de tool, as chaves de API, as
 *   contagens de token. Onde o alinhamento de coluna carrega significado e onde
 *   `l` e `1` precisam ser distinguíveis, monoespaçada é função, não estética.
 *
 *   SOURCE SERIF 4 — prosa que o TENANT escreve. A persona do agente, as
 *   respostas rápidas, os documentos da base de conhecimento. É o único lugar do
 *   produto onde um humano redige em vez de configurar, e a serifa marca essa
 *   diferença sem precisar de rótulo: o campo parece uma página, não um formulário.
 *
 * TODAS ENTRAM COMO VARIÁVEL CSS, nunca como classe no elemento. Quem decide
 * qual face veste o quê é o `globals.css`, num lugar só — se a escolha morasse
 * espalhada em `className`, trocar a face do display exigiria caçar ocorrência.
 */

import { Archivo, IBM_Plex_Mono, IBM_Plex_Sans, Source_Serif_4 } from 'next/font/google'

export const displayArchivo = Archivo({
  subsets: ['latin', 'latin-ext'],
  // Variável no eixo de peso: um arquivo cobre de 500 a 800 sem baixar quatro.
  weight: ['500', '600', '700', '800'],
  variable: '--ff-display',
  display: 'swap',
})

export const interfacePlex = IBM_Plex_Sans({
  subsets: ['latin', 'latin-ext'],
  // 400 corrido, 500 rótulo, 600 ênfase, 700 raro. Sem 300: some no escuro.
  weight: ['400', '500', '600', '700'],
  variable: '--ff-interface',
  display: 'swap',
})

export const dadoPlexMono = IBM_Plex_Mono({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600'],
  variable: '--ff-dado',
  display: 'swap',
})

export const prosaSerif = Source_Serif_4({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '600'],
  // A itálica importa: citação dentro da persona e do documento da base.
  style: ['normal', 'italic'],
  variable: '--ff-prosa',
  display: 'swap',
})

/** As quatro variáveis juntas, para o `<html>`. */
export const CLASSES_DE_FONTE = [
  displayArchivo.variable,
  interfacePlex.variable,
  dadoPlexMono.variable,
  prosaSerif.variable,
].join(' ')
