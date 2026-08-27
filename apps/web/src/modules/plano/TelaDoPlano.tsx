"use client";

// A TELA DE PLANO E CONSUMO.
//
// Ela responde três perguntas, nesta ordem, porque é a ordem em que aparecem:
//
//   1. Quanto estou gastando e quanto ainda cabe? — o medidor, primeiro, porque
//      é a pergunta que traz a pessoa aqui. Vitrine de planos antes do consumo
//      é folheto de vendas na tela de conta paga.
//   2. O que muda se eu trocar? — cada opção já chega com a decisão calculada,
//      e o botão diz o que vai acontecer ANTES do clique: "Mudar agora" ou
//      "Agendar para 10 de setembro" são promessas diferentes.
//   3. Por que não posso descer? — a recusa vem com a lista do que reduzir, não
//      com um botão cinza e silêncio.
//
// O botão de descer abre confirmação; o de subir, não. Não é inconsistência: a
// descida é o clique que pode tirar capacidade de uma equipe inteira, e ela
// vale numa data em que ninguém vai estar olhando a tela.

import { useState, useTransition } from "react";

import { Badge, Botao, Confirmar, Icone } from "@mensvra/ui";

import { desistirDaTrocaAction, trocarDePlanoAction } from "./actions";

/** Um limite do plano contra o que já se usa. */
export interface MedidaDeUso {
  readonly rotulo: string;
  readonly usado: number;
  /** `null` quando ilimitado — a barra some, e é isso que "ilimitado" quer dizer. */
  readonly limite: number | null;
  readonly icone: "usuarios" | "canal" | "ia";
}

export interface OpcaoVista {
  readonly id: string;
  readonly nome: string;
  readonly precoTexto: string;
  readonly linhas: readonly string[];
  readonly atual: boolean;
  readonly acao:
    | { readonly tipo: "atual" }
    | { readonly tipo: "imediata"; readonly rotulo: string }
    | { readonly tipo: "agendada"; readonly rotulo: string; readonly quando: string }
    | { readonly tipo: "bloqueada"; readonly motivo: string; readonly reduzir: readonly string[] };
  readonly avisos: readonly string[];
}

export interface DadosDaTelaDePlano {
  readonly planoNome: string;
  readonly precoTexto: string;
  readonly status: string;
  readonly fimDoCicloTexto: string;
  readonly mesTexto: string;
  readonly medidas: readonly MedidaDeUso[];
  readonly excedenteTexto: string | null;
  readonly tetoMotivo: string | null;
  readonly tetoAvisar: boolean;
  readonly pendente: { readonly planoAlvoNome: string; readonly quando: string } | null;
  readonly opcoes: readonly OpcaoVista[];
  readonly podeTrocar: boolean;
}

const ICONE_DA_MEDIDA = {
  usuarios: "pessoas",
  canal: "antena",
  ia: "agente",
} as const;

/**
 * O status da assinatura como a pessoa o lê — o enum (`trial`, `ativa`…) é
 * vocabulário do banco, e "trial" ao lado do nome do plano é inglês numa tela
 * inteira em português. Valor desconhecido cai em neutro com o texto cru, para
 * um estado novo no enum não derrubar a tela.
 */
const STATUS_DA_ASSINATURA: Record<
  string,
  { readonly rotulo: string; readonly tom: "sucesso" | "atencao" | "perigo" | "neutro" }
> = {
  trial: { rotulo: "período de teste", tom: "atencao" },
  ativa: { rotulo: "ativa", tom: "sucesso" },
  inadimplente: { rotulo: "inadimplente", tom: "perigo" },
  cancelada: { rotulo: "cancelada", tom: "neutro" },
};

/**
 * A barra de um limite.
 *
 * A cor sobe com o consumo — neutra, atenção a partir de 80%, perigo no estouro
 * — e o texto diz o número, sempre. Barra sem número obriga a estimar o que já
 * está medido, e o número aqui vale dinheiro.
 */
function Medidor({ medida }: { readonly medida: MedidaDeUso }) {
  const ilimitado = medida.limite === null;
  const fracao = ilimitado ? 0 : Math.min(1, medida.usado / Math.max(1, medida.limite!));
  const tom =
    ilimitado || fracao < 0.8 ? "var(--acento)" : fracao < 1 ? "var(--atencao)" : "var(--perigo)";

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center text-texto-fraco">
          <Icone nome={ICONE_DA_MEDIDA[medida.icone]} aria-hidden />
        </span>
        <span className="flex-1 text-[12.5px] text-texto-suave">{medida.rotulo}</span>
        <span className="font-dado text-[12.5px] font-semibold tabular-nums text-texto">
          {medida.usado.toLocaleString("pt-BR")}
          {ilimitado ? (
            <span className="font-sans text-[11px] font-normal text-texto-fraco">
              {" "}
              · sem limite
            </span>
          ) : (
            <span className="font-sans text-[11px] font-normal text-texto-fraco">
              {" "}
              de {medida.limite!.toLocaleString("pt-BR")}
            </span>
          )}
        </span>
      </div>

      {ilimitado ? null : (
        <div
          role="img"
          aria-label={`${medida.rotulo}: ${medida.usado} de ${medida.limite}`}
          className="h-1.5 overflow-hidden rounded-cheio bg-superficie-3"
        >
          <span
            className="block h-full rounded-cheio transition-[width]"
            style={{ width: `${fracao * 100}%`, background: tom }}
          />
        </div>
      )}
    </div>
  );
}

export function TelaDoPlano({ dados }: { readonly dados: DadosDaTelaDePlano }) {
  const [aviso, setAviso] = useState<{ tom: "ok" | "erro"; texto: string; itens?: readonly string[] } | null>(
    null,
  );
  const [confirmando, setConfirmando] = useState<OpcaoVista | null>(null);
  const [enviando, iniciar] = useTransition();

  const trocar = (planoAlvoId: string) =>
    iniciar(async () => {
      const r = await trocarDePlanoAction({ planoAlvoId });
      setConfirmando(null);
      if (r.erro) {
        return setAviso({
          tom: "erro",
          texto: r.erro,
          itens: r.excessos?.map(
            (e) => `${e.recurso}: desligue ${e.precisaReduzir} antes de trocar`,
          ),
        });
      }
      setAviso({ tom: "ok", texto: r.ok ?? "Pronto.", itens: r.avisos });
    });

  const desistir = () =>
    iniciar(async () => {
      const r = await desistirDaTrocaAction();
      setAviso(
        r.erro
          ? { tom: "erro", texto: r.erro }
          : { tom: "ok", texto: r.ok ?? "Troca cancelada." },
      );
    });

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-[20px] font-bold tracking-[-0.03em] text-texto">
            {dados.planoNome}
          </h1>
          <Badge tom={(STATUS_DA_ASSINATURA[dados.status] ?? { tom: "neutro" as const }).tom}>
            {STATUS_DA_ASSINATURA[dados.status]?.rotulo ?? dados.status}
          </Badge>
        </div>
        <p className="text-[13px] text-texto-suave">
          {dados.precoTexto} por mês · o ciclo vira em{" "}
          <strong className="font-semibold text-texto">{dados.fimDoCicloTexto}</strong>
        </p>
      </header>

      {aviso ? (
        <div
          role={aviso.tom === "erro" ? "alert" : "status"}
          className={`rounded-2 border px-4 py-3 text-[13px] ${
            aviso.tom === "erro"
              ? "border-perigo/40 bg-perigo-fraco text-perigo"
              : "border-sucesso/40 bg-sucesso-fraco text-sucesso"
          }`}
        >
          {aviso.texto}
          {aviso.itens && aviso.itens.length > 0 ? (
            <ul className="mt-1.5 list-disc pl-5 text-[12.5px] opacity-90">
              {aviso.itens.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {dados.pendente ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2 border border-atencao/40 bg-atencao-fraco px-4 py-3">
          <span className="text-atencao">
            <Icone nome="calendario" aria-hidden />
          </span>
          <p className="min-w-0 flex-1 text-[13px] text-texto">
            Troca para <strong className="font-semibold">{dados.pendente.planoAlvoNome}</strong>{" "}
            agendada para {dados.pendente.quando}.{" "}
            <span className="text-texto-suave">Até lá, nada muda no que você tem hoje.</span>
          </p>
          {dados.podeTrocar ? (
            <Botao onClick={desistir} disabled={enviando}>
              Desistir
            </Botao>
          ) : null}
        </div>
      ) : null}

      <section className="flex flex-col gap-3 rounded-2 border border-borda bg-superficie p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-texto-fraco">
            Consumo de {dados.mesTexto}
          </h2>
          {dados.excedenteTexto ? (
            <span className="font-dado text-[12.5px] font-semibold tabular-nums text-atencao">
              excedente {dados.excedenteTexto}
            </span>
          ) : null}
        </div>

        <div className="flex flex-col gap-3.5">
          {dados.medidas.map((m) => (
            <Medidor key={m.rotulo} medida={m} />
          ))}
        </div>

        {dados.tetoMotivo ? (
          <p className="rounded-1 bg-superficie-2 px-3 py-2 text-[12.5px] leading-relaxed text-texto-suave">
            {dados.tetoMotivo}
          </p>
        ) : dados.tetoAvisar ? (
          <p className="text-[12.5px] text-atencao">
            Você passou de 80% da franquia de IA deste mês. O que exceder vira excedente na fatura.
          </p>
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-texto-fraco">
          Planos
        </h2>

        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {dados.opcoes.map((o) => (
            <li
              key={o.id}
              className={`flex flex-col gap-3 rounded-2 border p-4 ${
                o.atual ? "border-acento bg-acento-fraco" : "border-borda bg-superficie"
              }`}
            >
              <div>
                <h3 className="font-display text-[15px] font-bold tracking-[-0.02em] text-texto">
                  {o.nome}
                </h3>
                <p className="font-dado text-[13px] font-semibold tabular-nums text-texto-suave">
                  {o.precoTexto}
                  <span className="font-sans text-[11px] font-normal text-texto-fraco">
                    {" "}
                    /mês
                  </span>
                </p>
              </div>

              <ul className="flex flex-1 flex-col gap-1 text-[12.5px] text-texto-suave">
                {o.linhas.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>

              {o.acao.tipo === "atual" ? (
                <Badge tom="sucesso">Plano atual</Badge>
              ) : o.acao.tipo === "bloqueada" ? (
                <div className="flex flex-col gap-1">
                  <Botao disabled title={o.acao.motivo}>
                    Não cabe hoje
                  </Botao>
                  <ul className="list-disc pl-4 text-[11.5px] leading-snug text-texto-fraco">
                    {o.acao.reduzir.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
              ) : o.acao.tipo === "imediata" ? (
                <Botao
                  variante="primario"
                  disabled={!dados.podeTrocar || enviando}
                  onClick={() => trocar(o.id)}
                >
                  {o.acao.rotulo}
                </Botao>
              ) : (
                // A descida passa pela confirmação — ver o comentário do topo.
                <Botao disabled={!dados.podeTrocar || enviando} onClick={() => setConfirmando(o)}>
                  {o.acao.rotulo}
                </Botao>
              )}
            </li>
          ))}
        </ul>

        {dados.podeTrocar ? null : (
          <p className="text-[12px] text-texto-fraco">
            Seu papel não altera o plano — peça a quem tem o escopo config:empresa.
          </p>
        )}
      </section>

      <Confirmar
        aberto={confirmando !== null}
        titulo={`Descer para ${confirmando?.nome ?? ""}?`}
        texto={
          <span>
            A troca vale a partir de{" "}
            <strong>
              {confirmando?.acao.tipo === "agendada" ? confirmando.acao.quando : "a virada do ciclo"}
            </strong>
            . Até lá você continua com tudo o que tem hoje — o mês corrente já foi pago.
            {confirmando?.avisos.length ? ` ${confirmando.avisos.join(" ")}` : ""}
          </span>
        }
        rotuloConfirmar="Agendar a troca"
        aoConfirmar={() => confirmando && trocar(confirmando.id)}
        aoCancelar={() => setConfirmando(null)}
        ocupado={enviando}
      />
    </div>
  );
}
