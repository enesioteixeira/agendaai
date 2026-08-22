// O CATÁLOGO DE FERRAMENTAS que um agente pode receber (doc 12 §5.5).
//
// POR QUE ISTO É UMA TABELA DECLARADA, e não uma lista de strings espalhada:
// `VersaoAgente.toolsHabilitadas` é `Json` e chega do painel. A regra 11 diz que
// contexto de tool vem da conversa autenticada e nunca do texto do modelo; o
// complemento disso é que a LISTA de tools também nunca é aceita cega. Publicar
// valida contra este registry, e o que não está aqui não existe.
//
// A SEGUNDA RAZÃO É A TELA. O estúdio precisa dizer, para cada ferramenta, o que
// ela LÊ e o que ela ESCREVE — em português, para o dono de uma distribuidora
// decidir se quer ligá-la. Essa frase é parte do contrato da ferramenta, não
// texto de interface: quem acrescenta uma tool tem de escrever o que ela faz com
// os dados do cliente, e é aqui que fica.

export type DominioDeTool = "conversa" | "catalogo" | "erp";

/**
 * LEITURA ou ESCRITA — e a distinção é de segurança, não de organização.
 *
 * Toda ferramenta de escrita passa por `PropostaAcao` (regra 10): a tool cria
 * uma proposta PENDENTE e a execução é determinística, sem LLM, confirmada pela
 * mesma conversa que a originou. O agente nunca escreve direto.
 *
 * A tela agrupa por isso e diz em voz alta quais ligam escrita — é a decisão que
 * o tenant precisa tomar com atenção, e misturá-la com as de leitura numa lista
 * só faria as duas parecerem do mesmo peso.
 */
export type NaturezaDeTool = "leitura" | "escrita";

export interface DefinicaoDeTool {
  readonly nome: string;
  readonly dominio: DominioDeTool;
  readonly natureza: NaturezaDeTool;
  readonly rotulo: string;
  /** O que ela faz, do lado de quem decide ligá-la. Uma frase. */
  readonly descricao: string;
  /**
   * O que precisa existir para ela funcionar. A tela desliga e explica quando
   * não existe — melhor que deixar ligar uma ferramenta que vai falhar calada
   * na primeira conversa.
   */
  readonly exige?: "catalogo" | "erp_conectado";
}

export const REGISTRY_DE_TOOLS = [
  // ─────────────────────────────────────────────────────────────── conversa
  {
    nome: "buscarConhecimento",
    dominio: "conversa",
    natureza: "leitura",
    rotulo: "Buscar na base de conhecimento",
    descricao:
      "Procura nos documentos e FAQs que você subiu e responde citando a fonte. Nunca responde preço nem estoque — esses vêm do catálogo.",
  },
  {
    nome: "iniciarFluxo",
    dominio: "conversa",
    natureza: "leitura",
    rotulo: "Iniciar um fluxo",
    descricao: "Entrega a conversa a um fluxo desenhado por você, quando o assunto tem roteiro.",
  },
  {
    nome: "chamarHumano",
    dominio: "conversa",
    natureza: "leitura",
    rotulo: "Chamar um atendente",
    descricao: "Transfere para a fila humana quando o agente não deve decidir sozinho.",
  },

  // ─────────────────────────────────────────────────────────────── catálogo
  {
    nome: "buscarCatalogo",
    dominio: "catalogo",
    natureza: "leitura",
    rotulo: "Consultar o catálogo",
    descricao: "Procura itens por nome ou categoria e lê preço e disponibilidade de verdade.",
    exige: "catalogo",
  },
  {
    nome: "detalheItem",
    dominio: "catalogo",
    natureza: "leitura",
    rotulo: "Detalhar um item",
    descricao: "Lê a ficha completa de um item: descrição, imagem, embalagem, preço por faixa.",
    exige: "catalogo",
  },
  {
    nome: "montarPedido",
    dominio: "catalogo",
    natureza: "escrita",
    rotulo: "Montar um pedido",
    descricao:
      "Monta o pedido com os itens combinados. Cria uma proposta que o cliente confirma antes de valer.",
    exige: "catalogo",
  },
  {
    nome: "gerarCobranca",
    dominio: "catalogo",
    natureza: "escrita",
    rotulo: "Gerar cobrança",
    descricao: "Emite o Pix ou o link de pagamento do pedido, também por confirmação.",
    exige: "catalogo",
  },

  // ──────────────────────────────────────────────────────────────────── ERP
  {
    nome: "erpBuscarProdutos",
    dominio: "erp",
    natureza: "leitura",
    rotulo: "Buscar produtos no ERP",
    descricao: "Lê o produto direto do seu ERP, com o estoque e o preço que estão lá agora.",
    exige: "erp_conectado",
  },
  {
    nome: "erpStatusPedido",
    dominio: "erp",
    natureza: "leitura",
    rotulo: "Status do pedido no ERP",
    descricao: "Responde em que pé está um pedido que já existe no seu sistema.",
    exige: "erp_conectado",
  },
  {
    nome: "erpStatusCobranca",
    dominio: "erp",
    natureza: "leitura",
    rotulo: "Status da cobrança no ERP",
    descricao: "Diz se um título foi pago, está em aberto ou venceu.",
    exige: "erp_conectado",
  },
  {
    nome: "erpCriarPedido",
    dominio: "erp",
    natureza: "escrita",
    rotulo: "Criar pedido no ERP",
    descricao:
      "Cria o pedido dentro do seu ERP, sem ninguém digitar de novo. Sempre por confirmação do cliente.",
    exige: "erp_conectado",
  },
  {
    nome: "erpGerarPix",
    dominio: "erp",
    natureza: "escrita",
    rotulo: "Gerar Pix pelo ERP",
    descricao: "Emite a cobrança pelo seu ERP, para a baixa cair no seu financeiro.",
    exige: "erp_conectado",
  },
] as const satisfies readonly DefinicaoDeTool[];

export type NomeDeTool = (typeof REGISTRY_DE_TOOLS)[number]["nome"];

export const NOME_DO_DOMINIO = {
  conversa: "Conversa",
  catalogo: "Catálogo e venda",
  erp: "Seu ERP",
} as const satisfies Record<DominioDeTool, string>;

/** A tool existe? É o que impede `toolsHabilitadas` de aceitar qualquer string. */
export function ehToolConhecida(nome: string): nome is NomeDeTool {
  return REGISTRY_DE_TOOLS.some((t) => t.nome === nome);
}

export function definicaoDaTool(nome: string): DefinicaoDeTool | undefined {
  return REGISTRY_DE_TOOLS.find((t) => t.nome === nome);
}

/**
 * Filtra a lista que veio do painel, DESCARTANDO o que não existe.
 *
 * Descarta em vez de estourar de propósito: uma tool removida do produto numa
 * versão nova deixaria toda versão de agente que a citava impossível de abrir —
 * e o tenant não tem como consertar o que não consegue nem ver. O que some, some
 * em silêncio; o que o agente pode fazer continua sendo só o que existe.
 */
export function filtrarToolsConhecidas(nomes: readonly unknown[]): NomeDeTool[] {
  return nomes.filter((n): n is NomeDeTool => typeof n === "string" && ehToolConhecida(n));
}

/**
 * OS MODELOS HOMOLOGADOS, por provedor.
 *
 * O CUSTO É FAIXA, E NÃO NÚMERO. Preço de token muda sem aviso e por região; um
 * "R$ 0,018 / 1k" impresso na tela envelhece calado e vira desinformação com
 * aparência de precisão. A faixa — econômico, equilibrado, máximo — responde a
 * pergunta que o tenant realmente faz ("qual escolher?") e não expira.
 *
 * O número real, quando existir, vem medido de `UsoIA` (doc 12 §5.6): custo por
 * conversa POR TENANT é mais útil que tabela de fornecedor, porque já embute o
 * tamanho médio do prompt daquele agente.
 */
export type FaixaDeCusto = "economico" | "equilibrado" | "maximo";

export interface ModeloHomologado {
  readonly id: string;
  readonly rotulo: string;
  readonly provedor: "anthropic" | "gemini" | "openai" | "grok";
  readonly faixa: FaixaDeCusto;
  /** Quando escolher este e não o vizinho. */
  readonly indicacao: string;
}

export const MODELOS_HOMOLOGADOS: readonly ModeloHomologado[] = [
  {
    id: "claude-haiku-4-5",
    rotulo: "Claude Haiku 4.5",
    provedor: "anthropic",
    faixa: "economico",
    indicacao: "Volume alto de perguntas repetidas. Rápido e barato.",
  },
  {
    id: "claude-sonnet-5",
    rotulo: "Claude Sonnet 5",
    provedor: "anthropic",
    faixa: "equilibrado",
    indicacao: "O padrão. Aguenta catálogo grande e conversa que muda de assunto.",
  },
  {
    id: "claude-opus-5",
    rotulo: "Claude Opus 5",
    provedor: "anthropic",
    faixa: "maximo",
    indicacao: "Negociação complexa e ticket alto, onde errar custa mais que o token.",
  },
  {
    id: "gemini-2.5-flash",
    rotulo: "Gemini 2.5 Flash",
    provedor: "gemini",
    faixa: "economico",
    indicacao: "Alternativa econômica com boa leitura de imagem.",
  },
  {
    id: "gemini-2.5-pro",
    rotulo: "Gemini 2.5 Pro",
    provedor: "gemini",
    faixa: "equilibrado",
    indicacao: "Bom com documento longo na base de conhecimento.",
  },
  {
    id: "gpt-4.1-mini",
    rotulo: "GPT-4.1 mini",
    provedor: "openai",
    faixa: "economico",
    indicacao: "Entrada da OpenAI, para quem já tem chave lá.",
  },
  {
    id: "gpt-4.1",
    rotulo: "GPT-4.1",
    provedor: "openai",
    faixa: "equilibrado",
    indicacao: "Equilíbrio da OpenAI.",
  },
  {
    id: "grok-4",
    rotulo: "Grok 4",
    provedor: "grok",
    faixa: "equilibrado",
    indicacao: "Alternativa da xAI.",
  },
];

export const ROTULO_DA_FAIXA = {
  economico: "econômico",
  equilibrado: "equilibrado",
  maximo: "máximo",
} as const satisfies Record<FaixaDeCusto, string>;

export function modelosDoProvedor(provedor: ModeloHomologado["provedor"]): ModeloHomologado[] {
  return MODELOS_HOMOLOGADOS.filter((m) => m.provedor === provedor);
}
