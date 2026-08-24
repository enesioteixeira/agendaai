"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { podePublicar, type GrafoDeFluxo } from "@mensvra/core/fluxo";
import { Badge, Botao } from "@mensvra/ui";

import { EditorDeFluxo } from "./canvas/EditorDeFluxo";
import { publicarVersaoAction, salvarGrafoAction } from "./actions";

/**
 * A tela do editor: cabeçalho com o estado da versão, e o canvas embaixo.
 *
 * O botão de publicar consulta o MESMO validador que desenha a faixa vermelha —
 * não há segunda opinião sobre o que é publicável. Ele nasce desabilitado quando
 * há erro, e o motivo já está escrito na faixa, então o botão não precisa
 * explicar nada: ele só não convida ao clique que falharia.
 *
 * SALVAR É EXPLÍCITO, e não automático. O canvas muda a cada pixel de arraste;
 * gravar a cada mudança transformaria alinhar um nó em dezenas de transações. E
 * autosave num editor com botão de PUBLICAR ao lado confunde o que já valeu:
 * aqui, rascunho salvo é escolha, e publicado é compromisso.
 *
 * O aviso de "não salvo" existe porque, sem ele, salvar explícito vira perda de
 * trabalho na primeira vez que alguém fecha a aba.
 */
export function TelaDoEditor({
  versaoId,
  grafoInicial,
  nome,
  numero,
  status,
}: {
  readonly versaoId: string;
  readonly grafoInicial: GrafoDeFluxo;
  readonly nome: string;
  readonly numero: number;
  readonly status: "rascunho" | "publicada" | "arquivada";
}) {
  const [grafo, setGrafo] = useState(grafoInicial);
  const [sujo, setSujo] = useState(false);
  const [aviso, setAviso] = useState<{ tom: "ok" | "erro"; texto: string } | null>(null);
  const [gravando, iniciarGravacao] = useTransition();
  const router = useRouter();

  const bloqueado = status !== "rascunho";
  const publicavel = podePublicar(grafo);

  const aoMudar = (g: GrafoDeFluxo) => {
    setGrafo(g);
    // O primeiro `aoMudar` chega da montagem do canvas, com o mesmo grafo que
    // entrou — marcar sujo ali faria a tela nascer dizendo que há alterações
    // não salvas antes de alguém tocar em nada.
    setSujo(JSON.stringify(g) !== JSON.stringify(grafoInicial));
    setAviso(null);
  };

  const salvar = () =>
    iniciarGravacao(async () => {
      const r = await salvarGrafoAction({ versaoId, grafo });
      if (r.erro) return setAviso({ tom: "erro", texto: r.erro });
      setSujo(false);
      setAviso({ tom: "ok", texto: "Rascunho salvo." });
    });

  const publicar = () =>
    iniciarGravacao(async () => {
      const r = await publicarVersaoAction({ versaoId, grafo });
      if (r.erro) {
        return setAviso({
          tom: "erro",
          // Os problemas já estão desenhados na faixa embaixo do canvas; aqui
          // basta o primeiro, para o clique não parecer ter sido ignorado.
          texto: r.problemas?.[0] ?? r.erro,
        });
      }
      setSujo(false);
      // A publicação cria o rascunho seguinte; recarregar traz a versão nova em
      // vez de deixar a tela editando uma versão que agora está congelada.
      router.refresh();
    });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-borda bg-superficie px-4 py-2.5">
        <div className="min-w-0">
          <h1 className="truncate font-display text-[16px] font-bold tracking-[-0.02em] text-texto">
            {nome}
          </h1>
          <p className="text-[11px] text-texto-fraco">
            {grafo.nos.length} nós · {grafo.arestas.length} conexões
          </p>
        </div>

        {status === "publicada" ? (
          <Badge tom="sucesso">v{numero} no ar</Badge>
        ) : (
          <Badge tom="atencao">v{numero} rascunho</Badge>
        )}

        {aviso ? (
          <span
            role={aviso.tom === "erro" ? "alert" : "status"}
            className={
              aviso.tom === "erro"
                ? "text-[11.5px] text-perigo"
                : "text-[11.5px] text-sucesso"
            }
          >
            {aviso.texto}
          </span>
        ) : sujo ? (
          <span className="text-[11.5px] text-texto-fraco">alterações não salvas</span>
        ) : null}

        <div className="ml-auto flex items-center gap-2">
          <Botao onClick={salvar} disabled={bloqueado || !sujo || gravando}>
            {gravando ? "Salvando…" : "Salvar rascunho"}
          </Botao>
          <Botao
            variante="primario"
            onClick={publicar}
            disabled={bloqueado || !publicavel || gravando}
            title={
              publicavel
                ? "Congela esta versão e abre a próxima em rascunho"
                : "Corrija os erros apontados abaixo do canvas"
            }
          >
            Publicar v{numero}
          </Botao>
        </div>
      </header>

      <EditorDeFluxo
        grafoInicial={grafoInicial}
        aoMudar={aoMudar}
        somenteLeitura={bloqueado}
      />
    </div>
  );
}
