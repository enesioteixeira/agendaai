// A RÉGUA DE PASSOS — quantos turnos o cliente atravessa até cada desfecho.
//
// É a medida que dá nome à empresa. O material comercial promete "do primeiro
// 'oi' até o pedido faturado, MEDIDO"; esta função é a promessa virando número
// dentro do editor: enquanto o tenant desenha, ele vê que o caminho até o
// atendente tem 2 passos e o caminho até o pedido tem 7 — e encurta o segundo.
//
// PASSO É TURNO DO CLIENTE, E NÃO SALTO NO GRAFO. Um nó `condicao` decide sem
// mandar nada; um `acao` grava uma etiqueta e segue. O cliente não percebe
// nenhum dos dois. Contá-los infla o número com trabalho interno e faz o
// desenhista "otimizar" removendo condições, que não era o problema. O que ele
// sente é mensagem recebida e pergunta respondida — e é isso que se conta.
//
// Como os pesos são só 0 e 1, a busca certa é BFS de deque (0-1 BFS): peso 0
// entra na frente, peso 1 no fim. Dá o mesmo resultado de Dijkstra em tempo
// linear, e sem heap.

import { type GrafoDeFluxo, type TipoNo } from "./schemas";

/**
 * O CUSTO DE CADA TIPO, em turnos percebidos pelo cliente.
 *
 * `humano` custa 0 porque a transferência em si não é um turno: o próximo turno
 * é do atendente, e o que se está medindo é o quanto o robô fez o cliente andar
 * ANTES de chegar em gente. Cobrar o handoff faria "chamar humano na hora"
 * parecer pior do que é — e chamar humano na hora costuma ser o certo.
 */
export const CUSTO_EM_TURNOS = {
  inicio: 0,
  condicao: 0,
  acao: 0,
  humano: 0,
  mensagem: 1,
  pergunta: 1,
  agente: 1,
  cobrar: 1,
  fim: 1,
} as const satisfies Record<TipoNo, 0 | 1>;

export interface MedidaDePassos {
  /** Turnos mínimos do início até cada nó alcançável. */
  readonly porNo: ReadonlyMap<string, number>;
  /** O nó alcançável mais fundo. Responde "qual o pior caso desta árvore". */
  readonly maisDistante: number;
  /** Até o primeiro nó `humano`. `undefined` = o fluxo nunca chama gente. */
  readonly ateHumano?: number;
  /** Até o primeiro nó `cobrar` — o caminho até o dinheiro. */
  readonly atePedido?: number;
  /** Até o primeiro `fim`. */
  readonly ateFim?: number;
}

export function medirPassos(grafo: GrafoDeFluxo): MedidaDePassos {
  const porChave = new Map(grafo.nos.map((n) => [n.chave, n]));
  const raiz = grafo.nos.find((n) => n.config.tipo === "inicio");
  if (!raiz) return { porNo: new Map(), maisDistante: 0 };

  const saindoDe = new Map<string, string[]>();
  for (const a of grafo.arestas) {
    if (!porChave.has(a.de) || !porChave.has(a.para)) continue;
    (saindoDe.get(a.de) ?? saindoDe.set(a.de, []).get(a.de)!).push(a.para);
  }

  const distancia = new Map<string, number>([[raiz.chave, 0]]);

  // Deque simples sobre array. Os fluxos reais têm dezenas de nós, não milhões:
  // o `shift()` de O(n) aqui é irrelevante e mantém o código legível.
  const fila: string[] = [raiz.chave];

  while (fila.length > 0) {
    const atual = fila.shift()!;
    const dAtual = distancia.get(atual)!;

    for (const vizinho of saindoDe.get(atual) ?? []) {
      // O custo é do nó de DESTINO: entrar numa Pergunta é que gasta o turno.
      const custo = CUSTO_EM_TURNOS[porChave.get(vizinho)!.config.tipo];
      const candidata = dAtual + custo;
      const conhecida = distancia.get(vizinho);
      if (conhecida !== undefined && conhecida <= candidata) continue;

      distancia.set(vizinho, candidata);
      // Aresta de peso zero vai para a FRENTE: é o que preserva a ordem de
      // distância crescente sem heap. Enfileirar no fim quebraria a invariante
      // e a primeira visita deixaria de ser a mais curta.
      if (custo === 0) fila.unshift(vizinho);
      else fila.push(vizinho);
    }
  }

  const primeiroDoTipo = (tipo: TipoNo): number | undefined => {
    let melhor: number | undefined;
    for (const [chave, d] of distancia) {
      if (porChave.get(chave)!.config.tipo !== tipo) continue;
      if (melhor === undefined || d < melhor) melhor = d;
    }
    return melhor;
  };

  return {
    porNo: distancia,
    maisDistante: distancia.size === 0 ? 0 : Math.max(...distancia.values()),
    ateHumano: primeiroDoTipo("humano"),
    atePedido: primeiroDoTipo("cobrar"),
    ateFim: primeiroDoTipo("fim"),
  };
}
