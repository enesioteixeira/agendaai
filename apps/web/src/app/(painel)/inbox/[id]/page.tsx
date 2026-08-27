import { notFound, redirect } from "next/navigation";

import {
  podeDevolverParaFila,
  podeResponder as podeResponderNaConversa,
  situacaoDoPrazo,
  temEscopo,
} from "@mensvra/core";
import { destinosDeTransferencia, listarEtiquetas, listarFilas, listarMotivosEncerramento, listarNotasDaConversa, listarRespostasRapidas, prisma, runWithTenant } from "@mensvra/db";
import { EstadoVazio } from "@mensvra/ui";

import { PulsoDaInbox } from "@/modules/inbox/PulsoDaInbox";
import { BarraDaConversa } from "@/modules/inbox/BarraDaConversa";
import { Composer } from "@/modules/inbox/Composer";
import { ListaDeConversas } from "@/modules/inbox/ListaDeConversas";
import { ContatoEmGaveta } from "@/modules/inbox/ContatoEmGaveta";
import { TransferirConversa } from "@/modules/inbox/TransferirConversa";
import { PainelDoContato } from "@/modules/inbox/PainelDoContato";
import { Timeline } from "@/modules/inbox/Timeline";
import { comFiltros, lerFiltros } from "@/modules/inbox/filtros";
import { lerSessao } from "@/lib/sessao";

// A inbox com uma conversa aberta: lista · timeline · contexto.
export default async function ConversaDaInboxPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sessao = await lerSessao();
  if (!sessao) redirect("/login");

  const [{ id }, query] = await Promise.all([params, searchParams]);

  if (!temEscopo(sessao, "atendimento:responder")) {
    return (
      <div className="p-6">
        <EstadoVazio
          icone="escudo"
          titulo="Sem acesso à inbox"
          descricao="Seu papel não atende conversas. Peça a um administrador o escopo atendimento:responder."
        />
      </div>
    );
  }

  const contexto = { empresaId: sessao.empresaId, usuarioId: sessao.usuarioId };

  const dados = await runWithTenant(contexto, async () => {
    const conversa = await prisma.conversa.findUnique({
      where: { id },
      include: {
        canal: true,
        atendente: true,
        // `prazoPrimeiraRespostaMin` vem junto porque é ele que diz ao núcleo
        // quando acender o alerta (80% do prazo corrido). Sem o total,
        // `situacaoDoPrazo` cai na janela conservadora de 5 min e a conversa de
        // uma fila de 4 horas só ficaria âmbar nos últimos minutos.
        fila: { select: { id: true, nome: true, prazoPrimeiraRespostaMin: true } },
        etiquetas: { include: { etiqueta: true } },
        cliente: {
          include: {
            identidades: {
              where: { deletedAt: null },
              orderBy: { tipo: "asc" },
            },
          },
        },
        // 500 é o teto da janela que a tela desenha de uma vez; conversa mais
        // longa que isso pede paginação para trás, não uma página de 3 mil
        // bolhas que trava o navegador.
        mensagens: {
          // `deletedAt: null` NÃO é injetado pela extension de tenancy — ela só
          // injeta `empresaId`. Cada leitura de dado de titular escreve o
          // filtro à mão, e esta esquecia: depois que a anonimização passou a
          // existir, a timeline continuaria exibindo o conteúdo que o titular
          // pediu para apagar.
          where: { deletedAt: null },
          orderBy: { criadoEm: "asc" },
          take: 500,
          include: { autor: { select: { nome: true } } },
        },
      },
    });

    // `notFound` e não 403 quando a conversa é de outro tenant: a extension de
    // tenancy já a torna invisível, e distinguir "não existe" de "não é sua"
    // confirmaria a existência de um id alheio.
    if (!conversa || conversa.deletedAt) return null;

    // Tudo o que a tela precisa depois de saber a conversa, de uma vez só. As
    // respostas rápidas dependem da FILA dela (`listarRespostasRapidas` devolve
    // as da fila mais as gerais), e é por isso que este bloco não pode entrar no
    // mesmo `Promise.all` da conversa.
    const [notas, motivos, catalogoDeEtiquetas, respostas, filas, destinos] = await Promise.all([
      listarNotasDaConversa(conversa.id),
      listarMotivosEncerramento(),
      listarEtiquetas(),
      listarRespostasRapidas(conversa.filaId),
      listarFilas(),
      // Vazio para quem não supervisiona: a lista de para-quem-mover não é
      // informação de atendente, e a consulta nem chega a rodar.
      temEscopo(sessao, "atendimento:supervisionar")
        ? destinosDeTransferencia(conversa.id)
        : Promise.resolve([]),
    ]);

    return { conversa, notas, motivos, catalogoDeEtiquetas, respostas, filas, destinos };
  });

  if (!dados) notFound();
  const { conversa, notas, motivos, catalogoDeEtiquetas, respostas, filas, destinos } = dados;
  const filtros = lerFiltros(query, filas);

  const encerrada = conversa.estado === "encerrada";
  const souOAtendente = conversa.atendenteUsuarioId === sessao.usuarioId;
  // Responder também assume a conversa (ver `responderConversaAction`), então o
  // composer aparece na fila; o que ele não faz é deixar escrever em conversa de
  // outro atendente ou já encerrada. NOTA INTERNA não passa por esta porta: o
  // composer sempre a oferece, porque nota nenhuma chega ao cliente e anotar o
  // que aconteceu depois do encerramento é quando ela mais vale.
  //
  // A REGRA VEM DO NÚCLEO, e é a MESMA que a server action consulta. Enquanto
  // ela estava escrita aqui e lá separadamente, as duas divergiram — a tela
  // escondia o botão de devolver e o endpoint aceitava o POST de qualquer
  // colega. Uma tela que decide sozinha quem pode agir é uma segunda opinião
  // sobre autorização, e a segunda opinião é sempre a que vaza.
  const quemAge = {
    usuarioId: sessao.usuarioId,
    supervisiona: temEscopo(sessao, "atendimento:supervisionar"),
  };
  const podeResponder = podeResponderNaConversa(conversa, quemAge);
  const podeDevolver = podeDevolverParaFila(conversa, quemAge);

  // A situação do prazo é do NÚCLEO, com o mesmo instante de referência que a
  // lista usa. Um `if` de "está atrasada?" nesta página seria uma segunda
  // verdade sobre o mesmo compromisso.
  const situacaoPrazo = situacaoDoPrazo(
    new Date(),
    conversa.prazoPrimeiraRespostaEm,
    conversa.primeiraRespostaEm,
    conversa.fila?.prazoPrimeiraRespostaMin,
  );

  return (
    // Uma coluna de cada vez conforme a largura permite:
    //   celular → só a conversa (com "voltar" na barra)
    //   ≥ lg    → lista + conversa
    //   ≥ xl    → lista + conversa + contexto
    // O contato é o primeiro a sair porque é apoio; a conversa é o trabalho.
    <div className="grid h-full grid-cols-1 overflow-hidden lg:grid-cols-[340px_1fr] xl:grid-cols-[340px_1fr_300px]">
      <PulsoDaInbox />

      {/* A lista some no celular: quem abriu a conversa quer a conversa, e
          empilhar as duas faria rolar cem itens até chegar na primeira bolha. */}
      <div className="hidden min-h-0 lg:grid">
        <ListaDeConversas
          filtros={filtros}
          filas={filas}
          ativaId={conversa.id}
          empresaId={sessao.empresaId}
          usuarioId={sessao.usuarioId}
        />
      </div>

      <section aria-label="Conversa" className="flex min-h-0 flex-col bg-fundo">
        {/* Sem a lista ao lado, o caminho de volta precisa existir na tela — e
            precisa voltar para o MESMO recorte, senão o operador perde o filtro
            a cada conversa que abre. */}
        <a
          href={comFiltros("/inbox", filtros)}
          className="border-b border-borda bg-superficie px-4 py-2 text-[12px] text-acento lg:hidden"
        >
          ← Todas as conversas
        </a>

        <BarraDaConversa
          conversa={{
            id: conversa.id,
            estado: conversa.estado,
            cliente: conversa.cliente,
            canal: conversa.canal,
            atendente: conversa.atendente,
            fila: conversa.fila,
            situacaoPrazo,
            prazoPrimeiraRespostaEm: conversa.prazoPrimeiraRespostaEm,
            criadoEm: conversa.criadoEm,
            primeiraRespostaEm: conversa.primeiraRespostaEm,
          }}
          // O instante nasce AQUI, no server component que já é dinâmico, e
          // desce como valor. Calculado dentro da barra, o servidor e a
          // hidratação produziriam números diferentes para a mesma espera.
          agora={new Date()}
          podeAssumir={temEscopo(sessao, "atendimento:assumir")}
          podeDevolver={podeDevolver}
          motivos={motivos}
          etiquetas={conversa.etiquetas.map((e) => ({
            id: e.etiqueta.id,
            nome: e.etiqueta.nome,
            cor: e.etiqueta.cor,
          }))}
          catalogoDeEtiquetas={catalogoDeEtiquetas}
          // Abaixo de `xl` a terceira coluna não existe, e o contato ia junto.
          // A gaveta devolve o conteúdo sem mexer no layout de quem tem
          // largura — ela mesma se esconde a partir de `xl`.
          slotContato={
            <>
              <ContatoEmGaveta
                contato={conversa.cliente}
                conversaIniciadaEm={conversa.criadoEm}
              />
              {encerrada ? null : (
                <TransferirConversa conversaId={conversa.id} destinos={destinos} />
              )}
            </>
          }
        />

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 barra-fina">
          <Timeline mensagens={conversa.mensagens} notas={notas} />
        </div>

        <Composer
          conversaId={conversa.id}
          respostas={respostas}
          podeResponder={podeResponder}
          {...(podeResponder
            ? {}
            : {
                motivoDeNaoResponder: encerrada
                  ? "Conversa encerrada. Reabra para voltar a responder — a nota interna continua disponível."
                  : `Em atendimento com ${conversa.atendente?.nome ?? "outro atendente"}. Você ainda pode deixar uma nota interna.`,
              })}
        />
      </section>

      {/* O contexto do contato é apoio: sai primeiro quando falta largura — e
          abaixo de `xl` volta pela gaveta do botão "Contato" na barra, em vez
          de deixar de existir. */}
      <div className="hidden min-h-0 xl:grid">
        <PainelDoContato contato={conversa.cliente} conversaIniciadaEm={conversa.criadoEm} />
      </div>
    </div>
  );
}
