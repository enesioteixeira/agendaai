"use client";

import { useState } from "react";

import { AbasInternas, Badge, Botao, formatarDataHora } from "@mensvra/ui";

import { Desempenho, MEDIDAS_DE_EXEMPLO } from "./Desempenho";
import { Playground } from "./Playground";
import { AbaCerebro, AbaLimites, AbaPersona, type RascunhoDoAgente } from "./abas";

/**
 * O ESTÚDIO DE UM AGENTE — cinco abas sobre a mesma versão.
 *
 * O QUE ISTO SUBSTITUI: um `<textarea>` de persona e um `<select>` de provedor
 * numa lista. Tudo o mais que o doc 12 §5.2 especifica — ferramentas, bases,
 * horário, handoff, teto, modo PII — estava no desenho e não estava na tela.
 *
 * A CABEÇA DA PÁGINA CARREGA O ESTADO DA VERSÃO, sempre visível, porque é a
 * informação que muda o significado de tudo abaixo dela: num rascunho, editar é
 * seguro; numa publicada, não há o que editar. Deixar isso só na aba ativa faria
 * a pessoa descobrir que estava mexendo na versão errada ao tentar salvar.
 *
 * PUBLICAR É CONGELAR — a mesma regra do construtor de fluxo, pela mesma razão:
 * quem já está conversando termina com a persona com que começou.
 */

export interface VersaoDoEstudio {
  readonly id: string;
  readonly numero: number;
  readonly status: "rascunho" | "publicada" | "arquivada";
  readonly publicadaEm?: Date | null;
}

export function Estudio({
  nome,
  versao,
  rascunhoInicial,
  temCatalogo = false,
  temErp = false,
}: {
  /**
   * Só reserva: o cabeçalho mostra `rascunho.nome`, que é o que a aba Persona
   * edita — renomear o agente precisa aparecer em cima na hora. E havia um
   * bug aqui: a página de servidor lia `RASCUNHO_DE_EXEMPLO.nome` de um módulo
   * `"use client"`, e, atravessando a fronteira, o export vira referência de
   * cliente — a propriedade chegava `undefined` e o cabeçalho nascia sem nome.
   * O objeto passado inteiro como `rascunhoInicial` funciona porque é resolvido
   * no cliente; a propriedade lida no servidor, não.
   */
  readonly nome?: string;
  readonly versao: VersaoDoEstudio;
  readonly rascunhoInicial: RascunhoDoAgente;
  readonly temCatalogo?: boolean;
  readonly temErp?: boolean;
}) {
  const [rascunho, setRascunho] = useState(rascunhoInicial);
  const [sujo, setSujo] = useState(false);
  const bloqueado = versao.status !== "rascunho";

  const mudar = (r: RascunhoDoAgente) => {
    if (bloqueado) return;
    setRascunho(r);
    setSujo(true);
  };

  // O agente só faz sentido publicado se souber quem é. Persona curta demais é
  // o único bloqueio real: o resto tem padrão utilizável.
  const podePublicar = rascunho.persona.trim().length >= 20 && rascunho.nome.trim().length >= 2;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-borda bg-superficie px-4 py-2.5">
        <div className="min-w-0">
          <h1 className="truncate font-display text-[16px] font-bold tracking-[-0.02em] text-texto">
            {rascunho.nome.trim() || nome || "Agente sem nome"}
          </h1>
          <p className="text-[11px] text-texto-fraco">
            v{versao.numero}
            {versao.publicadaEm ? ` · publicada em ${formatarDataHora(versao.publicadaEm)}` : ""}
          </p>
        </div>

        {versao.status === "publicada" ? (
          <Badge tom="sucesso">no ar</Badge>
        ) : (
          <Badge tom="atencao">rascunho</Badge>
        )}
        {sujo ? <span className="text-[11px] text-texto-fraco">alterações não salvas</span> : null}

        <div className="ml-auto flex items-center gap-2">
          <Botao disabled={bloqueado || !sujo}>Salvar rascunho</Botao>
          <Botao variante="primario" disabled={bloqueado || !podePublicar}>
            Publicar v{versao.numero}
          </Botao>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 barra-fina">
        <AbasInternas
          abas={[
            {
              id: "persona",
              titulo: "Persona",
              icone: "conversa",
              render: () => (
                <AbaPersona rascunho={rascunho} aoMudar={mudar} bloqueado={bloqueado} />
              ),
            },
            {
              id: "cerebro",
              titulo: "Cérebro",
              icone: "agente",
              // O contador diz de relance se o agente tem com o que trabalhar.
              // Um agente com zero ferramentas conversa e não resolve — e essa é
              // a causa mais comum de "a IA não serviu para nada".
              contador: rascunho.toolsHabilitadas.length,
              render: () => (
                <AbaCerebro
                  rascunho={rascunho}
                  aoMudar={mudar}
                  temCatalogo={temCatalogo}
                  temErp={temErp}
                />
              ),
            },
            {
              id: "limites",
              titulo: "Limites",
              icone: "escudo",
              render: () => <AbaLimites rascunho={rascunho} aoMudar={mudar} />,
            },
            {
              id: "playground",
              titulo: "Playground",
              icone: "pizza",
              render: () => <Playground rascunho={rascunho} />,
            },
            {
              id: "desempenho",
              titulo: "Desempenho",
              icone: "painel",
              render: () => <Desempenho medidas={MEDIDAS_DE_EXEMPLO} />,
            },
          ]}
        />
      </div>
    </div>
  );
}

/** O agente novo, com os padrões que já valem a pena publicar. */
export const RASCUNHO_DE_EXEMPLO: RascunhoDoAgente = {
  nome: "Vendas — WhatsApp",
  persona:
    "Você é do time de vendas de uma distribuidora de alimentos e atende comerciantes que compram para revender.\n\nFale de forma simples e direta, sem formalidade excessiva. Trate por você.\n\nConsulte sempre o catálogo antes de falar preço ou disponibilidade — nunca invente um valor. Quando o cliente fechar, monte o pedido e peça confirmação antes de gerar a cobrança.\n\nSe o cliente pedir desconto acima da tabela, reclamar de entrega, ou pedir para falar com alguém, transfira para um atendente.",
  provedor: "anthropic",
  modelo: "claude-sonnet-5",
  toolsHabilitadas: ["buscarConhecimento", "chamarHumano", "buscarCatalogo", "detalheItem"],
  basesVinculadas: [],
  maxFalhas: 2,
  tetoTokensMes: 0,
  modoPii: "mascarar",
  filaDeHandoff: "",
  gatilhosDeHandoff: ["atendente", "humano", "reclamação", "gerente"],
};
