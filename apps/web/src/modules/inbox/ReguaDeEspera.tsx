import { cn } from "@mensvra/ui";

/**
 * A RÉGUA DE ESPERA — quanto tempo este cliente está esperando, medido.
 *
 * É a terceira expressão da assinatura da marca, e a mais direta: a Mensvra se
 * chama medida, o material comercial vende "tempo até responder o cliente: de
 * horas para segundos", e este é o único lugar do produto onde esse número
 * existe para uma pessoa específica, agora.
 *
 * POR QUE RÉGUA E NÃO UM SELO "12 min". O selo diz o valor; a régua diz o valor
 * CONTRA O PRAZO. "12 min" não significa nada sozinho — significa tudo quando se
 * vê que o prazo era 15. O atendente não precisa lembrar qual é o SLA da fila
 * dele para saber se deve correr.
 *
 * A MARCA DO PRAZO É LATÃO e fica na posição proporcional, não no fim: quando a
 * espera ultrapassa o prazo, a barra passa da marca e a régua continua contando.
 * Uma barra que trava em 100% esconderia a diferença entre "estourou agora" e
 * "estourou há duas horas", que é a diferença entre ligar e pedir desculpa.
 */

export function ReguaDeEspera({
  esperandoDesde,
  prazoEm,
  respondidaEm,
  agora,
  className,
}: {
  readonly esperandoDesde: Date;
  /** Quando o prazo de primeira resposta vence. Sem prazo, a régua não aparece. */
  readonly prazoEm: Date | null;
  /** Já respondida: a régua congela no instante da resposta. */
  readonly respondidaEm?: Date | null;
  /**
   * O "agora" entra por parâmetro em vez de `new Date()` aqui dentro.
   *
   * Este é um server component: `new Date()` no corpo dele produziria um valor
   * no servidor e outro na hidratação, e o React acusaria divergência num número
   * que muda por natureza. Quem renderiza decide o instante — e nos testes ele é
   * fixo, que é o que torna a régua testável.
   */
  readonly agora: Date;
  readonly className?: string;
}) {
  if (!prazoEm) return null;

  const fim = respondidaEm ?? agora;
  const esperaMs = Math.max(0, fim.getTime() - esperandoDesde.getTime());
  const prazoMs = Math.max(1, prazoEm.getTime() - esperandoDesde.getTime());

  const estourou = esperaMs > prazoMs;
  const proporcao = esperaMs / prazoMs;

  // A escala mostra o prazo a 70% da largura quando ele NÃO estourou — sobra
  // espaço à direita para a barra crescer sem a marca saltar de lugar a cada
  // repintura. Estourado, a escala se abre até a espera caber.
  const escala = estourou ? proporcao * 1.08 : 1 / 0.7;
  const posicaoDoPrazo = (1 / escala) * 100;
  const posicaoDaEspera = Math.min(100, (proporcao / escala) * 100);

  const corDaBarra = respondidaEm
    ? "var(--sucesso)"
    : estourou
      ? "var(--perigo)"
      : proporcao > 0.7
        ? "var(--atencao)"
        : "var(--acento)";

  return (
    <div className={cn("flex min-w-[168px] flex-col gap-1", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-latao">
          {respondidaEm ? "respondeu em" : "esperando há"}
        </span>
        <span
          className="font-dado text-[11px] font-medium tabular-nums"
          style={{ color: corDaBarra }}
        >
          {formatarDuracao(esperaMs)}
        </span>
      </div>

      <div
        className="relative h-1.5 overflow-visible rounded-cheio bg-superficie-3"
        role="img"
        aria-label={
          respondidaEm
            ? `Respondida em ${formatarDuracao(esperaMs)}, com prazo de ${formatarDuracao(prazoMs)}.`
            : estourou
              ? `Esperando há ${formatarDuracao(esperaMs)} — o prazo de ${formatarDuracao(prazoMs)} já passou.`
              : `Esperando há ${formatarDuracao(esperaMs)}, de um prazo de ${formatarDuracao(prazoMs)}.`
        }
      >
        <span
          className="absolute inset-y-0 left-0 rounded-cheio transition-[width]"
          style={{ width: `max(3px, ${posicaoDaEspera}%)`, background: corDaBarra }}
        />

        {/* A MARCA DO PRAZO. Traço vertical em latão que ultrapassa a barra em
            cima e embaixo — dentro dela viraria mais um segmento colorido e se
            confundiria com o preenchimento. */}
        {posicaoDoPrazo <= 100 ? (
          <span
            aria-hidden
            className="absolute -top-1 h-3.5 w-[1.5px] rounded-cheio"
            style={{ left: `${posicaoDoPrazo}%`, background: "var(--latao)" }}
            title={`Prazo: ${formatarDuracao(prazoMs)}`}
          />
        ) : null}
      </div>

      <p className="text-[9.5px] leading-none text-texto-fraco">
        prazo da fila: {formatarDuracao(prazoMs)}
      </p>
    </div>
  );
}

/**
 * Duração em texto curto o bastante para caber numa barra de 168px.
 *
 * Uma unidade só, sempre: "1h13" e não "1 hora, 13 minutos e 4 segundos". A
 * precisão que se perde não muda nenhuma decisão; o espaço que se ganha é o que
 * permite a régua existir ao lado do nome do cliente.
 */
export function formatarDuracao(ms: number): string {
  const segundos = Math.round(ms / 1000);
  if (segundos < 60) return `${segundos}s`;

  const minutos = Math.floor(segundos / 60);
  if (minutos < 60) return `${minutos} min`;

  const horas = Math.floor(minutos / 60);
  const restoMin = minutos % 60;
  if (horas < 24) return restoMin === 0 ? `${horas}h` : `${horas}h${String(restoMin).padStart(2, "0")}`;

  const dias = Math.floor(horas / 24);
  const restoH = horas % 24;
  return restoH === 0 ? `${dias}d` : `${dias}d${restoH}h`;
}
