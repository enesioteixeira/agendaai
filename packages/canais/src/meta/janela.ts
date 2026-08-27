// A janela de 24 horas da Meta — a regra que decide se dá para responder com
// texto livre ou se o envio exige um template aprovado.
//
// Ela existe do lado deles como política anti-spam, e do nosso lado como a
// diferença entre uma resposta que chega e uma que a Graph API recusa com erro
// que o atendente não entende. A conta é sempre a partir da ÚLTIMA mensagem que
// o CLIENTE mandou: o que nós enviamos não reabre nada.
//
// Fica no conector, e não no motor (doc 05 §7.3): é regra do canal. O Baileys
// não tem janela, o Telegram não tem janela, e o motor não pode saber disso.

/** 24 horas em milissegundos. */
export const JANELA_MS = 24 * 60 * 60 * 1000;

export type DecisaoDeEnvio =
  /** Dentro da janela: texto livre vale, e a Meta não cobra por isso. */
  | { readonly permite: "texto-livre" }
  /** Fora da janela: só template aprovado, e o envio é cobrado. */
  | { readonly permite: "somente-template"; readonly motivo: "janela-fechada" | "sem-conversa" };

/**
 * O que dá para enviar agora.
 *
 * `ultimaEntradaDoCliente` nulo significa que o cliente nunca escreveu — não é
 * "janela recém-aberta", é o oposto: nunca houve conversa, e iniciar uma exige
 * template. O motivo vem separado porque a tela precisa dizer coisas
 * diferentes: "o cliente não fala há mais de 24 horas" e "esta conversa nunca
 * começou" levam o atendente a ações distintas.
 */
export function decidirEnvio(
  ultimaEntradaDoCliente: Date | null | undefined,
  agora: Date,
): DecisaoDeEnvio {
  if (!ultimaEntradaDoCliente) {
    return { permite: "somente-template", motivo: "sem-conversa" };
  }
  const decorrido = agora.getTime() - ultimaEntradaDoCliente.getTime();
  // Exatamente 24 h já está fechada: a borda pertence ao lado restritivo,
  // porque errar para o lado permissivo é ter a mensagem recusada pela Graph
  // API depois de o atendente achar que enviou.
  if (decorrido >= JANELA_MS) {
    return { permite: "somente-template", motivo: "janela-fechada" };
  }
  return { permite: "texto-livre" };
}

/**
 * Quanto falta para a janela fechar, em milissegundos. Zero quando já fechou.
 *
 * Serve à tela: "faltam 40 minutos para esta conversa exigir template" é o
 * aviso que evita o atendente descobrir a restrição no momento em que precisa
 * responder. Sem conversa nenhuma, devolve zero — não há o que contar.
 */
export function restaDaJanelaMs(
  ultimaEntradaDoCliente: Date | null | undefined,
  agora: Date,
): number {
  if (!ultimaEntradaDoCliente) return 0;
  const resta = JANELA_MS - (agora.getTime() - ultimaEntradaDoCliente.getTime());
  return resta > 0 ? resta : 0;
}
