// Aplica as descidas de plano cujo ciclo já virou.
//
// Sem este consumidor a tela de plano MENTE. O cliente pede para descer, lê
// "vale a partir de 10/09", a data passa — e ele segue pagando o plano caro,
// sem nada na interface indicando que algo ficou por fazer. Pedido pendente que
// ninguém aplica é pior que pedido recusado: a recusa pelo menos aparece.
//
// Roda uma vez por hora, e não por minuto. A data efetiva é um aniversário
// mensal: errar por até uma hora não muda a fatura de ninguém, e varrer sessenta
// vezes mais é consulta ao banco para nada. Quem precisar de precisão ao minuto
// deve mudar a regra de faturamento primeiro, não a cadência daqui.
//
// A exclusividade vem do pg-boss, como no expirador de envios: com dois workers
// no ar, o job é entregue a um só. Mesmo assim `aplicarTrocasVencidas` é
// idempotente — ela só olha `pendente` e a primeira coisa que faz é tirar a
// linha desse estado, sob a mesma condição, então uma entrega dupla não aplica
// a troca duas vezes.

import { aplicarTrocasVencidas } from "@mensvra/db";
import type PgBoss from "pg-boss";

import { FILAS, obterFila } from "../fila.js";

/** De hora em hora, no minuto 5 — fora do topo da hora, que é onde tudo se acumula. */
const CRON_DE_HORA_EM_HORA = "5 * * * *";

export async function iniciarConsumerTrocasDePlano(): Promise<void> {
  const fila = obterFila();

  await fila.work(FILAS.trocasDePlano, { batchSize: 1 }, async (jobs: PgBoss.Job[]) => {
    // O job não carrega dado: a pergunta é sempre "o que venceu até agora".
    // O laço existe só porque a v10 entrega um array.
    for (const _ of jobs) {
      const aplicadas = await aplicarTrocasVencidas();
      // Só registra quando houve trabalho. Um log por hora dizendo "zero" só
      // ensina a ignorar o log.
      if (aplicadas > 0) {
        console.log(`[trocas-de-plano] ${aplicadas} troca(s) de plano aplicada(s) na virada`);
      }
    }
  });

  // Idempotente: reagendar a mesma fila atualiza o agendamento existente.
  await fila.schedule(FILAS.trocasDePlano, CRON_DE_HORA_EM_HORA);

  console.log("[worker] consumer trocas-de-plano ativo (de hora em hora)");
}
