"use client";

import type { ReactNode } from "react";
import { useId } from "react";

import { cn } from "@mensvra/ui";

/**
 * OS CAMPOS DE FORMULÁRIO — escritos do zero, para este produto.
 *
 * O `packages/ui` não trouxe o módulo de formulário do ERP (a decisão e o motivo
 * estão no cabeçalho de `packages/ui/src/index.ts`: ele depende de campos
 * fiscais que este produto não tem). Enquanto o chassi não ganha o dele, os
 * campos vivem aqui — subiram de `modules/fluxos` para cá quando o estúdio de
 * agentes virou o segundo consumidor, que é quando um componente deixa de ser
 * detalhe de uma tela e passa a ser vocabulário do app.
 *
 * TRÊS COISAS QUE TODO CAMPO DAQUI FAZ, e que os `<input className="…">` soltos
 * espalhados pelo app não faziam:
 *   · o `<label>` é ligado ao controle por `id` gerado, então clicar no rótulo
 *     foca o campo e o leitor de tela anuncia os dois juntos;
 *   · a dica fica em `aria-describedby`, e não solta como parágrafo vizinho;
 *   · o erro tem `role="alert"` e marca `aria-invalid` no controle.
 */

function Envolucro({
  id,
  rotulo,
  dica,
  erro,
  children,
}: {
  readonly id: string;
  readonly rotulo: string;
  readonly dica?: string;
  readonly erro?: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-[11px] font-medium text-texto-suave">
        {rotulo}
      </label>
      {children}
      {dica && !erro ? (
        <p id={`${id}-dica`} className="text-[10.5px] leading-snug text-texto-fraco">
          {dica}
        </p>
      ) : null}
      {erro ? (
        <p id={`${id}-erro`} role="alert" className="text-[10.5px] text-perigo">
          {erro}
        </p>
      ) : null}
    </div>
  );
}

const CONTROLE =
  "w-full rounded-2 border border-borda bg-superficie-2 px-2 py-1.5 text-[12.5px] text-texto outline-none transition-colors placeholder:text-texto-fraco focus:border-acento aria-[invalid=true]:border-perigo";

export function CampoTexto({
  rotulo,
  valor,
  aoMudar,
  dica,
  erro,
  mono = false,
  placeholder,
}: {
  readonly rotulo: string;
  readonly valor: string;
  readonly aoMudar: (v: string) => void;
  readonly dica?: string;
  readonly erro?: string;
  readonly mono?: boolean;
  readonly placeholder?: string;
}) {
  const id = useId();
  return (
    <Envolucro id={id} rotulo={rotulo} dica={dica} erro={erro}>
      <input
        id={id}
        value={valor}
        placeholder={placeholder}
        onChange={(e) => aoMudar(e.target.value)}
        aria-invalid={Boolean(erro)}
        aria-describedby={erro ? `${id}-erro` : dica ? `${id}-dica` : undefined}
        className={cn(CONTROLE, mono && "font-dado text-[11.5px]")}
      />
    </Envolucro>
  );
}

/**
 * O campo de PROSA — o texto que o cliente vai ler, em serifa.
 *
 * A serifa aqui não é enfeite: ela é o mesmo sinal que o editor de persona usa,
 * e no produto inteiro significa "isto é escrita de uma pessoa para outra, não
 * configuração". Quem vê o campo sabe, antes de ler o rótulo, que o que digitar
 * ali sai numa conversa.
 */
export function CampoProsa({
  rotulo,
  valor,
  aoMudar,
  dica,
  erro,
  linhas = 4,
  placeholder,
}: {
  readonly rotulo: string;
  readonly valor: string;
  readonly aoMudar: (v: string) => void;
  readonly dica?: string;
  readonly erro?: string;
  readonly linhas?: number;
  readonly placeholder?: string;
}) {
  const id = useId();
  return (
    <Envolucro id={id} rotulo={rotulo} dica={dica} erro={erro}>
      <textarea
        id={id}
        rows={linhas}
        value={valor}
        placeholder={placeholder}
        onChange={(e) => aoMudar(e.target.value)}
        aria-invalid={Boolean(erro)}
        aria-describedby={erro ? `${id}-erro` : dica ? `${id}-dica` : undefined}
        className={cn(CONTROLE, "resize-y font-prosa text-[13px] leading-snug")}
      />
    </Envolucro>
  );
}

export function CampoSelecao<T extends string>({
  rotulo,
  valor,
  opcoes,
  aoMudar,
  dica,
}: {
  readonly rotulo: string;
  readonly valor: T;
  readonly opcoes: readonly { readonly valor: T; readonly rotulo: string }[];
  readonly aoMudar: (v: T) => void;
  readonly dica?: string;
}) {
  const id = useId();
  return (
    <Envolucro id={id} rotulo={rotulo} dica={dica}>
      <select
        id={id}
        value={valor}
        onChange={(e) => aoMudar(e.target.value as T)}
        aria-describedby={dica ? `${id}-dica` : undefined}
        className={cn(CONTROLE, "cursor-pointer")}
      >
        {opcoes.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.rotulo}
          </option>
        ))}
      </select>
    </Envolucro>
  );
}

export function CampoNumero({
  rotulo,
  valor,
  aoMudar,
  min,
  max,
  dica,
}: {
  readonly rotulo: string;
  readonly valor: number;
  readonly aoMudar: (v: number) => void;
  readonly min?: number;
  readonly max?: number;
  readonly dica?: string;
}) {
  const id = useId();
  return (
    <Envolucro id={id} rotulo={rotulo} dica={dica}>
      <input
        id={id}
        type="number"
        value={valor}
        min={min}
        max={max}
        onChange={(e) => {
          const n = Number(e.target.value);
          // Campo numérico vazio devolve NaN, e NaN gravado no config vira
          // `null` no JSON e explode na validação com uma mensagem que não
          // ajuda ninguém. Vazio simplesmente não muda nada.
          if (!Number.isNaN(n)) aoMudar(n);
        }}
        aria-describedby={dica ? `${id}-dica` : undefined}
        className={cn(CONTROLE, "font-dado tabular-nums")}
      />
    </Envolucro>
  );
}

export function CampoInterruptor({
  rotulo,
  valor,
  aoMudar,
  dica,
}: {
  readonly rotulo: string;
  readonly valor: boolean;
  readonly aoMudar: (v: boolean) => void;
  readonly dica?: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex cursor-pointer items-center gap-2 text-[12px] text-texto-suave">
        <input
          id={id}
          type="checkbox"
          checked={valor}
          onChange={(e) => aoMudar(e.target.checked)}
          className="h-3.5 w-3.5 accent-[var(--acento)]"
        />
        {rotulo}
      </label>
      {dica ? <p className="pl-5.5 text-[10.5px] leading-snug text-texto-fraco">{dica}</p> : null}
    </div>
  );
}
