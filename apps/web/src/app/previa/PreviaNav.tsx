"use client";

import { Espinha, type SecaoDaEspinha } from "@/componentes/Espinha";
import { AlternadorDeTema } from "@/componentes/AlternadorDeTema";
import { Simbolo } from "@/componentes/Marca";

/**
 * A ESPINHA DA PRÉVIA — o componente real, com destinos de prévia.
 *
 * Usa a `Espinha` de verdade, e não uma cópia: o ponto de olhar a prévia é ver a
 * casca que vai para produção, com a largura de 60px, o micro-rótulo, o estado
 * ativo e o comportamento no celular. Uma navegação paralela mostraria uma casca
 * que ninguém vai usar.
 *
 * O que muda são só os `href`. Inbox, Contatos e Ajustes ficam de fora porque
 * dependem de consulta ao banco para renderizar qualquer coisa — listá-los aqui
 * ofereceria um destino que quebra, e um menu que quebra ensina a desconfiar do
 * menu inteiro.
 */

const SECOES: readonly SecaoDaEspinha[] = [
  { href: "/previa/painel", rotulo: "Painel", icone: "painel" },
  { href: "/previa/fluxos", rotulo: "Fluxos", icone: "fluxo" },
  { href: "/previa/estudio", rotulo: "Estúdio", icone: "agente" },
  { href: "/previa/conhecimento", rotulo: "Base", icone: "livro" },
  { href: "/previa/catalogo", rotulo: "Catálogo", icone: "etiqueta" },
  { href: "/previa/pedidos", rotulo: "Pedidos", icone: "carrinho" },
];

export function PreviaNav() {
  return (
    <Espinha
      secoes={SECOES}
      topo={
        <a
          href="/previa"
          className="block"
          aria-label="Prévia do Mensvra Channel"
          title="Prévia — sem banco, sem sessão"
        >
          <Simbolo tamanho={28} className="rounded-2" />
        </a>
      }
      rodape={<AlternadorDeTema compacto />}
    />
  );
}
