// ⚠️ Zod v4 pelo subpath (doc 11): código novo importa de "zod/v4".
//
// CONTRATO DO CONSTRUTOR DE FLUXO — o formato de um nó, de uma aresta e de um
// grafo inteiro. É o que a migration guarda em `Json`, o que o editor visual
// monta e o que o motor de execução vai ler. Um contrato só, nos três lugares.
//
// A VALIDAÇÃO ACONTECE NA ESCRITA, NÃO NA EXECUÇÃO (doc 05 §3.2). Config
// inválida não publica. A alternativa — descobrir na hora do atendimento que um
// nó `pergunta` está sem variável — transforma erro de configuração em conversa
// travada com um cliente real do outro lado.
//
// A DSL DE CONDIÇÃO NUNCA PASSA POR `eval` NEM POR `new Function`. Config de nó
// é input de usuário; interpretá-la como código seria execução remota servida de
// bandeja. Por isso os operadores são um enum FECHADO e a avaliação é um `switch`
// em TypeScript puro — ver `avaliacao.ts`.

import { z } from "zod/v4";

// ────────────────────────────────────────────────────────── operadores e condições

/**
 * OS OITO OPERADORES, e não um a mais (doc 05 §3.3).
 *
 * A lista é fechada de propósito. Toda vez que alguém quis "só mais um" —
 * regex, intervalo de data, expressão aritmética — o que estava pedindo era um
 * interpretador, e interpretador caseiro em config de usuário é a porta pela
 * qual entra RCE. Quando a lógica não cabe aqui, o lugar certo é um nó `agente`,
 * que já é feito para ambiguidade.
 */
export const operadorSchema = z.enum([
  "igual",
  "diferente",
  "contem",
  "em",
  "maiorQue",
  "menorQue",
  "existe",
  "naoExiste",
]);
export type Operador = z.infer<typeof operadorSchema>;

/** Operadores que dispensam `valor`: perguntam sobre a presença, não o conteúdo. */
export const OPERADORES_SEM_VALOR = ["existe", "naoExiste"] as const satisfies readonly Operador[];

export const valorDeCondicaoSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string()),
]);

export const condicaoSchema = z
  .object({
    /**
     * Variável da conversa (coletada por `pergunta`/`acao`) ou de sistema
     * (`horario_comercial`, `cliente_identificado`, `canal`).
     */
    campo: z.string().min(1).max(80),
    operador: operadorSchema,
    valor: valorDeCondicaoSchema.optional(),
  })
  .refine(
    (c) =>
      (OPERADORES_SEM_VALOR as readonly string[]).includes(c.operador) || c.valor !== undefined,
    { message: "Este operador precisa de um valor de comparação.", path: ["valor"] },
  );
export type Condicao = z.infer<typeof condicaoSchema>;

// ────────────────────────────────────────────────────────────────────── nós

export const tipoNoSchema = z.enum([
  "inicio",
  "mensagem",
  "pergunta",
  "condicao",
  "acao",
  "agente",
  "humano",
  "cobrar",
  "fim",
]);
export type TipoNo = z.infer<typeof tipoNoSchema>;

/**
 * A FAMÍLIA VISUAL DE CADA TIPO — cor por substância (ver `globals.css`).
 *
 * Mora aqui, e não no componente do canvas, porque o mesmo mapeamento serve a
 * três telas: o editor, a trilha da conversa na inbox e o diff entre versões.
 * Se cada uma decidisse a própria cor, as três discordariam sobre o mesmo nó.
 */
export const FAMILIA_DO_NO = {
  inicio: "externo",
  mensagem: "deterministico",
  pergunta: "deterministico",
  condicao: "deterministico",
  acao: "deterministico",
  agente: "ia",
  humano: "humano",
  cobrar: "dinheiro",
  fim: "deterministico",
} as const satisfies Record<TipoNo, "deterministico" | "ia" | "humano" | "dinheiro" | "externo">;

export type FamiliaDeNo = (typeof FAMILIA_DO_NO)[TipoNo];

/** Nome de variável: é o que vira `{{chave}}` no texto, então nada de espaço. */
export const nomeDeVariavelSchema = z
  .string()
  .min(1)
  .max(60)
  .regex(
    /^[a-z][a-z0-9_]*$/,
    "Use apenas minúsculas, números e _ , começando por letra (ex.: nome_do_cliente).",
  );

const configInicioSchema = z.object({
  tipo: z.literal("inicio"),
  /** Vazio = qualquer canal. A lista é de `Canal.id`, resolvida no publicar. */
  canais: z.array(z.string()).default([]),
  /** Vazio = qualquer mensagem inicia o fluxo. */
  palavrasChave: z.array(z.string().min(1).max(60)).max(20).default([]),
  soForaDoHorario: z.boolean().default(false),
});

const configMensagemSchema = z.object({
  tipo: z.literal("mensagem"),
  texto: z.string().min(1).max(4000),
  midiaUrl: z.string().max(2000).optional(),
});

const configPerguntaSchema = z.object({
  tipo: z.literal("pergunta"),
  texto: z.string().min(1).max(4000),
  variavel: nomeDeVariavelSchema,
  /** Vira botão ou lista, com degradação por canal (doc 05 §1.3). */
  opcoes: z
    .array(z.object({ valor: z.string().min(1).max(60), rotulo: z.string().min(1).max(80) }))
    .max(10)
    .default([]),
  validacao: z.enum(["texto_livre", "telefone", "email", "numero", "data"]).default("texto_livre"),
  /** Estourou = falha de compreensão. Duas falhas levam a `fila_humano`. */
  maxTentativas: z.number().int().min(1).max(5).default(2),
});

const configCondicaoSchema = z.object({
  tipo: z.literal("condicao"),
  // Sem campos: a decisão inteira vive nas ARESTAS que saem daqui. Um nó
  // `condicao` com condição dentro dele só poderia ter dois destinos; nas
  // arestas ele tem quantos precisar, avaliados em ordem.
});

const configAcaoSchema = z.object({
  tipo: z.literal("acao"),
  acao: z.enum(["salvar_variavel", "marcar_etiqueta", "webhook_tenant"]),
  parametros: z.record(z.string(), z.string()).default({}),
});

/**
 * O NÓ DE AGENTE — o que torna este canvas híbrido em vez de só uma árvore.
 *
 * Duas origens, e a diferença entre elas é a resposta a "posso ter configurações
 * diferentes para cada agente?":
 *
 *   `referencia` — aponta para um AgenteIA publicado no estúdio. É o subgrafo
 *   reutilizável, o equivalente da *service task* do Camunda: o mesmo agente
 *   serve dez fluxos, e corrigir a persona dele conserta os dez de uma vez.
 *
 *   `inline` — a configuração mora DENTRO deste nó, e vale só para ele. Dois nós
 *   `agente` no mesmo fluxo podem ter personas, provedores, ferramentas e bases
 *   diferentes. É para o caso em que o agente é específico daquele ramo e
 *   promovê-lo a agente de catálogo só encheria a lista do estúdio.
 *
 * `maxFalhas` é o contrato com a máquina de estados: estourou, a conversa vai
 * para `fila_humano` (doc 05 §2.1). Nunca fica presa no nó.
 */
const configAgenteSchema = z.discriminatedUnion("origem", [
  z.object({
    tipo: z.literal("agente"),
    origem: z.literal("referencia"),
    agenteId: z.string().min(1),
    maxFalhas: z.number().int().min(1).max(5).default(2),
  }),
  z.object({
    tipo: z.literal("agente"),
    origem: z.literal("inline"),
    rotulo: z.string().min(1).max(60),
    persona: z.string().min(20).max(8000),
    provedor: z.enum(["anthropic", "gemini", "openai", "grok"]).default("anthropic"),
    modelo: z.string().max(80).optional(),
    /** Validada contra o registry no publicar — nunca aceita cega (regra 11). */
    toolsHabilitadas: z.array(z.string().min(1)).default([]),
    basesVinculadas: z.array(z.string().min(1)).default([]),
    maxFalhas: z.number().int().min(1).max(5).default(2),
  }),
]);

const configHumanoSchema = z.object({
  tipo: z.literal("humano"),
  /** Vazio = fila padrão da empresa. */
  filaId: z.string().optional(),
  motivo: z.string().max(200).optional(),
});

const configCobrarSchema = z.object({
  tipo: z.literal("cobrar"),
  /**
   * OU um valor fixo em centavos (regra 16: dinheiro é inteiro, nunca float),
   * OU o nome da variável que carrega o valor calculado antes.
   */
  valorCentavos: z.number().int().min(0).optional(),
  valorDe: nomeDeVariavelSchema.optional(),
  descricao: z.string().min(1).max(200),
});

const configFimSchema = z.object({
  tipo: z.literal("fim"),
  mensagemDespedida: z.string().max(4000).optional(),
});

export const configDoNoSchema = z.discriminatedUnion("tipo", [
  configInicioSchema,
  configMensagemSchema,
  configPerguntaSchema,
  configCondicaoSchema,
  configAcaoSchema,
  // O nó de agente é ele próprio uma união (por `origem`); entra achatado para
  // que a união externa continue discriminando por `tipo`.
  ...configAgenteSchema.options,
  configHumanoSchema,
  configCobrarSchema,
  configFimSchema,
]);
export type ConfigDoNo = z.infer<typeof configDoNoSchema>;

export const noSchema = z.object({
  /** Estável dentro da versão: é o que as arestas referenciam. */
  chave: z.string().min(1).max(40),
  config: configDoNoSchema,
  /** Posição no canvas. Inteiro porque a grade é de 8px e não há meio pixel. */
  x: z.number().int(),
  y: z.number().int(),
});
export type NoDeFluxo = z.infer<typeof noSchema>;

// ─────────────────────────────────────────────────────────────────── arestas

export const arestaSchema = z.object({
  de: z.string().min(1).max(40),
  para: z.string().min(1).max(40),
  /** Avaliadas EM ORDEM; a primeira verdadeira vence (doc 05 §3.3). */
  ordem: z.number().int().min(0),
  /**
   * A saída sem condição — o "senão". Toda saída condicional exige uma, e o
   * validador recusa publicar sem ela: conversa nunca pode ficar sem saída.
   */
  ehPadrao: z.boolean().default(false),
  /** Um nível só, sem aninhamento. Mais que isso é trabalho de nó `agente`. */
  logica: z.enum(["e", "ou"]).default("e"),
  condicoes: z.array(condicaoSchema).max(8).default([]),
  /** Rótulo desenhado na aresta — "sim", "cliente novo". */
  rotulo: z.string().max(40).optional(),
  /**
   * De QUAL saída nomeada do nó de origem esta aresta parte.
   *
   * Só o nó `agente` tem mais de uma: `resolveu`, `proposta` e `falhou` são
   * desfechos diferentes e precisam de destinos diferentes — sem isto, "fechou o
   * pedido" e "falhou duas vezes" sairiam pelo mesmo lugar e o fluxo não teria
   * como separá-los. Vazio = a saída única dos demais tipos.
   */
  saida: z.string().max(40).optional(),
});
export type ArestaDeFluxo = z.infer<typeof arestaSchema>;

// ───────────────────────────────────────────────────────────────────── grafo

export const grafoSchema = z.object({
  nos: z.array(noSchema).min(1).max(300),
  arestas: z.array(arestaSchema).max(600),
});
export type GrafoDeFluxo = z.infer<typeof grafoSchema>;

export const statusVersaoFluxoSchema = z.enum(["rascunho", "publicada", "arquivada"]);
export type StatusVersaoFluxo = z.infer<typeof statusVersaoFluxoSchema>;
