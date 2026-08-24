import type { GrafoDeFluxo } from "@mensvra/core/fluxo";

/**
 * O FLUXO QUE APARECE NUM EDITOR VAZIO.
 *
 * Não é "exemplo de demonstração": é o menor fluxo que um distribuidor usaria de
 * verdade — entra pelo WhatsApp, pergunta o que a pessoa quer, quem quer comprar
 * fala com o agente de vendas, o resto vai para a fila humana. Quem abre o editor
 * pela primeira vez já vê a forma de uma árvore boa, em vez de um canvas em
 * branco com um nó de início solitário.
 *
 * Ele passa no validador de propósito: a saída condicional tem o "senão", a
 * variável `intencao` é coletada antes de ser testada, e nenhum caminho morre
 * sem chegar a `fim` ou a `humano`. Um exemplo que nasce com erro ensinaria a
 * ignorar a faixa vermelha no primeiro minuto de uso.
 *
 * O NÓ `acao_1` EXISTE POR UMA LIMITAÇÃO REAL DO MODELO, e não por capricho do
 * exemplo. Quem calcula o total do pedido é o agente, pela ferramenta
 * `montarPedido` — mas o schema não permite que um nó `agente` DECLARE as
 * variáveis que produz, então o validador (corretamente) acusa `{{total_do_pedido}}`
 * como não coletada na cobrança. A ação torna a gravação explícita.
 *
 * A correção de fundo é dar ao nó de agente um campo de variáveis de saída; até
 * lá, esta é a forma honesta de escrever o fluxo — e o validador continua
 * fazendo o trabalho dele em vez de ser silenciado.
 */
export const FLUXO_DE_EXEMPLO: GrafoDeFluxo = {
  nos: [
    {
      chave: "inicio_1",
      x: 320,
      y: 40,
      config: { tipo: "inicio", canais: [], palavrasChave: [], soForaDoHorario: false },
    },
    {
      chave: "mensagem_1",
      x: 320,
      y: 160,
      config: {
        tipo: "mensagem",
        texto: "Oi! Aqui é o atendimento da distribuidora. Em que posso ajudar?",
      },
    },
    {
      chave: "pergunta_1",
      x: 320,
      y: 296,
      config: {
        tipo: "pergunta",
        texto: "Você quer fazer um pedido, consultar uma entrega, ou falar com alguém do time?",
        variavel: "intencao",
        opcoes: [
          { valor: "pedido", rotulo: "Fazer um pedido" },
          { valor: "entrega", rotulo: "Consultar entrega" },
          { valor: "humano", rotulo: "Falar com alguém" },
        ],
        validacao: "texto_livre",
        maxTentativas: 2,
      },
    },
    {
      chave: "agente_1",
      x: 96,
      y: 464,
      config: {
        tipo: "agente",
        origem: "inline",
        rotulo: "Vendas",
        persona:
          "Você é do time de vendas de uma distribuidora de alimentos. Atenda comerciantes que compram para revender. Consulte o catálogo antes de falar preço — nunca invente valor. Monte o pedido e peça confirmação antes de gerar a cobrança.",
        provedor: "anthropic",
        toolsHabilitadas: ["buscarCatalogo", "detalheItem", "montarPedido"],
        basesVinculadas: [],
        maxFalhas: 2,
      },
    },
    {
      chave: "acao_1",
      x: 96,
      y: 556,
      config: {
        tipo: "acao",
        acao: "salvar_variavel",
        parametros: { variavel: "total_do_pedido" },
      },
    },
    {
      chave: "cobrar_1",
      x: 96,
      y: 672,
      config: { tipo: "cobrar", descricao: "Pedido pelo WhatsApp", valorDe: "total_do_pedido" },
    },
    {
      chave: "fim_1",
      x: 96,
      y: 800,
      config: {
        tipo: "fim",
        mensagemDespedida: "Pedido registrado! Assim que o pagamento cair, a gente separa e avisa.",
      },
    },
    {
      chave: "humano_1",
      x: 560,
      y: 464,
      config: { tipo: "humano", motivo: "Cliente pediu atendimento humano" },
    },
  ],
  arestas: [
    { de: "inicio_1", para: "mensagem_1", ordem: 0, ehPadrao: true, logica: "e", condicoes: [] },
    { de: "mensagem_1", para: "pergunta_1", ordem: 0, ehPadrao: true, logica: "e", condicoes: [] },
    {
      de: "pergunta_1",
      para: "agente_1",
      ordem: 0,
      ehPadrao: false,
      logica: "e",
      rotulo: "quer comprar",
      condicoes: [{ campo: "intencao", operador: "em", valor: ["pedido", "entrega"] }],
    },
    {
      de: "pergunta_1",
      para: "humano_1",
      ordem: 1,
      ehPadrao: true,
      logica: "e",
      condicoes: [],
    },
    {
      de: "agente_1",
      para: "acao_1",
      ordem: 0,
      ehPadrao: true,
      logica: "e",
      saida: "proposta",
      condicoes: [],
    },
    {
      de: "agente_1",
      para: "humano_1",
      ordem: 1,
      ehPadrao: false,
      logica: "e",
      saida: "falhou",
      rotulo: "não deu conta",
      condicoes: [{ campo: "intencao", operador: "existe" }],
    },
    { de: "acao_1", para: "cobrar_1", ordem: 0, ehPadrao: true, logica: "e", condicoes: [] },
    { de: "cobrar_1", para: "fim_1", ordem: 0, ehPadrao: true, logica: "e", condicoes: [] },
  ],
};
