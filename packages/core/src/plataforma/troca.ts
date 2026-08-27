// TROCA DE PLANO — a regra, sem banco e sem tela.
//
// A assimetria entre subir e descer não é capricho de produto, é o desenho que
// não cobra duas vezes nem entrega de graça:
//
//   SUBIR vale na hora. Quem pede mais limite normalmente está esbarrando nele
//   agora; fazer esperar o fim do ciclo é vender uma solução que só chega
//   depois do problema.
//
//   DESCER vale no fim do ciclo. O mês corrente já foi pago, e o cliente tem
//   direito ao que comprou até o último dia. Aplicar na hora devolveria a
//   pergunta "e o dinheiro do resto do mês?" — que só teria resposta boa com
//   proporcional, crédito e nota. Nada disso existe, e fingir que existe é
//   pior que esperar a virada.
//
// A checagem de aperto NÃO olha preço. Um plano mais barato costuma ser mais
// apertado, mas o que quebra a conta do cliente é o LIMITE menor que o uso —
// e um plano lateral, de mesmo preço, pode ter isso. A regra olha o que
// derruba, não o que fatura.

import { ILIMITADO, ehIlimitado, type RecursoLimitado } from "./limites";

/** O que uma decisão de troca precisa saber de um plano — nada além disso. */
export interface PlanoComparavel {
  readonly chave: string;
  readonly nome: string;
  readonly precoMensalCentavos: number;
  readonly limiteUsuarios: number;
  readonly limiteCanais: number;
  readonly limiteConversasIaMes: number;
}

/** O que o tenant já usa hoje. */
export interface ContagensDoTenant {
  readonly usuarios: number;
  readonly canais: number;
  /** Conversas de IA no mês corrente — consumo, não acervo: só gera aviso. */
  readonly conversasIaNoMes: number;
}

/** Um limite do plano alvo que o uso de hoje não caberia. */
export interface ExcessoDePlano {
  readonly recurso: RecursoLimitado;
  readonly emUso: number;
  readonly limiteDoAlvo: number;
  /** Quantos precisam sair antes de a troca ser possível. */
  readonly precisaReduzir: number;
}

export type DecisaoDeTroca =
  | {
      readonly permitida: true;
      readonly sentido: "upgrade";
      readonly efeito: "imediato";
      readonly avisos: readonly string[];
    }
  | {
      readonly permitida: true;
      readonly sentido: "downgrade";
      readonly efeito: "fim_do_ciclo";
      readonly efetivaEm: Date;
      readonly avisos: readonly string[];
    }
  | {
      readonly permitida: false;
      readonly motivo: string;
      readonly excessos: readonly ExcessoDePlano[];
    };

/** O aniversário mensal de `iniciadaEm` no mês `ano`/`mes`, encurtado se preciso. */
function aniversario(ano: number, mes: number, iniciadaEm: Date): Date {
  // `Date.UTC(ano, mes + 1, 0)` é o último dia de `mes` — a forma canônica de
  // perguntar "quantos dias tem este mês" sem tabela nem regra de bissexto.
  const ultimoDia = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(
      ano,
      mes,
      Math.min(iniciadaEm.getUTCDate(), ultimoDia),
      iniciadaEm.getUTCHours(),
      iniciadaEm.getUTCMinutes(),
      iniciadaEm.getUTCSeconds(),
      iniciadaEm.getUTCMilliseconds(),
    ),
  );
}

/**
 * Quando termina o ciclo em curso: o próximo aniversário mensal da assinatura
 * DEPOIS de `quando`.
 *
 * A âncora é sempre `iniciadaEm`, nunca o vencimento anterior. Quem assinou dia
 * 31 tem vencimento 28 em fevereiro e volta ao 31 em março; ancorar no 28 faria
 * a data andar para trás um mês por vez até se fixar no 28 para sempre — o
 * cliente perderia três dias de ciclo por ano, todo ano.
 */
export function fimDoCicloVigente(iniciadaEm: Date, quando: Date): Date {
  const desteMes = aniversario(quando.getUTCFullYear(), quando.getUTCMonth(), iniciadaEm);
  if (desteMes.getTime() > quando.getTime()) return desteMes;
  // `mes + 1 === 12` vira janeiro do ano seguinte sozinho — `Date.UTC` normaliza.
  return aniversario(quando.getUTCFullYear(), quando.getUTCMonth() + 1, iniciadaEm);
}

function excesso(
  recurso: RecursoLimitado,
  emUso: number,
  limiteDoAlvo: number,
): ExcessoDePlano | null {
  if (ehIlimitado(limiteDoAlvo)) return null;
  if (emUso <= limiteDoAlvo) return null;
  return { recurso, emUso, limiteDoAlvo, precisaReduzir: emUso - limiteDoAlvo };
}

/**
 * A troca é possível, e quando ela passa a valer.
 *
 * Recusa é resposta de produto, não erro: o chamador mostra `motivo` e
 * `excessos` na tela, e o cliente sabe exatamente o que reduzir. Por isso não
 * lança — quem lança obriga a tela a interpretar mensagem de exceção.
 */
export function decidirTroca(entrada: {
  readonly atual: PlanoComparavel;
  readonly alvo: PlanoComparavel;
  readonly contagens: ContagensDoTenant;
  readonly iniciadaEm: Date;
  readonly agora: Date;
}): DecisaoDeTroca {
  const { atual, alvo, contagens } = entrada;

  if (atual.chave === alvo.chave) {
    return { permitida: false, motivo: `${alvo.nome} já é o plano contratado.`, excessos: [] };
  }

  const excessos = [
    excesso("usuarios", contagens.usuarios, alvo.limiteUsuarios),
    excesso("canais", contagens.canais, alvo.limiteCanais),
  ].filter((e): e is ExcessoDePlano => e !== null);

  if (excessos.length > 0) {
    return {
      permitida: false,
      motivo: `O plano ${alvo.nome} não comporta o que já está em uso.`,
      excessos,
    };
  }

  // Conversa de IA zera na virada do mês, e a descida só vale depois dela — o
  // consumo de hoje não impede nada. Mas quem gastou 1.200 num plano de 500
  // merece saber que vai pagar excedente todo mês, e não descobrir na fatura.
  const avisos: string[] = [];
  if (
    !ehIlimitado(alvo.limiteConversasIaMes) &&
    contagens.conversasIaNoMes > alvo.limiteConversasIaMes
  ) {
    avisos.push(
      `Neste mês já foram ${contagens.conversasIaNoMes} conversas com IA, acima das ` +
        `${alvo.limiteConversasIaMes} do plano ${alvo.nome} — o que passar vira excedente.`,
    );
  }

  if (alvo.precoMensalCentavos > atual.precoMensalCentavos) {
    return { permitida: true, sentido: "upgrade", efeito: "imediato", avisos };
  }

  return {
    permitida: true,
    sentido: "downgrade",
    efeito: "fim_do_ciclo",
    efetivaEm: fimDoCicloVigente(entrada.iniciadaEm, entrada.agora),
    avisos,
  };
}

export { ILIMITADO };
