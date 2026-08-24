import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { AlternadorDeTema } from "@/componentes/AlternadorDeTema";
import { Espinha, type SecaoDaEspinha } from "@/componentes/Espinha";
import { Simbolo } from "@/componentes/Marca";
import { empresaDaSessao } from "@mensvra/db";
import { Icone } from "@mensvra/ui";

import { agendaHabilitada } from "@/lib/flags";
import { lerSessao } from "@/lib/sessao";
import { logoutAction } from "@/modules/identidade/actions";

// AS SEIS SEÇÕES DO PRODUTO.
//
// A ordem conta a história do Mensvra Channel: primeiro o que ele MEDE, depois a
// conversa (o centro de gravidade), depois com quem se conversa, depois quem
// atende no seu lugar, depois o que se vende, e por último o encanamento.
//
// A espinha lista SEÇÕES, não telas — é isso que a mantém em 60px. O que existe
// dentro de cada uma aparece na coluna contextual do `layout.tsx` da seção. Antes
// desta mudança a lateral listava treze destinos de uma vez, e treze itens numa
// coluna fixa é uma tabela de conteúdos, não uma navegação.
//
// `tambem` existe porque uma seção agrupa rotas sem prefixo comum: "Ajustes"
// cobre `/configuracoes` e `/integracoes`, e sem isso a espinha apagaria
// justamente quando o usuário está mais fundo dentro dela.
const SECOES: readonly SecaoDaEspinha[] = [
  { href: "/painel", rotulo: "Painel", icone: "painel" },
  { href: "/inbox", rotulo: "Inbox", icone: "conversa" },
  { href: "/clientes", rotulo: "Contatos", icone: "pessoas" },
  {
    href: "/agentes",
    rotulo: "Estúdio",
    icone: "agente",
    tambem: ["/fluxos", "/conhecimento"],
  },
  { href: "/catalogo", rotulo: "Catálogo", icone: "etiqueta", tambem: ["/pedidos"] },
  {
    href: "/configuracoes",
    rotulo: "Ajustes",
    icone: "engrenagem",
    tambem: ["/integracoes"],
  },
];

// A agenda é módulo CONGELADO (doc 12 §1.2) e saiu da superfície do produto: o
// comprador é distribuidor com entrega, e um menu com "Profissionais" e "Salas &
// bloqueios" diz a ele que o produto não é para ele.
//
// Só aparece com o sinalizador ligado — e as rotas também são fechadas em
// `(painel)/agenda/layout.tsx`, porque esconder do menu e deixar a URL aberta é
// meia medida: o link antigo continua circulando.
const SECAO_AGENDA: SecaoDaEspinha = {
  href: "/agenda",
  rotulo: "Agenda",
  icone: "calendario",
};

// Layout do painel — porta de entrada autenticada. Sem sessão válida, redireciona
// para /login. A identidade do tenant vem SEMPRE daqui (sessão JWT), nunca de
// URL ou input (regra inviolável 3).
export default async function PainelLayout({ children }: { children: ReactNode }) {
  const sessao = await lerSessao();
  if (!sessao) redirect("/login");

  // O JWT prova QUEM é; o banco decide se ainda vale.
  //
  // O cookie dura 7 dias e não é revalidado a cada request (pendência
  // consciente registrada em `packages/db/AGENTS.md`). Sem esta checagem, uma
  // sessão cujo tenant não existe mais — empresa removida, banco restaurado de
  // backup — atravessa o painel inteiro e só falha lá na frente, como violação
  // de chave estrangeira crua na cara do usuário ("Foreign key constraint
  // violated on AgenteIA_empresaId_fkey"). Aconteceu de verdade.
  //
  // Uma query por navegação no painel é barata perto de deixar o usuário preso
  // num app que aceita a sessão e recusa toda escrita.
  //
  // Quem apaga o cookie é a rota `/api/sair`, não este arquivo: o Next proíbe
  // escrever cookie em Server Component, e a tentativa estourava ANTES do
  // redirect — a sessão órfã virava "Algo deu errado" em vez de voltar ao
  // login, exatamente no caso que esta checagem existe para resolver.
  const empresa = await empresaDaSessao(sessao.empresaId);
  if (!empresa) {
    redirect("/api/sair?motivo=sessao-invalida");
  }

  const secoes = agendaHabilitada() ? [...SECOES, SECAO_AGENDA] : SECOES;

  return (
    // `h-dvh` e não `h-screen`: no celular a barra de endereço do navegador entra
    // e sai, e `100vh` conta a altura de quando ela está escondida — o rodapé de
    // navegação ficava sob a barra do Chrome exatamente na hora de tocá-lo.
    <div className="flex h-dvh flex-col overflow-hidden bg-fundo md:flex-row">
      <Espinha
        secoes={secoes}
        topo={
          // O símbolo, não o logotipo por extenso: em 60px "MENSVRA" sairia com
          // 7px de altura de letra. O nome completo vive no `aria-label`.
          <span
            className="block"
            role="img"
            aria-label={`Mensvra Channel — ${empresa.nome}`}
            title={empresa.nome}
          >
            <Simbolo tamanho={28} className="rounded-2" />
          </span>
        }
        rodape={
          <>
            <AlternadorDeTema compacto />
            <form action={logoutAction}>
              <button
                type="submit"
                aria-label="Sair"
                title="Sair"
                className="flex h-8 w-8 items-center justify-center rounded-2 text-[16px] text-texto-fraco transition-colors hover:bg-perigo-fraco hover:text-perigo"
              >
                <Icone nome="sair" aria-hidden />
              </button>
            </form>
          </>
        }
      />

      {/* `min-h-0` e `min-w-0` deixam o filho rolar sozinho em vez de esticar a
          casca — sem eles, a inbox de altura total empurra o layout e a espinha
          some. O `pb-14` no celular abre espaço para a barra fixa de baixo. */}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden max-md:pb-14">
        {children}
      </main>
    </div>
  );
}
