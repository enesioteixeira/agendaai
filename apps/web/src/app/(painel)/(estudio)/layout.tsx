import type { ReactNode } from "react";

import { ColunaContextual } from "@/componentes/ColunaContextual";

/**
 * O ESTÚDIO — onde o tenant constrói quem atende no lugar dele.
 *
 * É um GRUPO DE ROTAS (`(estudio)`), e não um segmento: as três telas continuam
 * em `/agentes`, `/fluxos` e `/conhecimento`, sem `/estudio/` na URL. O grupo
 * existe só para que as três compartilhem esta coluna — mover `/agentes` para
 * `/estudio/agentes` quebraria links já em circulação por ganho nenhum.
 *
 * A ORDEM DOS TRÊS ITENS É A ORDEM DE CONSTRUÇÃO, e não o alfabeto. Quem chega
 * primeiro cria um agente (o quem), depois desenha o fluxo que decide quando
 * chamá-lo (o quando), e por último sobe o material que ele vai citar (o quê).
 * Uma lista alfabética começaria em "Conhecimento", que é a única das três que
 * não faz sentido sozinha.
 */
export default function EstudioLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <ColunaContextual
        titulo="Estúdio"
        descricao="Quem atende, quando atende e o que sabe."
        grupos={[
          {
            itens: [
              { href: "/agentes", rotulo: "Agentes", icone: "agente" },
              { href: "/fluxos", rotulo: "Fluxos", icone: "fluxo" },
              {
                href: "/conhecimento",
                rotulo: "Conhecimento",
                icone: "livro",
                selo: "em breve",
                ativo: false,
              },
            ],
          },
        ]}
      />
      <div className="min-h-0 min-w-0 flex-1 overflow-auto barra-fina">{children}</div>
    </div>
  );
}
