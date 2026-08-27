import type { ReactNode } from "react";

import { ColunaContextual } from "@/componentes/ColunaContextual";

/**
 * CATÁLOGO — o que a empresa vende e o que já foi vendido.
 *
 * Grupo de rotas pelo mesmo motivo do estúdio: `/catalogo` e `/pedidos` são
 * irmãos na URL e compartilham esta coluna sem ganhar um segmento a mais.
 *
 * As duas telas chegam na Fase F (doc 12 §10). Estão aqui esmaecidas de
 * propósito: a espinha aponta para esta seção, e uma seção que existe na
 * navegação e devolve 404 é pior do que uma que diz honestamente o que falta.
 */
export default function CatalogoLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <ColunaContextual
        titulo="Catálogo"
        descricao="Itens, preços e os pedidos que a conversa fechou."
        grupos={[
          {
            itens: [
              { href: "/catalogo", rotulo: "Itens", icone: "etiqueta", exato: true },
              { href: "/pedidos", rotulo: "Pedidos", icone: "carrinho" },
            ],
          },
        ]}
      />
      <div className="min-h-0 min-w-0 flex-1 overflow-auto barra-fina">{children}</div>
    </div>
  );
}
