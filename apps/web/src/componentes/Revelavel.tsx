"use client";

import { createContext, useContext, useId, useState, type ReactNode } from "react";

import { Botao, Icone, type NomeDeIcone } from "@mensvra/ui";

/**
 * REVELÁVEL — um painel que nasce fechado e abre por um botão que mora em
 * OUTRO lugar da tela.
 *
 * O CASO: toda lista do painel (agentes, fluxos, filas, contatos, canais,
 * integrações, respostas) tinha o formulário de criação escrito por extenso no
 * fim da página. Funciona, mas custa duas coisas: a ação primária não existe
 * no cabeçalho, onde se procura, e a lista termina sempre num formulário que
 * ninguém está preenchendo.
 *
 * POR QUE CONTEXTO E NÃO UM `<details>`. O gatilho precisa ficar no cabeçalho
 * (à direita do título) e o painel, abaixo dele — são vizinhos no layout, não
 * pai e filho no DOM. `<details>` exigiria que o formulário fosse filho do
 * botão. O contexto deixa o gatilho e o painel irmãos, cada um onde a página
 * quer, dividindo um estado só.
 *
 * POR QUE NÃO UM MODAL. O formulário de criação se lê junto com a lista — "já
 * existe uma fila Televendas?" — e um modal tapa justamente a lista. O painel
 * em linha empurra a lista para baixo e some quando fecha, que é o suficiente.
 *
 * `abertoInicialmente` é para a LISTA VAZIA: no primeiro dia a tela convida a
 * criar o primeiro registro sem exigir um clique para descobrir como; depois
 * disso o painel fechado deixa a lista ser o assunto.
 *
 * Server components podem envolver tudo isto: o `Revelavel` é de cliente, mas
 * os filhos (o cabeçalho de servidor, o formulário) entram como `children` e
 * renderizam onde foram escritos.
 */

interface EstadoRevelavel {
  readonly aberto: boolean;
  readonly alternar: () => void;
  readonly fechar: () => void;
  readonly id: string;
}

const Contexto = createContext<EstadoRevelavel | null>(null);

function usarRevelavel(onde: string): EstadoRevelavel {
  const ctx = useContext(Contexto);
  if (!ctx) {
    throw new Error(`${onde} precisa estar dentro de <Revelavel>.`);
  }
  return ctx;
}

export function Revelavel({
  abertoInicialmente = false,
  children,
}: {
  readonly abertoInicialmente?: boolean;
  readonly children: ReactNode;
}) {
  const [aberto, setAberto] = useState(abertoInicialmente);
  const id = useId();

  return (
    <Contexto.Provider
      value={{
        aberto,
        id,
        alternar: () => setAberto((a) => !a),
        fechar: () => setAberto(false),
      }}
    >
      {children}
    </Contexto.Provider>
  );
}

/**
 * O botão que abre e fecha. Primário quando fechado (é a ação da tela); comum
 * quando aberto (agora a ação primária é o "Salvar" dentro do painel, e dois
 * botões azuis na mesma tela disputariam o clique).
 */
export function GatilhoRevelavel({
  children,
  icone = "mais",
}: {
  readonly children: ReactNode;
  readonly icone?: NomeDeIcone;
}) {
  const { aberto, alternar, id } = usarRevelavel("GatilhoRevelavel");
  return (
    <Botao
      variante={aberto ? "padrao" : "primario"}
      icone={aberto ? "fechar" : icone}
      onClick={alternar}
      aria-expanded={aberto}
      aria-controls={id}
    >
      {children}
    </Botao>
  );
}

/**
 * O painel. Não monta o conteúdo fechado — o formulário de dentro costuma ter
 * estado de `useActionState`, e montá-lo escondido gastaria hidratação em algo
 * que a maioria das visitas não abre.
 */
export function PainelRevelavel({
  titulo,
  descricao,
  children,
}: {
  readonly titulo: string;
  readonly descricao?: string;
  readonly children: ReactNode;
}) {
  const { aberto, fechar, id } = usarRevelavel("PainelRevelavel");
  if (!aberto) return null;

  return (
    <section
      id={id}
      aria-label={titulo}
      className="flex flex-col gap-3 rounded-2 border border-borda-glow bg-superficie p-4 shadow-glow"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[14px] font-bold tracking-[-0.02em] text-texto">
            {titulo}
          </h2>
          {descricao ? (
            <p className="mt-0.5 text-[12px] leading-snug text-texto-suave">{descricao}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={fechar}
          aria-label="Fechar"
          title="Fechar"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-2 text-[14px] text-texto-fraco transition-colors hover:bg-superficie-2 hover:text-texto"
        >
          <Icone nome="fechar" aria-hidden />
        </button>
      </div>
      {children}
    </section>
  );
}
