"use client";

import { useViewport } from "@xyflow/react";
import { useMemo } from "react";

/**
 * AS RÉGUAS DO CANVAS — a assinatura da marca, funcionando.
 *
 * A Mensvra se chama medida (*mensura*, latim), e o material comercial carrega
 * uma régua física na borda da página, com traço de milímetro e de centímetro.
 * No produto ela não existia em lugar nenhum. Aqui ela entra onde medir é real:
 * na única tela com espaço contínuo, coordenada e escala.
 *
 * NÃO É ENFEITE, e o teste disso é simples: tire a régua e alguém sente falta?
 * Sim — ao arrastar um nó para alinhar com outro fora da tela, ao voltar de um
 * zoom e não saber onde está no fluxo, ao comparar duas colunas de nós. É o que
 * régua faz no Figma e em CAD, e é por isso que as duas ferramentas a têm.
 *
 * O DESENHO É CSS, NÃO SVG. Os traços saem de `repeating-linear-gradient`, que o
 * navegador compõe na GPU: num zoom de 0,2 o traço fino ficaria a 1,6px de
 * distância e um SVG precisaria de milhares de elementos só para a régua de
 * cima. O gradiente custa o mesmo em qualquer zoom. Só os NÚMEROS são elementos
 * de verdade, e só os que cabem — abaixo de 44px entre marcas, o rótulo sairia
 * por cima do vizinho, então ele some e fica o traço.
 */

const PASSO = 8; // Mesma grade de 8px do resto da interface (--canvas-passo).
const PASSO_FORTE = 40; // A cada 5 traços — o ritmo de mm/cm da marca.
const ESPACO_MINIMO_DO_ROTULO = 44;

/** Traço fino some antes de virar textura: abaixo disto ele é sujeira, não medida. */
const ESPACO_MINIMO_DO_TRACO_FINO = 5;

interface Marca {
  readonly mundo: number;
  readonly tela: number;
}

function marcasVisiveis(
  deslocamento: number,
  zoom: number,
  tamanhoDaTela: number,
): readonly Marca[] {
  const passoNaTela = PASSO_FORTE * zoom;
  if (passoNaTela < ESPACO_MINIMO_DO_ROTULO) return [];

  const primeiro = Math.floor(-deslocamento / zoom / PASSO_FORTE) * PASSO_FORTE;
  const marcas: Marca[] = [];
  for (let mundo = primeiro; ; mundo += PASSO_FORTE) {
    const tela = mundo * zoom + deslocamento;
    if (tela > tamanhoDaTela) break;
    if (tela >= 0) marcas.push({ mundo, tela });
    // Cinto de segurança: se `zoom` chegar a zero por algum caminho, o laço
    // acima nunca avançaria na tela e travaria a aba.
    if (marcas.length > 400) break;
  }
  return marcas;
}

function fundoDeTracos(deslocamento: number, zoom: number, eixo: "x" | "y"): React.CSSProperties {
  const fino = PASSO * zoom;
  const forte = PASSO_FORTE * zoom;
  const direcao = eixo === "x" ? "to right" : "to bottom";
  const camadas: string[] = [];

  if (fino >= ESPACO_MINIMO_DO_TRACO_FINO) {
    camadas.push(
      `repeating-linear-gradient(${direcao}, color-mix(in srgb, var(--canvas-regua) 45%, transparent) 0 1px, transparent 1px ${fino}px)`,
    );
  }
  camadas.push(
    `repeating-linear-gradient(${direcao}, var(--canvas-regua) 0 1px, transparent 1px ${forte}px)`,
  );

  // O deslocamento entra como posição do fundo: é o que faz a régua correr junto
  // com o canvas ao arrastar, sem recalcular nada em JavaScript.
  const posicao = eixo === "x" ? `${deslocamento}px 0` : `0 ${deslocamento}px`;
  return {
    backgroundImage: camadas.join(","),
    backgroundPosition: camadas.map(() => posicao).join(","),
    // O traço nasce na borda que encosta no canvas e cresce para dentro.
    backgroundSize: eixo === "x" ? "auto 60%" : "60% auto",
    backgroundRepeat: "repeat",
  };
}

export function Reguas() {
  const { x, y, zoom } = useViewport();

  const horizontais = useMemo(
    () => marcasVisiveis(x, zoom, typeof window === "undefined" ? 1600 : window.innerWidth),
    [x, zoom],
  );
  const verticais = useMemo(
    () => marcasVisiveis(y, zoom, typeof window === "undefined" ? 900 : window.innerHeight),
    [y, zoom],
  );

  return (
    // `pointer-events-none` no conjunto: a régua informa, não recebe gesto. Sem
    // isso ela roubaria o arraste do canvas na faixa de cima, que é justamente
    // onde as pessoas tentam agarrar o fundo para panoramizar.
    <div aria-hidden className="pointer-events-none absolute inset-0 z-10">
      {/* RÉGUA DE CIMA */}
      <div
        className="absolute inset-x-0 top-0 h-[var(--alt-regua)] border-b border-borda bg-superficie/85 backdrop-blur-[2px]"
        style={fundoDeTracos(x, zoom, "x")}
      >
        {horizontais.map((m) => (
          <span
            key={m.mundo}
            className="absolute top-[2px] font-dado text-[8.5px] leading-none tabular-nums text-texto-fraco"
            style={{ left: m.tela + 3 }}
          >
            {m.mundo}
          </span>
        ))}
      </div>

      {/* RÉGUA DA ESQUERDA */}
      <div
        className="absolute inset-y-0 left-0 w-[var(--alt-regua)] border-r border-borda bg-superficie/85 backdrop-blur-[2px]"
        style={fundoDeTracos(y, zoom, "y")}
      >
        {verticais.map((m) => (
          <span
            key={m.mundo}
            // Girado 90°: número deitado numa régua vertical é ilegível, e
            // empilhar dígito a dígito ocuparia a largura inteira da faixa.
            className="absolute left-[2px] origin-top-left rotate-90 font-dado text-[8.5px] leading-none tabular-nums text-texto-fraco"
            style={{ top: m.tela + 3 }}
          >
            {m.mundo}
          </span>
        ))}
      </div>

      {/* O canto onde as duas se encontram — sem ele o cruzamento mostra o
          canvas por baixo e as duas faixas parecem desalinhadas. */}
      <div className="absolute left-0 top-0 h-[var(--alt-regua)] w-[var(--alt-regua)] border-b border-r border-borda bg-superficie" />
    </div>
  );
}
