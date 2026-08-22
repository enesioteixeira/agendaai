// O PORTÃO DE PUBLICAÇÃO — o que impede um fluxo quebrado de atender gente.
//
// Publicar é congelar (doc 05 §3.1): a versão publicada passa a atender conversas
// reais e não pode mais ser editada. Então a hora de recusar é ANTES, e o motivo
// precisa vir escrito de um jeito que quem desenhou o fluxo consiga consertar —
// "o nó Pergunta não tem saída padrão" e não "invalid graph".
//
// A diferença entre ERRO e AVISO é uma só: erro bloqueia a publicação, aviso não.
// Erro é o que deixaria uma conversa presa ou um cliente lendo "Olá !". Aviso é o
// que provavelmente é engano, mas pode ser escolha legítima — e o produto não tem
// autoridade para decidir isso pelo tenant.

import {
  FAMILIA_DO_NO,
  type ArestaDeFluxo,
  type GrafoDeFluxo,
  type NoDeFluxo,
  type TipoNo,
} from "./schemas";

export type GravidadeDeProblema = "erro" | "aviso";

export interface ProblemaDeFluxo {
  readonly gravidade: GravidadeDeProblema;
  /** Estável — a interface usa para agrupar e para o texto de ajuda. */
  readonly codigo: string;
  readonly mensagem: string;
  readonly chaveDoNo?: string;
}

/**
 * VARIÁVEIS QUE EXISTEM DESDE O PRIMEIRO NÓ.
 *
 * Não são coletadas por ninguém: vêm da conversa autenticada — do canal por onde
 * a mensagem entrou, do relógio, do cadastro. É por isso que o validador não
 * cobra origem delas. E é por isso que a lista é FECHADA: se qualquer nome
 * pudesse ser "de sistema", o validador pararia de pegar erro de digitação, que
 * é justamente o que ele mais pega.
 */
export const VARIAVEIS_DE_SISTEMA = [
  "canal",
  "horario_comercial",
  "cliente_identificado",
  "cliente_telefone",
  "data_hoje",
  "protocolo",
] as const;

/** `{{nome_da_variavel}}` — o mesmo padrão que o motor vai interpolar. */
const INTERPOLACAO = /\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g;

/** Tipos que podem terminar a conversa sem aresta de saída. */
const TERMINAIS: readonly TipoNo[] = ["fim", "humano"];

function variaveisNoTexto(texto: string | undefined): string[] {
  if (!texto) return [];
  return [...texto.matchAll(INTERPOLACAO)].map((m) => m[1]!);
}

/** O que este nó ACRESCENTA ao conjunto de variáveis disponíveis depois dele. */
function variaveisProduzidas(no: NoDeFluxo): string[] {
  const c = no.config;
  if (c.tipo === "pergunta") return [c.variavel];
  if (c.tipo === "acao" && c.acao === "salvar_variavel") {
    const nome = c.parametros["variavel"];
    return nome ? [nome] : [];
  }
  return [];
}

/** O que este nó CONSOME — do texto, do valor da cobrança. */
function variaveisConsumidas(no: NoDeFluxo): string[] {
  const c = no.config;
  switch (c.tipo) {
    case "mensagem":
      return variaveisNoTexto(c.texto);
    case "pergunta":
      return variaveisNoTexto(c.texto);
    case "fim":
      return variaveisNoTexto(c.mensagemDespedida);
    case "cobrar":
      return [...variaveisNoTexto(c.descricao), ...(c.valorDe ? [c.valorDe] : [])];
    case "acao":
      return Object.values(c.parametros).flatMap(variaveisNoTexto);
    case "agente":
      return c.origem === "inline" ? variaveisNoTexto(c.persona) : [];
    default:
      return [];
  }
}

export function validarGrafo(grafo: GrafoDeFluxo): readonly ProblemaDeFluxo[] {
  const problemas: ProblemaDeFluxo[] = [];
  const erro = (codigo: string, mensagem: string, chaveDoNo?: string) =>
    problemas.push({ gravidade: "erro", codigo, mensagem, chaveDoNo });
  const aviso = (codigo: string, mensagem: string, chaveDoNo?: string) =>
    problemas.push({ gravidade: "aviso", codigo, mensagem, chaveDoNo });

  const porChave = new Map(grafo.nos.map((n) => [n.chave, n]));

  // Chave repetida quebraria o índice em silêncio — a segunda sobrescreve a
  // primeira e as arestas passam a apontar para o nó errado.
  if (porChave.size !== grafo.nos.length) {
    erro("chave_duplicada", "Há mais de um nó com a mesma chave interna.");
  }

  // ─────────────────────────────────────────────────────────── início
  const inicios = grafo.nos.filter((n) => n.config.tipo === "inicio");
  if (inicios.length === 0) {
    erro("sem_inicio", "O fluxo não tem nó de início — não há por onde a conversa entrar.");
  }
  if (inicios.length > 1) {
    erro(
      "inicio_duplicado",
      `O fluxo tem ${inicios.length} nós de início. A conversa só pode começar em um lugar.`,
    );
  }

  // ────────────────────────────────────────────── arestas que não existem
  const arestasValidas: ArestaDeFluxo[] = [];
  for (const a of grafo.arestas) {
    if (!porChave.has(a.de)) {
      erro("origem_inexistente", "Uma conexão sai de um nó que não existe mais.", a.de);
      continue;
    }
    if (!porChave.has(a.para)) {
      erro(
        "destino_inexistente",
        `A conexão que sai de "${rotuloDoNo(porChave.get(a.de)!)}" aponta para um nó que não existe.`,
        a.de,
      );
      continue;
    }
    arestasValidas.push(a);
  }

  const saindoDe = new Map<string, ArestaDeFluxo[]>();
  const chegandoEm = new Map<string, ArestaDeFluxo[]>();
  for (const a of arestasValidas) {
    (saindoDe.get(a.de) ?? saindoDe.set(a.de, []).get(a.de)!).push(a);
    (chegandoEm.get(a.para) ?? chegandoEm.set(a.para, []).get(a.para)!).push(a);
  }

  // ──────────────────────────────────────────────────────── alcançabilidade
  const raiz = inicios[0];
  const alcancaveis = new Set<string>();
  if (raiz) {
    const fila = [raiz.chave];
    alcancaveis.add(raiz.chave);
    while (fila.length > 0) {
      const atual = fila.shift()!;
      for (const a of saindoDe.get(atual) ?? []) {
        if (!alcancaveis.has(a.para)) {
          alcancaveis.add(a.para);
          fila.push(a.para);
        }
      }
    }

    for (const n of grafo.nos) {
      if (!alcancaveis.has(n.chave)) {
        erro(
          "no_inalcancavel",
          `"${rotuloDoNo(n)}" não é alcançável a partir do início: nenhuma conversa passa por ele.`,
          n.chave,
        );
      }
    }
  }

  // ───────────────────────────────────────────── saídas de cada nó alcançável
  for (const n of grafo.nos) {
    if (raiz && !alcancaveis.has(n.chave)) continue; // já reportado acima
    const saidas = saindoDe.get(n.chave) ?? [];

    if (saidas.length === 0 && !TERMINAIS.includes(n.config.tipo)) {
      erro(
        "beco_sem_saida",
        `"${rotuloDoNo(n)}" não leva a lugar nenhum. Ligue-o a outro nó, ou troque por Fim.`,
        n.chave,
      );
      continue;
    }

    const padroes = saidas.filter((a) => a.ehPadrao);
    const condicionais = saidas.filter((a) => !a.ehPadrao);

    if (padroes.length > 1) {
      erro(
        "padrao_duplicado",
        `"${rotuloDoNo(n)}" tem ${padroes.length} saídas padrão. Só pode haver uma — as outras nunca seriam usadas.`,
        n.chave,
      );
    }

    // A REGRA QUE MAIS IMPORTA (doc 05 §3.3): existindo saída condicional, tem
    // de existir o "senão". Sem ele, o cliente que não casa com nenhuma condição
    // fica parado esperando uma resposta que não vem.
    if (condicionais.length > 0 && padroes.length === 0) {
      erro(
        "sem_saida_padrao",
        `"${rotuloDoNo(n)}" só tem saídas com condição. Acrescente uma saída padrão para quem não casar com nenhuma.`,
        n.chave,
      );
    }

    if (condicionais.some((a) => a.condicoes.length === 0)) {
      erro(
        "condicional_sem_condicao",
        `Uma saída de "${rotuloDoNo(n)}" está marcada como condicional mas não tem condição nenhuma.`,
        n.chave,
      );
    }
  }

  // ────────────────────────────────────────────────── configuração dos nós
  for (const n of grafo.nos) {
    if (raiz && !alcancaveis.has(n.chave)) continue;
    const c = n.config;

    if (c.tipo === "cobrar" && c.valorCentavos === undefined && !c.valorDe) {
      erro(
        "cobranca_sem_valor",
        `"${rotuloDoNo(n)}" não diz de onde vem o valor: informe um valor fixo ou a variável que o carrega.`,
        n.chave,
      );
    }

    if (c.tipo === "agente" && c.origem === "inline" && c.toolsHabilitadas.length === 0) {
      aviso(
        "agente_sem_ferramenta",
        `"${rotuloDoNo(n)}" não tem nenhuma ferramenta habilitada: ele vai conversar, mas não consultar preço, estoque nem pedido.`,
        n.chave,
      );
    }

    if (c.tipo === "pergunta" && c.opcoes.length > 0) {
      const saidas = saindoDe.get(n.chave) ?? [];
      if (saidas.filter((a) => !a.ehPadrao).length === 0) {
        aviso(
          "opcoes_sem_roteamento",
          `"${rotuloDoNo(n)}" oferece opções mas todas levam ao mesmo lugar. As opções não estão decidindo nada.`,
          n.chave,
        );
      }
    }
  }

  // ──────────────────────────────────────────────────────────── variáveis
  problemas.push(...problemasDeVariavel(grafo, raiz, alcancaveis, saindoDe, chegandoEm, porChave));

  // Erro antes de aviso: quem abre a faixa de validação precisa ver primeiro o
  // que bloqueia. Dentro da mesma gravidade, a ordem dos nós é preservada.
  return problemas.sort((a, b) =>
    a.gravidade === b.gravidade ? 0 : a.gravidade === "erro" ? -1 : 1,
  );
}

/**
 * VARIÁVEL USADA ANTES DE COLETADA — e "antes" quer dizer em TODOS os caminhos.
 *
 * O erro clássico de builder de fluxo é o ramo esquecido: o desenhista testa o
 * caminho em que perguntou o nome, vê "Olá Maria!" e publica; o cliente que cai
 * no outro ramo lê "Olá !". Por isso a conta é INTERSEÇÃO entre os caminhos que
 * chegam ao nó, e não união — uma variável só está disponível se chega por todos.
 *
 * Com ciclo no grafo a conta não fecha numa passada, então itera até estabilizar,
 * começando otimista (todo mundo tem tudo) e removendo a cada rodada o que não se
 * confirma. É análise de fluxo de dados clássica, e converge porque os conjuntos
 * só encolhem.
 */
function problemasDeVariavel(
  grafo: GrafoDeFluxo,
  raiz: NoDeFluxo | undefined,
  alcancaveis: Set<string>,
  saindoDe: Map<string, ArestaDeFluxo[]>,
  chegandoEm: Map<string, ArestaDeFluxo[]>,
  porChave: Map<string, NoDeFluxo>,
): ProblemaDeFluxo[] {
  if (!raiz) return [];

  const nosAlcancaveis = grafo.nos.filter((n) => alcancaveis.has(n.chave));
  const universo = new Set<string>(VARIAVEIS_DE_SISTEMA);
  for (const n of nosAlcancaveis) for (const v of variaveisProduzidas(n)) universo.add(v);

  const disponivel = new Map<string, Set<string>>();
  for (const n of nosAlcancaveis) {
    disponivel.set(n.chave, n.chave === raiz.chave ? new Set(VARIAVEIS_DE_SISTEMA) : new Set(universo));
  }

  let mudou = true;
  let voltas = 0;
  // O teto é a garantia de terminação mesmo diante de um grafo patológico; em
  // fluxo real ele estabiliza em duas ou três voltas.
  while (mudou && voltas < grafo.nos.length + 2) {
    mudou = false;
    voltas += 1;
    for (const n of nosAlcancaveis) {
      if (n.chave === raiz.chave) continue;
      const entradas = (chegandoEm.get(n.chave) ?? []).filter((a) => alcancaveis.has(a.de));
      if (entradas.length === 0) continue;

      // Monta a lista e interseca DEPOIS, em vez de ir intersecando numa
      // variável acumuladora. Além de mais claro, evita o acumulador que se
      // referencia na própria atribuição — o TypeScript não consegue inferir
      // esse tipo e cai em `any` implícito.
      const conjuntosQueChegam = entradas.map((a) => {
        const doPredecessor = new Set(disponivel.get(a.de) ?? []);
        for (const v of variaveisProduzidas(porChave.get(a.de)!)) doPredecessor.add(v);
        return doPredecessor;
      });
      const novo = interseccao(conjuntosQueChegam);

      const atual = disponivel.get(n.chave)!;
      if (novo && (novo.size !== atual.size || [...atual].some((v) => !novo.has(v)))) {
        disponivel.set(n.chave, novo);
        mudou = true;
      }
    }
  }

  const problemas: ProblemaDeFluxo[] = [];
  const jaVisto = new Set<string>();

  for (const n of nosAlcancaveis) {
    const noNo = disponivel.get(n.chave)!;
    // As condições das arestas são avaliadas DEPOIS do nó rodar, então elas
    // enxergam também o que o próprio nó acabou de coletar — é assim que a
    // saída de uma Pergunta consegue testar a resposta que ela mesma pediu.
    const depoisDoNo = new Set([...noNo, ...variaveisProduzidas(n)]);

    const usos: Array<{ readonly nome: string; readonly onde: Set<string> }> = [
      ...variaveisConsumidas(n).map((nome) => ({ nome, onde: noNo })),
      ...(saindoDe.get(n.chave) ?? []).flatMap((a) =>
        a.condicoes.map((c) => ({ nome: c.campo, onde: depoisDoNo })),
      ),
    ];

    for (const { nome, onde } of usos) {
      if (onde.has(nome)) continue;
      const marca = `${n.chave}:${nome}`;
      if (jaVisto.has(marca)) continue;
      jaVisto.add(marca);
      problemas.push({
        gravidade: "erro",
        codigo: "variavel_nao_coletada",
        mensagem: `"${rotuloDoNo(n)}" usa {{${nome}}}, mas nem todo caminho até aqui coletou essa variável.`,
        chaveDoNo: n.chave,
      });
    }
  }

  return problemas;
}

/**
 * O que existe em TODOS os conjuntos. Lista vazia devolve `null`, e não conjunto
 * vazio: são coisas diferentes — "nenhum caminho chega aqui" não é "chega por
 * caminhos que não trazem nada".
 */
function interseccao(conjuntos: readonly Set<string>[]): Set<string> | null {
  const [primeiro, ...resto] = conjuntos;
  if (!primeiro) return null;
  let acumulado = new Set(primeiro);
  for (const c of resto) {
    acumulado = new Set([...acumulado].filter((v) => c.has(v)));
  }
  return acumulado;
}

/** Nada de erro publica. Aviso, sim — o tenant é quem decide se é engano. */
export function podePublicar(grafo: GrafoDeFluxo): boolean {
  return !validarGrafo(grafo).some((p) => p.gravidade === "erro");
}

/**
 * O nome que o usuário vê no problema.
 *
 * Prefere o conteúdo do nó ao tipo dele: "Qual opção?" localiza o nó no canvas
 * de imediato, e "Pergunta" obrigaria a caçar qual das seis perguntas é.
 */
export function rotuloDoNo(no: NoDeFluxo): string {
  const c = no.config;
  const corte = (t: string) => (t.length > 40 ? `${t.slice(0, 39)}…` : t);
  switch (c.tipo) {
    case "mensagem":
    case "pergunta":
      return corte(c.texto);
    case "agente":
      return c.origem === "inline" ? c.rotulo : "Agente";
    case "cobrar":
      return corte(c.descricao);
    case "acao":
      return ROTULO_DE_TIPO.acao;
    default:
      return ROTULO_DE_TIPO[c.tipo];
  }
}

export const ROTULO_DE_TIPO = {
  inicio: "Início",
  mensagem: "Mensagem",
  pergunta: "Pergunta",
  condicao: "Condição",
  acao: "Ação",
  agente: "Agente",
  humano: "Atendente",
  cobrar: "Cobrança",
  fim: "Fim",
} as const satisfies Record<TipoNo, string>;

export { FAMILIA_DO_NO };
