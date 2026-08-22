// A AVALIAÇÃO DA DSL DE CONDIÇÃO — um `switch`, e nunca `eval`.
//
// Config de nó é INPUT DE USUÁRIO: chega pelo painel, é gravada como JSON e lida
// de volta na hora de atender. Interpretá-la com `eval` ou `new Function` daria a
// qualquer pessoa com acesso ao painel de um tenant a capacidade de executar
// código no worker — e o worker é onde ficam os sockets de todos os tenants.
// Não é hipótese de laboratório; é o caminho mais curto entre "construtor de
// fluxo" e "execução remota".
//
// Por isso os oito operadores são um enum fechado e cada um vira um caso deste
// `switch`. Acrescentar operador exige mexer aqui, o que é exatamente a fricção
// que se quer: nenhum operador entra sem alguém decidir que ele entra.

import { OPERADORES_SEM_VALOR, type Condicao, type Operador } from "./schemas";

/** As variáveis coletadas na conversa até agora. Valor sempre já normalizado. */
export type ContextoDeVariaveis = Readonly<Record<string, string | number | boolean | undefined>>;

/**
 * Comparação numérica quando os DOIS lados são número; senão, texto.
 *
 * O caso que isto resolve: `maiorQue` com "10" e "9". Como texto, "10" < "9" —
 * e o fluxo que separa pedido acima de dez itens mandaria o de dez para o ramo
 * errado. Como número, funciona. E quando um dos lados não é número (uma data
 * ISO, um nome), a comparação de texto é a resposta certa.
 */
function comparar(a: unknown, b: unknown): number {
  const na = Number(a);
  const nb = Number(b);
  const ambosNumeros =
    a !== "" && b !== "" && a !== null && b !== null && !Number.isNaN(na) && !Number.isNaN(nb);
  if (ambosNumeros) return na === nb ? 0 : na < nb ? -1 : 1;

  // `localeCompare` em pt-BR, e não `<` entre strings. Comparar por code point
  // ordena por byte: "José" viria ANTES de "ana", porque maiúscula tem código
  // menor que minúscula — e o mesmo operador que já ignora acento e caixa em
  // `igual` passaria a respeitá-los em `maiorQue`. Duas regras para o mesmo dado
  // é o tipo de incoerência que ninguém depura, só desconfia.
  return String(a ?? "").localeCompare(String(b ?? ""), "pt-BR", { sensitivity: "base" });
}

/** Texto normalizado para comparar: sem acento, sem caixa, sem borda em branco. */
function normalizar(v: unknown): string {
  return String(v ?? "")
    .trim()
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    // `\p{Diacritic}` e NÃO a faixa U+0300–U+036F escrita à mão. A faixa é feita
    // de caracteres COMBINANTES: num editor eles aparecem como nada, o fonte
    // fica com um `[]` aparentemente vazio, e a próxima pessoa a "limpar" isso
    // apaga a normalização inteira sem perceber que apagou.
    .replace(/\p{Diacritic}/gu, "");
}

/**
 * Guarda de tipo, e não `includes` solto.
 *
 * `OPERADORES_SEM_VALOR.includes(op)` devolve `boolean` e não ESTREITA nada — o
 * `switch` lá embaixo continuaria vendo `existe` e `naoExiste` entre os casos
 * possíveis, e o `never` do caso final (que é o que garante que nenhum operador
 * novo entre sem tratamento) deixaria de compilar. Com `op is`, o TypeScript
 * remove os dois do resto da função e a exaustividade volta a valer.
 */
function dispensaValor(op: Operador): op is "existe" | "naoExiste" {
  return (OPERADORES_SEM_VALOR as readonly Operador[]).includes(op);
}

export function avaliarCondicao(condicao: Condicao, contexto: ContextoDeVariaveis): boolean {
  const bruto = contexto[condicao.campo];
  const existe = bruto !== undefined && bruto !== null && String(bruto).trim() !== "";
  const operador: Operador = condicao.operador;

  if (dispensaValor(operador)) {
    return operador === "existe" ? existe : !existe;
  }

  // Variável ausente nunca "casa" com comparação de conteúdo. O contrário —
  // tratar ausente como string vazia — faria `igual: ""` virar verdadeiro para
  // toda variável que ninguém coletou, e o ramo errado venceria em silêncio.
  if (!existe) return false;

  const alvo = condicao.valor;

  switch (operador) {
    case "igual":
      return Array.isArray(alvo)
        ? alvo.some((v) => normalizar(v) === normalizar(bruto))
        : normalizar(alvo) === normalizar(bruto);
    case "diferente":
      return Array.isArray(alvo)
        ? !alvo.some((v) => normalizar(v) === normalizar(bruto))
        : normalizar(alvo) !== normalizar(bruto);
    case "contem":
      return normalizar(bruto).includes(normalizar(Array.isArray(alvo) ? alvo.join(" ") : alvo));
    case "em":
      return (Array.isArray(alvo) ? alvo : [alvo]).some((v) => normalizar(v) === normalizar(bruto));
    case "maiorQue":
      return comparar(bruto, Array.isArray(alvo) ? alvo[0] : alvo) > 0;
    case "menorQue":
      return comparar(bruto, Array.isArray(alvo) ? alvo[0] : alvo) < 0;
    default:
      // Inalcançável enquanto o enum e este switch estiverem alinhados; o
      // `never` é o que faz o TypeScript avisar no dia em que não estiverem.
      return ((_: never) => false)(operador);
  }
}

/** Um nível de composição, sem aninhamento (doc 05 §3.3). Vazio = verdadeiro. */
export function avaliarConjunto(
  condicoes: readonly Condicao[],
  logica: "e" | "ou",
  contexto: ContextoDeVariaveis,
): boolean {
  if (condicoes.length === 0) return true;
  return logica === "e"
    ? condicoes.every((c) => avaliarCondicao(c, contexto))
    : condicoes.some((c) => avaliarCondicao(c, contexto));
}

/** Substitui `{{variavel}}` pelo valor. Sem valor, some — nunca imprime a chave. */
export function interpolar(texto: string, contexto: ContextoDeVariaveis): string {
  return texto.replace(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g, (_, nome: string) => {
    const v = contexto[nome];
    return v === undefined || v === null ? "" : String(v);
  });
}
