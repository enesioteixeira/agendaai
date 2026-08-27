import { Icone } from "@mensvra/ui";

import type { CargaDoTime, SituacaoDaFila } from "@mensvra/db";

/**
 * O PAINEL DO TIME — o que o supervisor vê quando não está dentro de uma conversa.
 *
 * Ele ocupa o espaço que antes dizia apenas "selecione uma conversa". Não é
 * economia de rota: é onde a informação serve. O supervisor abre a inbox pelo
 * mesmo motivo do atendente — para olhar o trabalho — e mandá-lo a um
 * "/relatórios" separado seria pedir que ele escolha, ao abrir o produto, entre
 * ver a fila e ver o time. São a mesma pergunta em duas escalas.
 *
 * DUAS PERGUNTAS, NESTA ORDEM:
 *
 *   1. Onde está o incêndio? — o semáforo por fila, primeiro, porque o cliente
 *      esperando é mais urgente que o atendente ocupado.
 *   2. Quem aguenta mais uma? — a carga por pessoa, para o supervisor saber
 *      para onde mover antes de abrir a conversa.
 *
 * O QUE NÃO ESTÁ AQUI, e por quê: tempo médio de primeira resposta,
 * produtividade do mês e tempo de resolução. Não é escolha de tela — o dado não
 * existe. Não há coluna derivada de duração, e a diferença entre dois instantes
 * não se agrega com o que o Prisma oferece sem SQL cru (que não passa pela
 * extension de tenancy). Um número inventado numa tela de supervisão é pior que
 * a ausência dele: ele é usado para avaliar gente.
 */

/**
 * As quatro colunas contam a jornada da conversa, nesta ordem: o bot está com
 * ela, ela caiu na fila, alguém pegou. "Atrasadas" fecha a linha porque é a
 * única que pede ação — e é a que a cor vermelha destaca.
 *
 * "No bot" existe porque fila sem ninguém esperando NÃO é fila vazia: pode
 * haver trinta conversas vivas com a IA. Sem esta coluna, o supervisor
 * concluiria que a fila está parada e desligaria gente dela.
 */
function Numero({
  valor,
  rotulo,
  tom,
}: {
  readonly valor: number;
  readonly rotulo: string;
  readonly tom?: "perigo" | "atencao" | "neutro";
}) {
  const cor =
    valor === 0
      ? "text-texto-fraco"
      : tom === "perigo"
        ? "text-perigo"
        : tom === "atencao"
          ? "text-atencao"
          : "text-texto";

  return (
    <span className="flex flex-col items-end leading-none">
      <span className={`font-dado text-[15px] font-semibold tabular-nums ${cor}`}>{valor}</span>
      <span className="mt-0.5 text-[9.5px] uppercase tracking-[0.08em] text-texto-fraco">
        {rotulo}
      </span>
    </span>
  );
}

export function PainelDoTime({
  filas,
  time,
}: {
  readonly filas: readonly SituacaoDaFila[];
  readonly time: CargaDoTime;
}) {
  const totalEsperando = filas.reduce((s, f) => s + f.esperando, 0);
  const totalEstourando = filas.reduce((s, f) => s + f.estourando, 0);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 overflow-y-auto p-5 barra-fina">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-[17px] font-bold tracking-[-0.03em] text-texto">
          O time agora
        </h1>
        <p className="text-[12.5px] leading-relaxed text-texto-suave">
          {totalEstourando > 0 ? (
            <>
              <strong className="font-semibold text-perigo">
                {totalEstourando} {totalEstourando === 1 ? "conversa passou" : "conversas passaram"}{" "}
                do prazo
              </strong>{" "}
              sem primeira resposta.
            </>
          ) : totalEsperando > 0 ? (
            <>
              {totalEsperando} {totalEsperando === 1 ? "conversa espera" : "conversas esperam"} por
              alguém, todas dentro do prazo.
            </>
          ) : (
            "Nenhuma conversa esperando. A fila está limpa."
          )}
        </p>
      </header>

      <section className="flex flex-col gap-2">
        <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-texto-fraco">
          Filas
        </h2>

        {filas.length === 0 ? (
          <p className="rounded-2 border border-borda bg-superficie p-3 text-[12.5px] text-texto-suave">
            Nenhuma fila ativa. Crie uma em Ajustes → Atendimento para as conversas terem para onde
            ir.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {filas.map((f) => (
              <li
                key={f.filaId}
                className={`flex items-center gap-4 rounded-2 border bg-superficie px-3.5 py-2.5 ${
                  f.estourando > 0 ? "border-perigo/40" : "border-borda"
                }`}
              >
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-texto">
                  {f.nome}
                </span>
                <Numero valor={f.comBot} rotulo="no bot" />
                <Numero valor={f.esperando} rotulo="esperando" tom="atencao" />
                <Numero valor={f.emAtendimento} rotulo="atendendo" />
                <Numero valor={f.estourando} rotulo="atrasadas" tom="perigo" />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-texto-fraco">
          Carga por pessoa
        </h2>

        <ul className="flex flex-col gap-1.5">
          {/*
            A linha "sem dono" vem PRIMEIRO e é a única em que o número alto não
            acusa ninguém — ele acusa a distribuição. Enterrá-la no fim da lista
            de pessoas transformaria o problema da configuração em suspeita
            sobre o time.
          */}
          {time.semDono > 0 ? (
            <li className="flex items-center gap-3 rounded-2 border border-atencao/40 bg-atencao-fraco px-3.5 py-2.5">
              <span className="text-atencao">
                <Icone nome="alerta" aria-hidden />
              </span>
              <span className="min-w-0 flex-1 text-[13px] text-texto">
                Sem ninguém responsável
                <span className="block text-[11px] text-texto-suave">
                  A fila não conseguiu escolher atendente — confira os membros e a distribuição.
                </span>
              </span>
              <span className="font-dado text-[15px] font-semibold tabular-nums text-atencao">
                {time.semDono}
              </span>
            </li>
          ) : null}

          {time.pessoas.map((p) => (
            <li
              key={p.usuarioId}
              className="flex items-center gap-3 rounded-2 border border-borda bg-superficie px-3.5 py-2.5"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-texto">{p.nome}</span>
                <span className="block truncate text-[11px] text-texto-fraco">
                  {p.filas.length > 0 ? p.filas.join(" · ") : "não está em nenhuma fila"}
                </span>
              </span>
              <span
                className={`font-dado text-[15px] font-semibold tabular-nums ${
                  p.conversasAbertas === 0 ? "text-texto-fraco" : "text-texto"
                }`}
              >
                {p.conversasAbertas}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
