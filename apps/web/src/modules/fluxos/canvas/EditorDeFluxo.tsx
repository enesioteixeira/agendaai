"use client";

import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeTypes,
} from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import "@xyflow/react/dist/style.css";
import "./fluxo.css";

import { FAMILIA_DO_NO, type GrafoDeFluxo, type TipoNo } from "@mensvra/core/fluxo";
import { Botao } from "@mensvra/ui";

import { FaixaDeValidacao } from "./FaixaDeValidacao";
import { NoDoFluxo } from "./NoDoFluxo";
import { PaletaDeNos, TIPO_ARRASTADO } from "./PaletaDeNos";
import { ReguaDePassos } from "./ReguaDePassos";
import { Reguas } from "./Reguas";
import { ContextoDeAnalise } from "./contexto";
import {
  TIPO_DE_NO_RF,
  analisar,
  configPadrao,
  paraGrafo,
  paraReactFlow,
  proximaChave,
} from "./conversao";
import { Inspetor } from "./Inspetor";
import { VAR_DA_FAMILIA, type DadosDoNo } from "./tipos";

/**
 * O EDITOR DE FLUXO.
 *
 * O React Flow é o MOTOR — arraste, zoom, conexão, seleção, minimapa. Tudo que
 * se vê é autoral: os nós, as réguas, a paleta, o inspetor, a faixa de validação
 * e a régua de passos. A folha de estilo da biblioteca entra só pelo que ela
 * precisa para funcionar (o posicionamento absoluto do painel e das alças); a
 * aparência é sobrescrita em `fluxo.css`.
 *
 * A FONTE DA VERDADE É O CANVAS, e a análise é derivada dele. O caminho é
 * sempre num sentido só: nós e arestas → grafo do domínio → validação e medida →
 * contexto → o que os nós desenham. Nada volta para o estado do canvas, e é isso
 * que impede o laço de realimentação que faria um nó pular de volta no meio do
 * arraste.
 */

// FORA do componente, e isto não é estilo: o React Flow remonta todos os nós
// quando a identidade de `nodeTypes` muda. Declarado dentro, o objeto seria novo
// a cada render e o canvas piscaria a cada tecla digitada no inspetor.
const TIPOS_DE_NO: NodeTypes = { [TIPO_DE_NO_RF]: NoDoFluxo };

const PASSO_DA_GRADE = 8;

export interface PropsEditorDeFluxo {
  readonly grafoInicial: GrafoDeFluxo;
  readonly somenteLeitura?: boolean;
  /** Chamado a cada mudança, já com o grafo do domínio pronto para gravar. */
  readonly aoMudar?: (grafo: GrafoDeFluxo) => void;
}

export function EditorDeFluxo(props: PropsEditorDeFluxo) {
  // O provider precisa envolver quem usa `useReactFlow` e `useViewport` — as
  // réguas dependem do viewport, então elas moram dentro do canvas.
  return (
    <ReactFlowProvider>
      <Miolo {...props} />
    </ReactFlowProvider>
  );
}

function Miolo({ grafoInicial, somenteLeitura = false, aoMudar }: PropsEditorDeFluxo) {
  const inicial = useMemo(
    () => paraReactFlow(grafoInicial, analisar(grafoInicial)),
    [grafoInicial],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(inicial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(inicial.edges);
  const [selecionado, setSelecionado] = useState<string | null>(null);

  const { screenToFlowPosition, fitView } = useReactFlow();
  const areaRef = useRef<HTMLDivElement>(null);

  const grafo = useMemo(() => paraGrafo(nodes, edges), [nodes, edges]);
  const analise = useMemo(() => analisar(grafo), [grafo]);

  useEffect(() => {
    aoMudar?.(grafo);
  }, [grafo, aoMudar]);

  // ─────────────────────────────────────────────────── desfazer e refazer
  const historico = useRef<GrafoDeFluxo[]>([grafoInicial]);
  const posicao = useRef(0);
  const restaurando = useRef(false);

  useEffect(() => {
    if (restaurando.current) {
      restaurando.current = false;
      return;
    }
    const topo = historico.current[posicao.current];
    if (topo && JSON.stringify(topo) === JSON.stringify(grafo)) return;
    // Um passo à frente descarta o "refazer": é o comportamento de todo editor,
    // e o contrário — manter o ramo abandonado — só confunde.
    historico.current = [...historico.current.slice(0, posicao.current + 1), grafo].slice(-60);
    posicao.current = historico.current.length - 1;
  }, [grafo]);

  const aplicar = useCallback(
    (g: GrafoDeFluxo) => {
      restaurando.current = true;
      const rf = paraReactFlow(g, analisar(g));
      setNodes(rf.nodes);
      setEdges(rf.edges);
    },
    [setNodes, setEdges],
  );

  const desfazer = useCallback(() => {
    if (posicao.current <= 0) return;
    posicao.current -= 1;
    aplicar(historico.current[posicao.current]!);
  }, [aplicar]);

  const refazer = useCallback(() => {
    if (posicao.current >= historico.current.length - 1) return;
    posicao.current += 1;
    aplicar(historico.current[posicao.current]!);
  }, [aplicar]);

  useEffect(() => {
    if (somenteLeitura) return;
    const aoTeclar = (e: KeyboardEvent) => {
      // Não sequestra o Ctrl+Z de quem está digitando num campo do inspetor: lá
      // o desfazer nativo do navegador é o certo, e roubá-lo faria o editor
      // parecer quebrado justamente onde ele funciona.
      const alvo = e.target as HTMLElement | null;
      if (alvo && /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName)) return;
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
      e.preventDefault();
      if (e.shiftKey) refazer();
      else desfazer();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [desfazer, refazer, somenteLeitura]);

  // ─────────────────────────────────────────────────────────── conexões
  const aoConectar = useCallback(
    (c: Connection) => {
      setEdges((atuais) => {
        const jaTemPadrao = atuais.some(
          (e) => e.source === c.source && (e.data as never as { aresta?: { ehPadrao?: boolean } })?.aresta?.ehPadrao,
        );
        // A PRIMEIRA saída de um nó nasce PADRÃO; as seguintes nascem
        // condicionais. É o que faz o caminho mais comum — desenhar a sequência
        // principal e só depois ramificar — não produzir erro de validação a
        // cada aresta ligada.
        const nova = {
          de: c.source!,
          para: c.target!,
          ordem: atuais.filter((e) => e.source === c.source).length,
          ehPadrao: !jaTemPadrao,
          logica: "e" as const,
          condicoes: [],
          saida: c.sourceHandle ?? undefined,
        };
        return addEdge({ ...c, data: { aresta: nova } }, atuais);
      });
    },
    [setEdges],
  );

  // ──────────────────────────────── acrescentar peça (arrastar OU clicar)
  //
  // Uma função só para os dois caminhos. O arraste é o gesto natural com mouse;
  // o CLIQUE existe porque o arraste HTML5 não tem suporte a toque — num tablet
  // a paleta inteira era decoração — e porque arrastar não é alcançável por
  // teclado. Sem este caminho, "acrescentar um nó" era uma função exclusiva de
  // quem usa mouse.
  const acrescentarNo = useCallback(
    (tipo: TipoNo, posicaoNoCanvas: { x: number; y: number }) => {
      setNodes((atuais) => {
        const chave = proximaChave(
          atuais.map((n) => (n.data as DadosDoNo).chave),
          tipo,
        );
        const novo: Node = {
          id: chave,
          type: TIPO_DE_NO_RF,
          // Encaixa na grade já ao soltar: alinhar depois é trabalho manual que
          // a grade pode fazer sozinha, e um canvas de nós desalinhados por três
          // pixels parece desleixo mesmo quando o fluxo está certo.
          position: {
            x: Math.round(posicaoNoCanvas.x / PASSO_DA_GRADE) * PASSO_DA_GRADE,
            y: Math.round(posicaoNoCanvas.y / PASSO_DA_GRADE) * PASSO_DA_GRADE,
          },
          data: { chave, config: configPadrao(tipo) } satisfies DadosDoNo,
          selected: true,
        };
        setSelecionado(chave);
        return [...atuais.map((n) => ({ ...n, selected: false })), novo];
      });
    },
    [setNodes],
  );

  const aoSoltar = useCallback(
    (evento: React.DragEvent) => {
      evento.preventDefault();
      const tipo = evento.dataTransfer.getData(TIPO_ARRASTADO) as TipoNo;
      if (!tipo) return;
      acrescentarNo(tipo, screenToFlowPosition({ x: evento.clientX, y: evento.clientY }));
    },
    [acrescentarNo, screenToFlowPosition],
  );

  /**
   * Onde o nó nasce quando veio de um CLIQUE: no centro do que está à vista.
   *
   * Não na origem do canvas — num fluxo já grande, o centro do desenho pode
   * estar longe da tela, e o nó apareceria fora do campo de visão, como se o
   * clique não tivesse funcionado.
   */
  const acrescentarNoCentro = useCallback(
    (tipo: TipoNo) => {
      const area = areaRef.current?.getBoundingClientRect();
      const ponto = area
        ? screenToFlowPosition({ x: area.x + area.width / 2, y: area.y + area.height / 2 })
        : { x: 0, y: 0 };
      acrescentarNo(tipo, ponto);
    },
    [acrescentarNo, screenToFlowPosition],
  );


  const noSelecionado = nodes.find((n) => (n.data as DadosDoNo).chave === selecionado) ?? null;

  const alterarConfig = useCallback(
    (chave: string, config: DadosDoNo["config"]) => {
      setNodes((atuais) =>
        atuais.map((n) =>
          (n.data as DadosDoNo).chave === chave ? { ...n, data: { ...n.data, config } } : n,
        ),
      );
    },
    [setNodes],
  );

  const removerNo = useCallback(
    (chave: string) => {
      setNodes((atuais) => atuais.filter((n) => (n.data as DadosDoNo).chave !== chave));
      setEdges((atuais) => atuais.filter((e) => e.source !== chave && e.target !== chave));
      setSelecionado(null);
    },
    [setNodes, setEdges],
  );

  const focarNo = useCallback(
    (chave: string) => {
      setSelecionado(chave);
      setNodes((atuais) => atuais.map((n) => ({ ...n, selected: n.id === chave })));
      fitView({ nodes: [{ id: chave }], duration: 320, maxZoom: 1.2 });
    },
    [fitView, setNodes],
  );

  return (
    <ContextoDeAnalise.Provider value={{ analise }}>
      <div className="relative flex min-h-0 flex-1">
        {!somenteLeitura ? <PaletaDeNos aoAcrescentar={acrescentarNoCentro} /> : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <div
            ref={areaRef}
            className="relative min-h-0 flex-1 bg-canvas-fundo"
            onDrop={aoSoltar}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
            }}
          >
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={somenteLeitura ? undefined : onNodesChange}
              onEdgesChange={somenteLeitura ? undefined : onEdgesChange}
              onConnect={somenteLeitura ? undefined : aoConectar}
              onNodeClick={(_, n) => setSelecionado((n.data as DadosDoNo).chave)}
              onPaneClick={() => setSelecionado(null)}
              nodeTypes={TIPOS_DE_NO}
              snapToGrid
              snapGrid={[PASSO_DA_GRADE, PASSO_DA_GRADE]}
              fitView
              // A régua ocupa 22px em cima e à esquerda; sem esta margem o
              // `fitView` encaixaria o primeiro nó embaixo dela.
              fitViewOptions={{ padding: 0.24 }}
              minZoom={0.2}
              maxZoom={2}
              proOptions={{ hideAttribution: false }}
              className="mensvra-canvas"
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={PASSO_DA_GRADE * 5}
                size={1}
                color="var(--canvas-grade)"
              />
              <Controls
                showInteractive={false}
                className="!bottom-4 !left-8 !shadow-none"
              />
              <MiniMap
                pannable
                zoomable
                className="!bottom-4 !right-4 !border !border-borda !bg-superficie"
                maskColor="color-mix(in srgb, var(--fundo) 76%, transparent)"
                nodeColor={(n) =>
                  VAR_DA_FAMILIA[FAMILIA_DO_NO[(n.data as DadosDoNo).config.tipo]]
                }
                nodeStrokeWidth={0}
              />
            </ReactFlow>

            {/* Depois do ReactFlow no DOM para ficar por cima; `pointer-events`
                desligado por dentro, então não rouba o arraste do canvas. */}
            <Reguas />

            {!somenteLeitura ? (
              <div className="absolute right-4 top-[calc(var(--alt-regua)+12px)] z-20 flex gap-1">
                <Botao icone="atualizar" onClick={desfazer} title="Desfazer (Ctrl+Z)">
                  Desfazer
                </Botao>
                <Botao onClick={refazer} title="Refazer (Ctrl+Shift+Z)">
                  Refazer
                </Botao>
              </div>
            ) : null}
          </div>

          <ReguaDePassos medida={analise.medida} />
          <FaixaDeValidacao problemas={analise.problemas} aoSelecionarNo={focarNo} />
        </div>

        {!somenteLeitura ? (
          <Inspetor
            no={noSelecionado ? (noSelecionado.data as DadosDoNo) : null}
            grafo={grafo}
            problemas={analise.problemas}
            aoAlterar={alterarConfig}
            aoRemover={removerNo}
          />
        ) : null}
      </div>
    </ContextoDeAnalise.Provider>
  );
}
