import type { ConfigDoNo, FamiliaDeNo, ProblemaDeFluxo, TipoNo } from "@mensvra/core/fluxo";
import type { NomeDeIcone } from "@mensvra/ui";

/**
 * A PONTE ENTRE O DOMÍNIO E O CANVAS.
 *
 * O React Flow é motor de interação — arraste, zoom, conexão, seleção. Ele não
 * sabe o que é um nó `pergunta`, e não deve saber. Este arquivo é onde o
 * vocabulário do produto (tipo, família, ícone, o que o nó coleta) encontra o
 * formato que a biblioteca espera, num lugar só.
 *
 * Por que importa manter a fronteira: o dia em que o motor for trocado — e
 * bibliotecas de canvas envelhecem rápido — o que precisa mudar é este arquivo
 * e o `EditorDeFluxo`. Os nós, a régua, o inspetor e a validação não sabem que
 * o React Flow existe.
 */

/** O que cada nó carrega no canvas, além da posição que o motor administra. */
export interface DadosDoNo extends Record<string, unknown> {
  readonly chave: string;
  readonly config: ConfigDoNo;
  /** Turnos do cliente desde o início. `undefined` = inalcançável. */
  readonly passo?: number;
  /** Problemas de validação deste nó — desenham o anel de alerta. */
  readonly problemas?: readonly ProblemaDeFluxo[];
  /** Aceso pelo simulador: o nó por onde a conversa de teste está passando. */
  readonly estadoDeSimulacao?: "pendente" | "aceso" | "percorrido";
}

export const ICONE_DO_TIPO = {
  inicio: "partida",
  mensagem: "conversa",
  pergunta: "pergunta",
  condicao: "filtro",
  acao: "engrenagem",
  agente: "agente",
  humano: "pessoas",
  cobrar: "dinheiro",
  fim: "check",
} as const satisfies Record<TipoNo, NomeDeIcone>;

/**
 * A COR DE CADA FAMÍLIA, como variável CSS.
 *
 * Devolve o nome do token, e não o valor: `var(--no-ia)` acompanha o tema claro
 * e o escuro sozinho. Um hex resolvido aqui congelaria a cor do tema em que a
 * página foi montada, e o canvas ficaria com o roxo do escuro sobre fundo claro.
 */
export const VAR_DA_FAMILIA = {
  deterministico: "var(--no-deterministico)",
  ia: "var(--no-ia)",
  humano: "var(--no-humano)",
  dinheiro: "var(--no-dinheiro)",
  externo: "var(--no-externo)",
} as const satisfies Record<FamiliaDeNo, string>;

/** O nome da família em português, para a paleta e para o leitor de tela. */
export const NOME_DA_FAMILIA = {
  deterministico: "Determinístico",
  ia: "Inteligência",
  humano: "Humano",
  dinheiro: "Dinheiro",
  externo: "Externo",
} as const satisfies Record<FamiliaDeNo, string>;

/**
 * UMA LINHA EXPLICANDO O QUE O NÓ FAZ, na paleta e no inspetor.
 *
 * Escrita do lado de quem desenha o fluxo, não do lado do motor: "espera a
 * resposta e guarda numa variável" e não "nó de captura com persistência de
 * contexto". Quem usa isto é o dono de uma distribuidora, não um engenheiro.
 */
export const EXPLICACAO_DO_TIPO = {
  inicio: "Por onde a conversa entra. Escolha os canais e as palavras que disparam este fluxo.",
  mensagem: "Manda um texto e segue em frente, sem esperar resposta.",
  pergunta: "Pergunta, espera a resposta e guarda numa variável para usar depois.",
  condicao: "Decide o caminho. As condições ficam nas setas que saem daqui.",
  acao: "Faz algo nos bastidores: grava uma variável, marca etiqueta, chama um webhook.",
  agente: "Entrega a conversa a um agente de IA, com persona e ferramentas próprias.",
  humano: "Passa para a fila de atendimento. A partir daqui quem responde é gente.",
  cobrar: "Gera a cobrança — Pix ou link — dentro da própria conversa.",
  fim: "Encerra a conversa, com uma despedida opcional.",
} as const satisfies Record<TipoNo, string>;
