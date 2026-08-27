import type { ReactNode } from "react";

import { ColunaContextual } from "@/componentes/ColunaContextual";

/**
 * AJUSTES — o que a empresa configura uma vez e revisita de vez em quando.
 *
 * Grupo de rotas pelo mesmo motivo do estúdio e do catálogo: `/configuracoes/*`
 * e `/integracoes` são a mesma seção na espinha e precisam da mesma coluna, mas
 * `/integracoes` não é filha de `/configuracoes` na URL — e não vai virar, porque
 * mudar URL publicada quebra link que já circula.
 *
 * A coluna nasceu junto com "Plano e consumo". Antes dela, `/configuracoes` era
 * a tela de EQUIPE e mais nada aparecia na navegação: `/configuracoes/canais` e
 * `/configuracoes/atendimento` só se alcançavam por link de outra tela, e a
 * tela de plano teria nascido inalcançável.
 *
 * O guard de escopo NÃO fica aqui. Cada destino tem o seu (`config:usuarios`,
 * `config:canais`, `config:empresa`, `atendimento:configurar`), e são diferentes
 * de propósito: quem convida gente não é necessariamente quem troca o plano.
 * Um guard único no layout teria de escolher o mais frouxo — e o mais frouxo
 * aqui dá acesso a dinheiro.
 */
export default function AjustesLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <ColunaContextual
        titulo="Ajustes"
        descricao="Quem entra, por onde as conversas chegam e o que a empresa paga."
        grupos={[
          {
            titulo: "Empresa",
            itens: [
              { href: "/configuracoes", rotulo: "Equipe", icone: "pessoas", exato: true },
              { href: "/configuracoes/plano", rotulo: "Plano e consumo", icone: "dinheiro" },
            ],
          },
          {
            titulo: "Operação",
            itens: [
              { href: "/configuracoes/canais", rotulo: "Canais", icone: "antena" },
              { href: "/configuracoes/atendimento", rotulo: "Atendimento", icone: "conversa" },
              { href: "/integracoes", rotulo: "Integrações", icone: "plugue" },
            ],
          },
        ]}
      />
      <div className="min-h-0 min-w-0 flex-1 overflow-auto barra-fina">{children}</div>
    </div>
  );
}
