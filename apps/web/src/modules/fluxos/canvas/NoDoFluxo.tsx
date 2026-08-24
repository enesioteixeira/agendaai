"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { memo } from "react";

import { FAMILIA_DO_NO, ROTULO_DE_TIPO } from "@mensvra/core/fluxo";
import { Icone, cn } from "@mensvra/ui";

import { useAnalise } from "./contexto";
import { ICONE_DO_TIPO, VAR_DA_FAMILIA, type DadosDoNo } from "./tipos";

/**
 * O NÓ DESENHADO — componente autoral, do zero.
 *
 * O React Flow entra aqui só como motor: ele posiciona, arrasta e conecta. O que
 * o nó É na tela — a barra de família, o tipo em Archivo, o passo em mono, a
 * variável que ele coleta — é tudo deste arquivo. O visual padrão da biblioteca
 * (caixa branca com borda cinza e um ponto azul) não sobreviveu a uma linha.
 *
 * ANATOMIA, e a razão de cada faixa:
 *
 *   ▌ barra de família — 3px na esquerda, cor por SUBSTÂNCIA (azul determinístico,
 *     roxo IA, ciano humano, latão dinheiro). É o que permite ler um fluxo de
 *     quarenta nós de longe e enxergar onde a IA entra e onde o dinheiro se move,
 *     sem ler uma palavra.
 *
 *   cabeçalho — o TIPO em Archivo 9px caixa alta, e o PASSO em mono. O passo é a
 *     medida que dá nome à empresa aparecendo no nó: "este cliente vai atravessar
 *     3 turnos até aqui". Nó inalcançável não mostra passo nenhum — mostra que
 *     está fora do caminho.
 *
 *   corpo — o conteúdo real, no tipo certo para ele: prosa em serifa quando é
 *     texto que o cliente vai ler, mono quando é identificador de máquina.
 *
 * PROBLEMA SE DESENHA COMO ANEL VERMELHO, NUNCA COMO COR DE FAMÍLIA. O âmbar
 * está proibido no canvas de propósito (ver o comentário das famílias no
 * `globals.css`): ele divide o matiz com o latão, e um nó de aviso âmbar ao lado
 * de um nó de cobrança latão seria a única confusão de cor real desta tela.
 */

const CLASSE_BASE =
  "relative w-[var(--no-larg)] overflow-hidden rounded-2 border bg-superficie text-left shadow-1 transition-shadow";

export const NoDoFluxo = memo(function NoDoFluxo({ data, selected }: NodeProps) {
  const dados = data as DadosDoNo;
  const { config } = dados;

  // Passo e problemas vêm do contexto: dependem do grafo inteiro e mudam em
  // todos os nós de uma vez. Ver o comentário de `contexto.ts`.
  const estado = useAnalise();
  const passo = estado?.analise.medida.porNo.get(dados.chave);
  const problemas = estado?.analise.problemas.filter((p) => p.chaveDoNo === dados.chave) ?? [];
  const familia = FAMILIA_DO_NO[config.tipo];
  const cor = VAR_DA_FAMILIA[familia];

  const temErro = problemas.some((p) => p.gravidade === "erro");
  const temAviso = problemas.some((p) => p.gravidade === "aviso");
  const aceso = estado?.noAceso === dados.chave;
  const percorrido = estado?.percorridos?.has(dados.chave) ?? false;

  // O nó `agente` é o único com saídas nomeadas: resolveu, propôs, falhou. Os
  // três desfechos precisam de arestas distintas, senão "falhou 2×" e "fechou o
  // pedido" sairiam pelo mesmo lugar e o fluxo não conseguiria separá-los.
  const saidas = config.tipo === "agente" ? SAIDAS_DO_AGENTE : [{ id: undefined, rotulo: null }];
  const ehTerminal = config.tipo === "fim" || config.tipo === "humano";

  return (
    <div
      className={cn(
        CLASSE_BASE,
        temErro
          ? "border-perigo"
          : selected
            ? "border-transparent"
            : "border-borda hover:border-borda-forte",
        percorrido && "opacity-45",
      )}
      style={{
        // A seleção e o "aceso" viram anel colorido pelo `box-shadow`, e não por
        // `border`: mudar a espessura da borda no hover reflui o nó um pixel, e
        // num canvas com quarenta deles a tela inteira estremece.
        boxShadow: selected
          ? `0 0 0 2px ${cor}, 0 14px 34px -18px ${cor}`
          : aceso
            ? `0 0 0 2px ${cor}, 0 0 26px -4px ${cor}`
            : undefined,
      }}
    >
      {/* A barra de família. `aria-hidden` porque a informação que ela carrega
          está escrita no cabeçalho — repeti-la ao leitor de tela seria ruído. */}
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ background: cor }}
      />

      <header className="flex items-center gap-1.5 border-b border-borda py-1.5 pl-3 pr-2">
        <Icone nome={ICONE_DO_TIPO[config.tipo]} className="shrink-0 text-[12px]" style={{ color: cor }} aria-hidden />
        <span
          className="font-display text-[9.5px] font-bold uppercase tracking-[0.09em]"
          style={{ color: cor }}
        >
          {ROTULO_DE_TIPO[config.tipo]}
        </span>

        <span className="ml-auto flex items-center gap-1">
          {temErro ? (
            <Icone nome="alerta" className="text-[12px] text-perigo" aria-label="Este nó tem erro" />
          ) : temAviso ? (
            <Icone nome="info" className="text-[12px] text-texto-fraco" aria-label="Este nó tem aviso" />
          ) : null}
          {passo !== undefined ? (
            <span
              className="font-dado text-[9px] tabular-nums text-texto-fraco"
              title={`${passo} ${passo === 1 ? "turno" : "turnos"} do cliente até aqui`}
            >
              {passo}
            </span>
          ) : (
            <span className="font-dado text-[9px] text-texto-fraco" title="Inalcançável a partir do início">
              —
            </span>
          )}
        </span>
      </header>

      <div className="flex flex-col gap-1 py-2 pl-3 pr-2.5">
        <CorpoDoNo dados={dados} />
      </div>

      {/* Entrada no topo. O `inicio` não tem: nada chega nele, e uma alça que não
          aceita conexão só convida a tentativa frustrada. */}
      {config.tipo !== "inicio" ? (
        <Handle type="target" position={Position.Top} className="!h-2 !w-2 !border-2 !border-superficie !bg-borda-forte" />
      ) : null}

      {/* Saída embaixo. Terminal não tem: `fim` encerra e `humano` entrega a
          conversa a uma pessoa — depois dali não existe "próximo nó". */}
      {!ehTerminal
        ? saidas.map((s, i) => (
            <Handle
              key={s.id ?? "unica"}
              id={s.id}
              type="source"
              position={Position.Bottom}
              className="!h-2.5 !w-2.5 !border-2 !border-superficie"
              // A alça herda a cor da família: puxar uma conexão de um nó de IA
              // mostra roxo saindo, e o gesto já diz o que está sendo ligado.
              // Várias saídas se espalham na largura; uma só fica no centro.
              style={{
                background: cor,
                ...(saidas.length > 1
                  ? { left: `${((i + 1) / (saidas.length + 1)) * 100}%` }
                  : {}),
              }}
              title={s.rotulo ?? undefined}
            />
          ))
        : null}
    </div>
  );
});

const SAIDAS_DO_AGENTE = [
  { id: "resolveu", rotulo: "resolveu" },
  { id: "proposta", rotulo: "propôs" },
  { id: "falhou", rotulo: "falhou" },
] as const;

function CorpoDoNo({ dados }: { readonly dados: DadosDoNo }) {
  const c = dados.config;

  switch (c.tipo) {
    case "inicio":
      return (
        <>
          <Linha
            rotulo="canais"
            valor={c.canais.length === 0 ? "todos" : `${c.canais.length} selecionado(s)`}
          />
          {c.palavrasChave.length > 0 ? (
            <Linha rotulo="palavras" valor={c.palavrasChave.slice(0, 3).join(", ")} />
          ) : null}
          {c.soForaDoHorario ? <Etiqueta>só fora do expediente</Etiqueta> : null}
        </>
      );

    case "mensagem":
      return <Prosa>{c.texto}</Prosa>;

    case "pergunta":
      return (
        <>
          <Prosa>{c.texto}</Prosa>
          <Linha rotulo="guarda em" valor={`{{${c.variavel}}}`} mono />
          {c.opcoes.length > 0 ? <Etiqueta>{`${c.opcoes.length} opções`}</Etiqueta> : null}
        </>
      );

    case "condicao":
      return (
        <p className="text-[11.5px] leading-snug text-texto-fraco">
          As condições ficam nas setas que saem daqui.
        </p>
      );

    case "acao":
      return <Linha rotulo="faz" valor={ROTULO_DA_ACAO[c.acao]} />;

    case "agente":
      return c.origem === "inline" ? (
        <>
          <p className="truncate text-[13px] font-semibold text-texto">{c.rotulo}</p>
          <Linha rotulo="modelo" valor={c.modelo ?? c.provedor} mono />
          <Linha
            rotulo="tem"
            valor={`${c.toolsHabilitadas.length} ferramenta(s) · ${c.basesVinculadas.length} base(s)`}
          />
        </>
      ) : (
        <>
          <p className="text-[13px] font-semibold text-texto">Agente publicado</p>
          <Linha rotulo="usa" valor={c.agenteId} mono />
        </>
      );

    case "humano":
      return (
        <>
          <Linha rotulo="fila" valor={c.filaId ?? "padrão da empresa"} />
          {c.motivo ? <Prosa>{c.motivo}</Prosa> : null}
        </>
      );

    case "cobrar":
      return (
        <>
          <p className="truncate text-[13px] font-semibold text-texto">{c.descricao}</p>
          <Linha
            rotulo="valor"
            valor={
              c.valorCentavos !== undefined
                ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
                    c.valorCentavos / 100,
                  )
                : c.valorDe
                  ? `{{${c.valorDe}}}`
                  : "não definido"
            }
            mono={c.valorCentavos === undefined}
          />
        </>
      );

    case "fim":
      return c.mensagemDespedida ? (
        <Prosa>{c.mensagemDespedida}</Prosa>
      ) : (
        <p className="text-[11.5px] text-texto-fraco">Encerra sem despedida.</p>
      );

    default:
      return null;
  }
}

const ROTULO_DA_ACAO = {
  salvar_variavel: "grava uma variável",
  marcar_etiqueta: "marca uma etiqueta",
  webhook_tenant: "chama um webhook",
} as const;

/**
 * O texto que o CLIENTE vai ler, em serifa.
 *
 * É a mesma regra do editor de persona: no produto inteiro, a serifa marca
 * "isto é prosa escrita por uma pessoa" e a separa de configuração. Aqui ela
 * também ajuda a bater o olho — num canvas de quarenta caixas, as que falam com
 * o cliente têm outra textura.
 */
function Prosa({ children }: { readonly children: string }) {
  return (
    <p className="line-clamp-3 font-prosa text-[12.5px] leading-snug text-texto">{children}</p>
  );
}

function Linha({
  rotulo,
  valor,
  mono = false,
}: {
  readonly rotulo: string;
  readonly valor: string;
  readonly mono?: boolean;
}) {
  return (
    <p className="flex items-baseline gap-1.5 text-[11px]">
      <span className="shrink-0 text-texto-fraco">{rotulo}</span>
      <span className={cn("min-w-0 truncate text-texto-suave", mono && "font-dado text-[10.5px]")}>
        {valor}
      </span>
    </p>
  );
}

function Etiqueta({ children }: { readonly children: string }) {
  return (
    <span className="w-fit rounded-cheio bg-superficie-3 px-1.5 py-px text-[9.5px] uppercase tracking-wide text-texto-fraco">
      {children}
    </span>
  );
}
