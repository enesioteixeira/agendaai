import { redirect } from "next/navigation";

import { temEscopo } from "@mensvra/core";
import { listarEquipe, runWithTenant } from "@mensvra/db";
import { Badge, EstadoVazio, formatarData } from "@mensvra/ui";

import { CabecalhoDaTela } from "@/componentes/CabecalhoDaTela";
import { Listagem } from "@/componentes/Listagem";
import { GatilhoRevelavel, PainelRevelavel, Revelavel } from "@/componentes/Revelavel";
import { ConvidarForm } from "@/modules/identidade/ConvidarForm";
import { lerSessao } from "@/lib/sessao";

/**
 * Ajustes → Equipe (`config:usuarios`).
 *
 * Foi a última tela viva a sair do CSS inline da fundação anterior
 * (`estilos-ponte`): tabela crua, título sem a face de display, formulário de
 * convite sempre aberto no topo. Agora é chassi — `Listagem` (tabela no
 * desktop, cartões no celular), `CabecalhoDaTela` e o convite atrás do botão
 * "Convidar pessoa", que abre sozinho quando a equipe ainda é só quem criou a
 * empresa.
 *
 * Server component: busca sob o tenant da sessão; quem não tem o escopo vê a
 * recusa, não a lista.
 */
export default async function ConfiguracoesPage() {
  const sessao = await lerSessao();
  if (!sessao) redirect("/login");

  if (!temEscopo(sessao, "config:usuarios")) {
    return (
      <div className="p-4 md:p-6">
        <EstadoVazio
          icone="escudo"
          titulo="Sem acesso à equipe"
          descricao="Seu papel não gerencia usuários. Peça a um administrador o escopo config:usuarios."
        />
      </div>
    );
  }

  const equipe = await runWithTenant(
    { empresaId: sessao.empresaId, usuarioId: sessao.usuarioId },
    () => listarEquipe(),
  );

  // Sozinho na empresa e sem convite pendente: a tela abre já convidando. É o
  // estado do primeiro dia, e o formulário fechado atrás de um botão faria a
  // pessoa procurar o que a tela existe para oferecer.
  const soEu = equipe.membros.length <= 1 && equipe.convitesPendentes.length === 0;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 md:p-6">
      <Revelavel abertoInicialmente={soEu}>
        <CabecalhoDaTela
          titulo="Equipe"
          descricao="Quem entra no painel e com que papel. O convite gera um link; quem o abre cria a conta já vinculada à empresa."
          acoes={<GatilhoRevelavel icone="pessoas">Convidar pessoa</GatilhoRevelavel>}
        />
        <PainelRevelavel
          titulo="Convidar para a equipe"
          descricao="O link vale por 7 dias e só serve para o e-mail convidado."
        >
          <ConvidarForm papeis={equipe.papeis} />
        </PainelRevelavel>
      </Revelavel>

      {equipe.convitesPendentes.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-texto-fraco">
            Convites pendentes ({equipe.convitesPendentes.length})
          </h2>
          <Listagem
            linhas={equipe.convitesPendentes}
            chaveDaLinha={(c) => c.id}
            vazioTitulo="Nenhum convite pendente"
            colunas={[
              { chave: "email", rotulo: "E-mail", principal: true, conteudo: (c) => c.email },
              { chave: "papel", rotulo: "Papel", conteudo: (c) => c.papelNome },
              {
                chave: "expira",
                rotulo: "Expira em",
                direita: true,
                conteudo: (c) => (
                  <span className="text-texto-suave">{formatarData(c.expiraEm)}</span>
                ),
              },
            ]}
          />
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-texto-fraco">
          Membros ({equipe.membros.length})
        </h2>
        <Listagem
          linhas={equipe.membros}
          chaveDaLinha={(m) => m.vinculoId}
          vazioIcone="pessoas"
          vazioTitulo="Ninguém na equipe ainda"
          vazioDescricao="Convide a primeira pessoa pelo botão acima."
          colunas={[
            {
              chave: "nome",
              rotulo: "Nome",
              principal: true,
              conteudo: (m) => <span className="font-medium text-texto">{m.nome}</span>,
            },
            {
              chave: "email",
              rotulo: "E-mail",
              conteudo: (m) => <span className="text-texto-suave">{m.email}</span>,
            },
            { chave: "papel", rotulo: "Papel", conteudo: (m) => m.papelNome },
            {
              chave: "situacao",
              rotulo: "Situação",
              direita: true,
              conteudo: (m) =>
                m.ativo ? (
                  <Badge tom="sucesso">ativo</Badge>
                ) : (
                  <Badge tom="neutro">inativo</Badge>
                ),
            },
          ]}
        />
      </section>
    </div>
  );
}
