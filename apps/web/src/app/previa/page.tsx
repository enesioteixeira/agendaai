import Link from "next/link";

import { Icone, type NomeDeIcone } from "@mensvra/ui";

/**
 * O índice da prévia — e o aviso do que ela é e do que ela não é.
 *
 * A honestidade aqui não é formalidade: quem abre esta tela está avaliando o
 * desenho, e precisa saber, antes de clicar, quais números são medidos e quais
 * são de demonstração. Um painel bonito com dados inventados é fácil de aprovar
 * e caro de descobrir depois.
 */

interface Tela {
  readonly href: string;
  readonly icone: NomeDeIcone;
  readonly titulo: string;
  readonly descricao: string;
  readonly interativo: string;
}

const TELAS: readonly Tela[] = [
  {
    href: "/previa/fluxos",
    icone: "fluxo",
    titulo: "Construtor de fluxo",
    descricao:
      "Nós determinísticos e nós de IA no mesmo grafo. Réguas de coordenada em latão, régua de passos e o validador de publicação.",
    interativo:
      "Arraste peças da esquerda, ligue as alças, mova nós, use Ctrl+Z. A faixa embaixo revalida a cada gesto.",
  },
  {
    href: "/previa/estudio",
    icone: "agente",
    titulo: "Estúdio de agentes",
    descricao:
      "Cinco abas no lugar do textarea que existia: persona, cérebro, limites, playground e desempenho.",
    interativo:
      "Ligue e desligue ferramentas na aba Cérebro e depois converse no Playground — a resposta muda conforme o que ele pode consultar.",
  },
  {
    href: "/previa/painel",
    icone: "painel",
    titulo: "Painel",
    descricao:
      "Os três vazamentos do material comercial como instrumento: quantos entraram, quantos foram respondidos, quantos viraram pedido.",
    interativo: "As perdas entre etapas levam para a inbox filtrada.",
  },
  {
    href: "/previa/conhecimento",
    icone: "livro",
    titulo: "Base de conhecimento",
    descricao: "Documentos, status de ingestão e o aviso que evita o erro mais caro desta tela.",
    interativo: "Leitura.",
  },
  {
    href: "/previa/catalogo",
    icone: "etiqueta",
    titulo: "Catálogo",
    descricao: "Item próprio e item vindo do ERP — a distinção que impede duas verdades de preço.",
    interativo: "Leitura.",
  },
  {
    href: "/previa/pedidos",
    icone: "carrinho",
    titulo: "Pedidos",
    descricao:
      "A coluna que nenhum sistema de pedido tem: quem fechou, o agente ou uma pessoa, e qual conversa gerou.",
    interativo: "Leitura.",
  },
];

export default function PreviaIndice() {
  return (
    <div className="min-h-0 flex-1 overflow-auto barra-fina">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 p-6">
        <header>
          <p className="font-dado text-[10px] uppercase tracking-[0.18em] text-latao">
            Prévia de desenvolvimento
          </p>
          <h1 className="mt-1 font-display text-[26px] font-bold tracking-[-0.03em] text-texto">
            As telas novas, sem banco
          </h1>
          <p className="mt-2 max-w-[64ch] text-[13px] leading-relaxed text-texto-suave">
            São os mesmos componentes do painel, renderizados fora da árvore autenticada. Nenhum
            deles foi alterado para caber aqui — o que quebrar na prévia quebra igual em produção.
          </p>
        </header>

        <div className="rounded-2 border border-borda bg-superficie-2 p-3.5">
          <h2 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-texto-fraco">
            O que é real e o que não é
          </h2>
          <ul className="flex flex-col gap-1 text-[12px] leading-snug text-texto-suave">
            <li>
              <strong className="text-texto">Real:</strong> todo o comportamento — arraste, conexão,
              validação, medida de passos, desfazer, troca de tema, responsividade. A validação e a
              régua de passos rodam o mesmo código de `@mensvra/core` que tem 39 testes.
            </li>
            <li>
              <strong className="text-texto">Demonstração:</strong> os dados. Nada foi lido do
              Postgres, e nada é gravado — os botões de salvar e publicar não persistem.
            </li>
            <li>
              <strong className="text-texto">Fora daqui:</strong> inbox, contatos e ajustes. Eles
              consultam o banco para renderizar qualquer coisa, então não têm prévia.
            </li>
          </ul>
        </div>

        <ul className="flex flex-col gap-2">
          {TELAS.map((t) => (
            <li key={t.href}>
              <Link
                href={t.href}
                className="flex gap-3 rounded-2 border border-borda bg-superficie p-3.5 transition-colors hover:border-borda-forte"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2 bg-superficie-3 text-[16px] text-texto-suave">
                  <Icone nome={t.icone} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block font-display text-[14px] font-bold text-texto">
                    {t.titulo}
                  </span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-texto-suave">
                    {t.descricao}
                  </span>
                  <span className="mt-1 block text-[11px] leading-snug text-texto-fraco">
                    <strong className="font-medium text-latao">Experimente:</strong>{" "}
                    {t.interativo}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <p className="text-[11.5px] leading-relaxed text-texto-fraco">
          Esta rota responde <strong className="text-texto-suave">404 em produção</strong> — o
          `layout.tsx` chama `notFound()` fora de desenvolvimento. Quando o Postgres local subir, o
          painel de verdade fica em <code className="font-dado">/login</code>.
        </p>
      </div>
    </div>
  );
}
