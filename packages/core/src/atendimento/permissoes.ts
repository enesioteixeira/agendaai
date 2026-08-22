// QUEM PODE AGIR SOBRE A CONVERSA DE QUEM.
//
// Este arquivo nasceu de um bug, e o bug foi de DUPLICAÇÃO: a mesma regra vivia
// na tela (`souOAtendente` decidindo se o botão aparece) e no endpoint (o
// `where` do claim), escritas separadamente — e elas discordavam. A tela
// escondia "Devolver à fila" de quem não era o dono; a action exigia apenas
// `atendimento:responder` e filtrava só por `estado: "humano"`. Como
// `"use server"` publica cada export como ENDPOINT, um POST montado à mão tirava
// a conversa da mão de qualquer colega, e o produto não tinha como saber.
//
// Aqui a regra existe UMA vez, pura, e é a mesma consultada pelos dois lados.
// Não é elegância: é que a única defesa contra "a tela e o servidor discordarem"
// é não haver duas respostas para consultar.
//
// O ESTADO ENTRA COMO STRING de propósito. O enum vive no Prisma, e o núcleo não
// depende do banco (doc 01 §5) — quem chama passa `conversa.estado`, que é
// exatamente o que tem em mãos nos dois lugares.

/** O mínimo que se precisa saber da conversa para decidir. */
export interface ConversaParaPermissao {
  readonly estado: string;
  /** Dono ATUAL. Pode existir com `estado: "fila_humano"` — ver abaixo. */
  readonly atendenteUsuarioId: string | null;
}

/** Quem está tentando agir. */
export interface QuemAge {
  readonly usuarioId: string;
  /** Tem `atendimento:supervisionar`. */
  readonly supervisiona: boolean;
}

function ehDono(c: ConversaParaPermissao, quem: QuemAge): boolean {
  return c.atendenteUsuarioId === quem.usuarioId;
}

/**
 * `fila_humano` NÃO significa "sem dono".
 *
 * `rotearConversa` grava o atendente escolhido pela distribuição **sem tocar no
 * estado** — decisão documentada no próprio roteador: quem move a conversa entre
 * motores é a máquina de estados, não o roteador. A consequência é que a
 * conversa reservada pela distribuição por CARTEIRA para o vendedor daquele
 * cliente fica em `fila_humano` já com dono.
 *
 * Tratar `fila_humano` como sinônimo de "livre" foi exatamente o que fez
 * `responderConversaAction` deixar qualquer atendente levar a conta de outro.
 */
function livreNaFila(c: ConversaParaPermissao): boolean {
  return c.estado === "fila_humano" && c.atendenteUsuarioId === null;
}

/**
 * Pode escrever para o cliente nesta conversa?
 *
 * NOTA INTERNA não passa por aqui: ela não chega ao cliente, e anotar o que
 * aconteceu depois do encerramento é quando ela mais vale.
 *
 * Supervisionar não entra: quem supervisiona redistribui, não escreve no lugar
 * dos outros. O gerente que quiser responder transfere para si primeiro — e aí
 * a conversa é dele, com dono registrado, que é o que o time precisa enxergar.
 */
export function podeResponder(c: ConversaParaPermissao, quem: QuemAge): boolean {
  if (c.estado === "encerrada") return false;
  return livreNaFila(c) || ehDono(c, quem);
}

/**
 * Responder também ASSUME — mas só o que estava livre.
 *
 * Separado de `podeResponder` porque são duas perguntas: "posso escrever?" e
 * "isto vira meu?". Quem responde à própria conversa pode escrever sem que nada
 * mude de dono.
 */
export function assumeAoResponder(c: ConversaParaPermissao, quem: QuemAge): boolean {
  return podeResponder(c, quem) && livreNaFila(c);
}

/**
 * Pode soltar a conversa de volta para a fila (ou para o bot)?
 *
 * O dono, ou quem supervisiona. Só faz sentido sobre o que está EM ATENDIMENTO:
 * devolver o que já está na fila não muda nada, e devolver o que está no bot
 * tiraria a conversa de um motor que ainda a está conduzindo.
 */
export function podeDevolverParaFila(c: ConversaParaPermissao, quem: QuemAge): boolean {
  if (c.estado !== "humano") return false;
  return quem.supervisiona || ehDono(c, quem);
}

/**
 * Pode passar a conversa para OUTRA pessoa?
 *
 * Só quem supervisiona — inclusive o próprio dono. Não é rigor gratuito: o dono
 * já tem uma saída para largar o que não é dele (devolver à fila, e a
 * distribuição reparte de novo). "Escolher a dedo quem fica com isto" é decisão
 * sobre a carga do TIME, e é isso que o escopo nomeia.
 *
 * Vale para a que está na fila e para a que está em atendimento. Não vale para
 * a encerrada (moveria o que já terminou) nem para a que está com o bot — ali a
 * operação chama-se assumir.
 */
export function podeTransferir(c: ConversaParaPermissao, quem: QuemAge): boolean {
  if (!quem.supervisiona) return false;
  return c.estado === "humano" || c.estado === "fila_humano";
}
