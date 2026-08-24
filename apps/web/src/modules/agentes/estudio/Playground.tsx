"use client";

import { useRef, useState } from "react";

import { definicaoDaTool } from "@mensvra/core/registry";
import { Botao, Icone, cn } from "@mensvra/ui";

import type { RascunhoDoAgente } from "./abas";

/**
 * O PLAYGROUND — testar o agente antes de soltá-lo num cliente real.
 *
 * A TELA É DE PRODUÇÃO; A EXECUÇÃO É SIMULADA, e isso está escrito na tela em
 * vez de escondido. A esteira `ia-turno` é da Fase C e ainda não fechou; quando
 * fechar, o que muda aqui é a função `responder` — o resto (composer, timeline,
 * painel do turno) já é o definitivo.
 *
 * POR QUE O AVISO É GRANDE E NÃO UM RODAPÉ: o painel mostra tokens e custo. Um
 * número inventado com cara de medição é pior que número nenhum — alguém
 * planejaria orçamento em cima dele. Enquanto for simulação, ela se anuncia.
 *
 * O PAINEL DA DIREITA É O PONTO DA TELA. Qualquer chat mostra a resposta; o que
 * o dono precisa ver para confiar no agente é o que aconteceu ATRÁS dela — que
 * ferramenta foi consultada, que trecho da base foi lido, quanto custou. Sem
 * isso, testar o agente é adivinhar.
 */

interface Turno {
  readonly id: number;
  readonly autor: "cliente" | "agente";
  readonly texto: string;
  readonly ferramentas?: readonly string[];
  readonly trechos?: readonly string[];
  readonly tokensEntrada?: number;
  readonly tokensSaida?: number;
}

export function Playground({ rascunho }: { readonly rascunho: RascunhoDoAgente }) {
  const [turnos, setTurnos] = useState<readonly Turno[]>([]);
  const [rascunhoTexto, setRascunhoTexto] = useState("");
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const proximoId = useRef(1);

  const enviar = () => {
    const texto = rascunhoTexto.trim();
    if (!texto) return;

    const doCliente: Turno = { id: proximoId.current++, autor: "cliente", texto };
    const resposta = responder(texto, rascunho, proximoId.current++);

    setTurnos((t) => [...t, doCliente, resposta]);
    setSelecionado(resposta.id);
    setRascunhoTexto("");
  };

  const turnoAberto = turnos.find((t) => t.id === selecionado && t.autor === "agente") ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 xl:flex-row">
      {/* ───────────────────────────────── a conversa */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="mb-3 flex items-start gap-2 rounded-2 border border-atencao/40 bg-atencao-fraco px-3 py-2">
          <Icone nome="alerta" className="mt-px shrink-0 text-[14px] text-atencao" aria-hidden />
          <p className="text-[11.5px] leading-snug text-texto">
            <strong className="font-semibold">Execução simulada.</strong> As respostas, ferramentas
            e números abaixo são de demonstração — nenhum provedor de IA foi chamado, e o custo
            mostrado não é medição. A esteira real entra com a Fase C.
          </p>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-2 border border-borda bg-superficie-2 p-3 barra-fina">
          {turnos.length === 0 ? (
            <div className="m-auto max-w-[38ch] text-center">
              <Icone nome="conversa" className="text-[22px] text-texto-fraco" aria-hidden />
              <p className="mt-2 text-[12.5px] text-texto-suave">
                Escreva como um cliente escreveria.
              </p>
              <p className="mt-1 text-[11px] leading-snug text-texto-fraco">
                Tente “quanto custa o óleo de 900ml?” ou “quero falar com um atendente” para ver o
                agente decidir entre consultar e transferir.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {turnos.map((t) =>
                t.autor === "cliente" ? (
                  <li key={t.id} className="max-w-[80%] self-end">
                    <p className="rounded-2 rounded-br-none bg-acento px-3 py-2 text-[12.5px] leading-snug text-acento-texto">
                      {t.texto}
                    </p>
                  </li>
                ) : (
                  <li key={t.id} className="max-w-[85%] self-start">
                    <button
                      type="button"
                      onClick={() => setSelecionado(t.id)}
                      className={cn(
                        "rounded-2 rounded-bl-none border px-3 py-2 text-left text-[12.5px] leading-snug transition-colors",
                        selecionado === t.id
                          ? "border-roxo bg-superficie text-texto"
                          : "border-borda bg-superficie text-texto-suave hover:border-borda-forte",
                      )}
                    >
                      {t.texto}
                      {t.ferramentas && t.ferramentas.length > 0 ? (
                        <span className="mt-1.5 flex flex-wrap gap-1">
                          {t.ferramentas.map((f) => (
                            <span
                              key={f}
                              className="rounded-cheio bg-roxo-fraco px-1.5 py-px font-dado text-[9px] text-roxo"
                            >
                              {f}
                            </span>
                          ))}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ),
              )}
            </ul>
          )}
        </div>

        <div className="mt-3 flex gap-2">
          <input
            value={rascunhoTexto}
            onChange={(e) => setRascunhoTexto(e.target.value)}
            onKeyDown={(e) => {
              // Enter envia; Shift+Enter quebraria linha se isto fosse textarea.
              // É um `input` porque cliente de WhatsApp manda frase curta, e um
              // campo alto convidaria a escrever um e-mail — que não é o teste.
              if (e.key === "Enter") enviar();
            }}
            placeholder="Escreva como um cliente…"
            className="flex-1 rounded-2 border border-borda bg-superficie px-3 py-2 text-[13px] outline-none placeholder:text-texto-fraco focus:border-acento"
          />
          <Botao variante="primario" onClick={enviar} disabled={!rascunhoTexto.trim()}>
            Enviar
          </Botao>
          {turnos.length > 0 ? (
            <Botao
              onClick={() => {
                setTurnos([]);
                setSelecionado(null);
              }}
            >
              Limpar
            </Botao>
          ) : null}
        </div>
      </div>

      {/* ───────────────────────────────── o que aconteceu atrás */}
      <aside
        // Coluna lateral no largo; embaixo da conversa no estreito.
        //
        // Antes era `hidden … xl:flex`: quem testava um agente num notebook de
        // 1366px não via NADA do que ele consultou antes de responder — que é a
        // única coisa que distingue este playground de uma caixa de chat. O
        // painel é a resposta a "por que ele disse isso"; escondê-lo esvazia a
        // tela inteira.
        className={
          "flex shrink-0 flex-col overflow-y-auto rounded-2 border border-borda bg-superficie p-3 barra-fina " +
          "max-xl:max-h-[38vh] xl:w-[280px]"
        }
      >
        <h3 className="font-display text-[12px] font-bold text-texto">Dentro do turno</h3>
        {!turnoAberto ? (
          <p className="mt-2 text-[11px] leading-snug text-texto-fraco">
            Clique numa resposta do agente para ver o que ele consultou antes de escrevê-la.
          </p>
        ) : (
          <div className="mt-3 flex flex-col gap-3">
            <Secao titulo="Ferramentas chamadas">
              {turnoAberto.ferramentas && turnoAberto.ferramentas.length > 0 ? (
                <ul className="flex flex-col gap-1.5">
                  {turnoAberto.ferramentas.map((f) => {
                    const def = definicaoDaTool(f);
                    return (
                      <li key={f} className="rounded-2 border border-borda bg-superficie-2 p-2">
                        <p className="font-dado text-[10.5px] text-roxo">{f}</p>
                        <p className="mt-0.5 text-[10.5px] leading-snug text-texto-fraco">
                          {def?.descricao ?? "Ferramenta desconhecida."}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[10.5px] text-texto-fraco">
                  Nenhuma — respondeu com o que já sabia.
                </p>
              )}
            </Secao>

            <Secao titulo="Trechos da base">
              {turnoAberto.trechos && turnoAberto.trechos.length > 0 ? (
                <ul className="flex flex-col gap-1">
                  {turnoAberto.trechos.map((t) => (
                    <li
                      key={t}
                      className="border-l-2 border-borda-forte pl-2 font-prosa text-[11px] leading-snug text-texto-suave"
                    >
                      {t}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[10.5px] text-texto-fraco">Nenhum.</p>
              )}
            </Secao>

            <Secao titulo="Consumo">
              <dl className="flex flex-col gap-1 text-[11px]">
                <Medida rotulo="entrada" valor={`${turnoAberto.tokensEntrada ?? 0} tokens`} />
                <Medida rotulo="saída" valor={`${turnoAberto.tokensSaida ?? 0} tokens`} />
                <Medida rotulo="modelo" valor={rascunho.modelo} mono />
              </dl>
              <p className="mt-1.5 text-[10px] leading-snug text-texto-fraco">
                Números de demonstração. O consumo real é gravado por turno e aparece em
                Desempenho.
              </p>
            </Secao>
          </div>
        )}
      </aside>
    </div>
  );
}

function Secao({ titulo, children }: { readonly titulo: string; readonly children: React.ReactNode }) {
  return (
    <section>
      <h4 className="mb-1 text-[9.5px] font-semibold uppercase tracking-[0.09em] text-texto-fraco">
        {titulo}
      </h4>
      {children}
    </section>
  );
}

function Medida({
  rotulo,
  valor,
  mono = false,
}: {
  readonly rotulo: string;
  readonly valor: string;
  readonly mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-texto-fraco">{rotulo}</dt>
      <dd className={cn("text-texto-suave", mono && "font-dado text-[10.5px]")}>{valor}</dd>
    </div>
  );
}

/**
 * O SIMULADOR — determinístico, e por isso útil.
 *
 * Não tenta parecer um modelo: tenta demonstrar o CAMINHO de decisão que o
 * agente segue, que é o que o dono precisa entender antes de publicar — quando
 * ele consulta, quando ele transfere, quando ele só responde. Uma resposta
 * aleatória seria mais convincente e menos informativa.
 *
 * Trocar isto pela esteira real é substituir esta função por uma chamada ao job
 * `ia-turno`; a forma do retorno já é a que o painel do turno consome.
 */
function responder(entrada: string, rascunho: RascunhoDoAgente, id: number): Turno {
  const texto = entrada.toLocaleLowerCase("pt-BR");
  const tem = (n: string) => rascunho.toolsHabilitadas.includes(n);

  const querHumano =
    rascunho.gatilhosDeHandoff.some((g) => g && texto.includes(g.toLocaleLowerCase("pt-BR"))) ||
    /atendente|humano|pessoa|gerente/.test(texto);

  if (querHumano) {
    return {
      id,
      autor: "agente",
      texto:
        "Claro, vou chamar alguém do time agora. Só um instante que já te passo para um atendente.",
      ferramentas: ["chamarHumano"],
      tokensEntrada: 380 + entrada.length,
      tokensSaida: 42,
    };
  }

  const perguntaPreco = /pre[çc]o|quanto custa|valor|or[çc]amento|tabela/.test(texto);
  if (perguntaPreco) {
    return tem("buscarCatalogo")
      ? {
          id,
          autor: "agente",
          texto:
            "Consultei aqui: o óleo de soja 900ml está R$ 6,49 na caixa com 20 unidades, e R$ 6,89 avulso. Quer que eu já monte o pedido?",
          ferramentas: ["buscarCatalogo", "detalheItem"],
          tokensEntrada: 620 + entrada.length,
          tokensSaida: 68,
        }
      : {
          id,
          autor: "agente",
          texto:
            "Posso te passar para alguém do time confirmar o preço — não tenho acesso ao catálogo para responder isso com segurança.",
          ferramentas: ["chamarHumano"],
          tokensEntrada: 410 + entrada.length,
          tokensSaida: 51,
          trechos: [],
        };
  }

  const perguntaPolitica = /entrega|prazo|garantia|troca|devolu[çc]|pagamento|boleto/.test(texto);
  if (perguntaPolitica && tem("buscarConhecimento")) {
    return {
      id,
      autor: "agente",
      texto:
        "Pelo que consta aqui: entregamos em até 48 horas para a capital e 72 horas para o interior, com pedido mínimo de R$ 300.",
      ferramentas: ["buscarConhecimento"],
      trechos: [
        "Política de entrega — capital em até 48h; interior em até 72h úteis.",
        "Pedido mínimo de R$ 300 para entrega sem taxa.",
      ],
      tokensEntrada: 890 + entrada.length,
      tokensSaida: 74,
    };
  }

  return {
    id,
    autor: "agente",
    texto:
      "Entendi! Me conta um pouco mais do que você precisa que eu já vejo aqui — posso consultar produto, preço e prazo de entrega.",
    tokensEntrada: 340 + entrada.length,
    tokensSaida: 46,
  };
}
