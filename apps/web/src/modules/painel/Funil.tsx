"use client";

import { formatarNumero } from "@mensvra/ui";

/**
 * O FUNIL COM OS VAZAMENTOS VISÍVEIS — o desenho que o produto vende.
 *
 * O material comercial abre dizendo que entre a mensagem e o caixa existem três
 * vazamentos, e que ninguém os mede porque cada um acontece num sistema
 * diferente. Esta tela é essa frase virando instrumento: as quatro etapas em
 * volume real, e entre elas o que se perdeu, em latão.
 *
 * O QUE ELE FAZ DE DIFERENTE de um funil de CRM comum: um funil normal desenha
 * as etapas e deixa a queda implícita — quem quiser saber quanto perdeu subtrai
 * de cabeça. Aqui a PERDA é o elemento gráfico principal, com nome e número, no
 * espaço ENTRE as etapas. É a diferença entre "converti 7%" e "312 pessoas
 * falaram com você e ninguém respondeu".
 *
 * LARGURA PROPORCIONAL AO VOLUME, e não etapas de tamanho igual. Barras iguais
 * com número dentro escondem exatamente a informação que o desenho existe para
 * mostrar: onde o estreitamento é brutal.
 */

export interface EtapaDoFunil {
  readonly chave: string;
  readonly rotulo: string;
  readonly valor: number;
  /** Como chamar quem NÃO passou desta etapa para a próxima. */
  readonly perdaRotulo?: string;
  /** Para onde mandar quem quiser agir sobre a perda. */
  readonly acao?: { readonly href: string; readonly texto: string };
}

export function Funil({ etapas }: { readonly etapas: readonly EtapaDoFunil[] }) {
  const topo = etapas[0]?.valor ?? 1;

  return (
    <section
      className="rounded-2 border border-borda bg-superficie p-4"
      aria-label="Do primeiro contato ao pedido"
    >
      <header className="mb-4">
        <h2 className="font-display text-[15px] font-bold tracking-[-0.02em] text-texto">
          Do primeiro “oi” até o pedido
        </h2>
        <p className="mt-0.5 text-[11.5px] text-texto-fraco">
          Últimos 30 dias. O que aparece em latão é o que se perdeu no caminho.
        </p>
      </header>

      <ol className="flex flex-col">
        {etapas.map((etapa, i) => {
          const proxima = etapas[i + 1];
          const perda = proxima ? etapa.valor - proxima.valor : 0;
          const percentualDoTopo = topo > 0 ? (etapa.valor / topo) * 100 : 0;
          const percentualDaPerda = etapa.valor > 0 ? (perda / etapa.valor) * 100 : 0;

          return (
            <li key={etapa.chave}>
              <div className="flex items-center gap-3">
                <div
                  className="flex h-11 min-w-[92px] items-center rounded-2 px-3"
                  style={{
                    // `max` de 92px: a última etapa de um funil bom é pequena, e
                    // uma barra de 4px com "87" espremido dentro deixaria de ser
                    // legível justamente no número que mais importa.
                    width: `max(92px, ${percentualDoTopo}%)`,
                    background:
                      i === etapas.length - 1
                        ? "var(--no-dinheiro)"
                        : `color-mix(in srgb, var(--acento) ${88 - i * 18}%, var(--superficie-3))`,
                  }}
                >
                  <span
                    className="font-display text-[19px] font-bold tabular-nums tracking-[-0.03em]"
                    style={{ color: "var(--acento-texto)" }}
                  >
                    {formatarNumero(etapa.valor)}
                  </span>
                </div>
                <span className="text-[12.5px] font-medium text-texto-suave">{etapa.rotulo}</span>
              </div>

              {proxima && perda > 0 ? (
                <div className="flex items-center gap-2 py-1.5 pl-4">
                  {/* A linha vertical liga as duas etapas; é ela que faz a perda
                      ser lida como algo que acontece ENTRE elas, e não como uma
                      quinta etapa. */}
                  <span
                    aria-hidden
                    className="h-7 w-px shrink-0"
                    style={{ background: "var(--no-dinheiro)" }}
                  />
                  <p className="text-[11.5px] leading-snug">
                    <span className="font-dado font-medium tabular-nums text-latao">
                      −{formatarNumero(perda)}
                    </span>{" "}
                    <span className="text-texto-suave">{etapa.perdaRotulo}</span>{" "}
                    <span className="text-texto-fraco">
                      ({Math.round(percentualDaPerda)}% desta etapa)
                    </span>
                    {etapa.acao ? (
                      <>
                        {" · "}
                        <a
                          href={etapa.acao.href}
                          className="font-medium text-acento underline-offset-2 hover:underline"
                        >
                          {etapa.acao.texto}
                        </a>
                      </>
                    ) : null}
                  </p>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
