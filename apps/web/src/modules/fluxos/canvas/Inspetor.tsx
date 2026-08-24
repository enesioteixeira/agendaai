"use client";

import {
  EXPLICACAO_DO_TIPO,
  ICONE_DO_TIPO,
  VAR_DA_FAMILIA,
  type DadosDoNo,
} from "./tipos";
import {
  FAMILIA_DO_NO,
  ROTULO_DE_TIPO,
  VARIAVEIS_DE_SISTEMA,
  type ConfigDoNo,
  type GrafoDeFluxo,
  type ProblemaDeFluxo,
} from "@mensvra/core/fluxo";
import { Icone } from "@mensvra/ui";

import { CampoInterruptor, CampoNumero, CampoProsa, CampoSelecao, CampoTexto } from "@/componentes/campos";

/**
 * O INSPETOR — o que este nó faz, editável.
 *
 * Um painel por vez, do nó selecionado. A alternativa que se vê em muitos
 * construtores — abrir a configuração num modal por cima do canvas — esconde
 * justamente o contexto de que se precisa para configurar: quais nós vêm antes,
 * que variáveis já foram coletadas, para onde as saídas vão.
 *
 * AS VARIÁVEIS DISPONÍVEIS FICAM À VISTA, e não numa documentação. Quem escreve
 * "Olá {{" precisa saber, naquele segundo, o que existe para interpolar. É a
 * diferença entre o campo funcionar de primeira e o validador reclamar depois.
 */

export function Inspetor({
  no,
  grafo,
  problemas,
  aoAlterar,
  aoRemover,
}: {
  readonly no: DadosDoNo | null;
  readonly grafo: GrafoDeFluxo;
  readonly problemas: readonly ProblemaDeFluxo[];
  readonly aoAlterar: (chave: string, config: ConfigDoNo) => void;
  readonly aoRemover: (chave: string) => void;
}) {
  if (!no) {
    return (
      <aside className="hidden w-[266px] shrink-0 flex-col gap-3 border-l border-borda bg-superficie p-4 lg:flex">
        <h2 className="font-display text-[13px] font-bold text-texto">Nada selecionado</h2>
        <p className="text-[11.5px] leading-relaxed text-texto-fraco">
          Clique num nó do canvas para editar o que ele faz. Arraste uma peça da coluna da
          esquerda para acrescentar um nó novo.
        </p>
        <div className="mt-2 rounded-2 border border-borda bg-superficie-2 p-3">
          <h3 className="mb-1.5 font-display text-[9.5px] font-bold uppercase tracking-[0.1em] text-latao">
            A cor diz a substância
          </h3>
          <ul className="flex flex-col gap-1 text-[11px] text-texto-suave">
            {(
              [
                ["deterministico", "o que você mandou fazer"],
                ["ia", "onde a IA decide"],
                ["humano", "onde entra gente"],
                ["dinheiro", "onde o dinheiro se move"],
              ] as const
            ).map(([f, texto]) => (
              <li key={f} className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="h-2.5 w-2.5 shrink-0 rounded-cheio"
                  style={{ background: VAR_DA_FAMILIA[f] }}
                />
                {texto}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    );
  }

  const familia = FAMILIA_DO_NO[no.config.tipo];
  const cor = VAR_DA_FAMILIA[familia];
  const meus = problemas.filter((p) => p.chaveDoNo === no.chave);
  const trocar = (c: ConfigDoNo) => aoAlterar(no.chave, c);

  return (
    <aside
      // COLUNA a partir de `lg`; FOLHA INFERIOR abaixo disso.
      //
      // A coluna de 266px ao lado do canvas só faz sentido quando sobra
      // largura: num tablet ela espremia o desenho a um terço da tela, e
      // editar um nó custava enxergar o fluxo. Como folha, o canvas continua
      // inteiro atrás e a edição ocupa a metade de baixo — que é onde o polegar
      // já está.
      className={
        "flex flex-col overflow-y-auto border-borda bg-superficie barra-fina " +
        "max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:max-h-[58%] max-lg:border-t max-lg:shadow-3 " +
        "lg:w-[266px] lg:shrink-0 lg:border-l"
      }
    >
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-borda bg-superficie px-4 py-3">
        <Icone nome={ICONE_DO_TIPO[no.config.tipo]} style={{ color: cor }} className="text-[15px]" aria-hidden />
        <h2 className="font-display text-[14px] font-bold tracking-[-0.01em] text-texto">
          {ROTULO_DE_TIPO[no.config.tipo]}
        </h2>
        {no.config.tipo !== "inicio" ? (
          <button
            type="button"
            onClick={() => aoRemover(no.chave)}
            className="ml-auto rounded-2 px-1.5 py-1 text-[11px] text-texto-fraco transition-colors hover:bg-perigo-fraco hover:text-perigo"
          >
            Excluir
          </button>
        ) : null}
      </header>

      <div className="flex flex-col gap-3 px-4 py-3">
        <p className="text-[11px] leading-snug text-texto-fraco">
          {EXPLICACAO_DO_TIPO[no.config.tipo]}
        </p>

        {meus.length > 0 ? (
          <ul className="flex flex-col gap-1 rounded-2 border border-perigo/40 bg-perigo-fraco p-2">
            {meus.map((p, i) => (
              <li key={i} className="text-[11px] leading-snug text-texto">
                {p.mensagem}
              </li>
            ))}
          </ul>
        ) : null}

        <Formulario config={no.config} aoMudar={trocar} />

        <VariaveisDisponiveis grafo={grafo} />
      </div>
    </aside>
  );
}

function Formulario({
  config,
  aoMudar,
}: {
  readonly config: ConfigDoNo;
  readonly aoMudar: (c: ConfigDoNo) => void;
}) {
  switch (config.tipo) {
    case "inicio":
      return (
        <>
          <CampoTexto
            rotulo="Palavras que disparam"
            valor={config.palavrasChave.join(", ")}
            aoMudar={(v) =>
              aoMudar({
                ...config,
                palavrasChave: v.split(",").map((s) => s.trim()).filter(Boolean),
              })
            }
            dica="Separadas por vírgula. Vazio = qualquer mensagem inicia este fluxo."
            placeholder="orçamento, preço, catálogo"
          />
          <CampoInterruptor
            rotulo="Só fora do expediente"
            valor={config.soForaDoHorario}
            aoMudar={(v) => aoMudar({ ...config, soForaDoHorario: v })}
            dica="Dentro do horário, a conversa vai direto para a fila humana."
          />
        </>
      );

    case "mensagem":
      return (
        <CampoProsa
          rotulo="O que o cliente lê"
          valor={config.texto}
          aoMudar={(v) => aoMudar({ ...config, texto: v })}
          dica="Use {{variavel}} para inserir algo que já foi coletado."
        />
      );

    case "pergunta":
      return (
        <>
          <CampoProsa
            rotulo="A pergunta"
            valor={config.texto}
            aoMudar={(v) => aoMudar({ ...config, texto: v })}
            linhas={3}
          />
          <CampoTexto
            rotulo="Guarda a resposta em"
            valor={config.variavel}
            aoMudar={(v) => aoMudar({ ...config, variavel: v })}
            mono
            dica="Minúsculas e _ , começando por letra. É o nome que você usa em {{ }}."
          />
          <CampoSelecao
            rotulo="Formato esperado"
            valor={config.validacao}
            opcoes={[
              { valor: "texto_livre", rotulo: "Qualquer texto" },
              { valor: "numero", rotulo: "Número" },
              { valor: "telefone", rotulo: "Telefone" },
              { valor: "email", rotulo: "E-mail" },
              { valor: "data", rotulo: "Data" },
            ]}
            aoMudar={(v) => aoMudar({ ...config, validacao: v })}
          />
          <CampoNumero
            rotulo="Tentativas antes de desistir"
            valor={config.maxTentativas}
            min={1}
            max={5}
            aoMudar={(v) => aoMudar({ ...config, maxTentativas: v })}
            dica="Estourando, a conversa vai para a fila humana — nunca fica presa."
          />
        </>
      );

    case "condicao":
      return (
        <p className="rounded-2 border border-borda bg-superficie-2 p-2.5 text-[11.5px] leading-snug text-texto-suave">
          Este nó não tem configuração própria. Quem decide são as{" "}
          <strong className="font-semibold text-texto">setas que saem dele</strong> — clique numa
          seta no canvas para escrever a condição.
        </p>
      );

    case "acao":
      return (
        <CampoSelecao
          rotulo="O que fazer"
          valor={config.acao}
          opcoes={[
            { valor: "marcar_etiqueta", rotulo: "Marcar uma etiqueta" },
            { valor: "salvar_variavel", rotulo: "Gravar uma variável" },
            { valor: "webhook_tenant", rotulo: "Chamar um webhook" },
          ]}
          aoMudar={(v) => aoMudar({ ...config, acao: v })}
        />
      );

    case "agente":
      return config.origem === "inline" ? (
        <>
          <CampoTexto
            rotulo="Como chamar este agente"
            valor={config.rotulo}
            aoMudar={(v) => aoMudar({ ...config, rotulo: v })}
            dica="Só para você se achar no canvas — o cliente nunca vê."
          />
          <CampoProsa
            rotulo="Persona"
            valor={config.persona}
            aoMudar={(v) => aoMudar({ ...config, persona: v })}
            linhas={7}
            dica="Quem ele é e como fala. Entra no turno dentro da moldura anti-injeção."
          />
          <CampoSelecao
            rotulo="Provedor"
            valor={config.provedor}
            opcoes={[
              { valor: "anthropic", rotulo: "Anthropic (Claude)" },
              { valor: "gemini", rotulo: "Google Gemini" },
              { valor: "openai", rotulo: "OpenAI" },
              { valor: "grok", rotulo: "xAI (Grok)" },
            ]}
            aoMudar={(v) => aoMudar({ ...config, provedor: v })}
          />
          <CampoNumero
            rotulo="Falhas antes de chamar gente"
            valor={config.maxFalhas}
            min={1}
            max={5}
            aoMudar={(v) => aoMudar({ ...config, maxFalhas: v })}
          />
          <p className="rounded-2 border border-borda bg-superficie-2 p-2.5 text-[11px] leading-snug text-texto-fraco">
            Este agente vale <strong className="text-texto-suave">só para este nó</strong>. Para
            reaproveitá-lo em outros fluxos, publique-o no Estúdio e use a peça de agente
            publicado.
          </p>
        </>
      ) : (
        <CampoTexto
          rotulo="Agente publicado"
          valor={config.agenteId}
          aoMudar={(v) => aoMudar({ ...config, agenteId: v })}
          mono
        />
      );

    case "humano":
      return (
        <CampoTexto
          rotulo="Motivo da transferência"
          valor={config.motivo ?? ""}
          aoMudar={(v) => aoMudar({ ...config, motivo: v || undefined })}
          dica="Aparece para o atendente que receber a conversa."
        />
      );

    case "cobrar":
      return (
        <>
          <CampoTexto
            rotulo="Descrição da cobrança"
            valor={config.descricao}
            aoMudar={(v) => aoMudar({ ...config, descricao: v })}
          />
          <CampoNumero
            rotulo="Valor em centavos"
            valor={config.valorCentavos ?? 0}
            min={0}
            aoMudar={(v) => aoMudar({ ...config, valorCentavos: v, valorDe: undefined })}
            dica="Em centavos, sempre inteiro. 19,90 se escreve 1990."
          />
          <CampoTexto
            rotulo="…ou a variável que carrega o valor"
            valor={config.valorDe ?? ""}
            aoMudar={(v) =>
              aoMudar({ ...config, valorDe: v || undefined, valorCentavos: v ? undefined : 0 })
            }
            mono
            dica="Preenchendo aqui, o valor fixo acima é ignorado."
          />
        </>
      );

    case "fim":
      return (
        <CampoProsa
          rotulo="Despedida"
          valor={config.mensagemDespedida ?? ""}
          aoMudar={(v) => aoMudar({ ...config, mensagemDespedida: v || undefined })}
          dica="Opcional. Vazio encerra sem dizer nada."
        />
      );

    default:
      return null;
  }
}

/**
 * O QUE EXISTE PARA INTERPOLAR, listado onde se digita.
 *
 * Sistema primeiro (existem desde o primeiro nó), depois as coletadas pelo
 * próprio fluxo. A ordem importa: as de sistema são as que ninguém adivinha
 * sozinho, e são justamente as que não aparecem em nenhum outro lugar da tela.
 */
function VariaveisDisponiveis({ grafo }: { readonly grafo: GrafoDeFluxo }) {
  const coletadas = new Set<string>();
  for (const n of grafo.nos) {
    if (n.config.tipo === "pergunta") coletadas.add(n.config.variavel);
    if (n.config.tipo === "acao" && n.config.acao === "salvar_variavel") {
      const v = n.config.parametros["variavel"];
      if (v) coletadas.add(v);
    }
  }

  return (
    <details className="rounded-2 border border-borda bg-superficie-2">
      <summary className="cursor-pointer list-none px-2.5 py-2 text-[11px] font-medium text-texto-suave">
        Variáveis que você pode usar
      </summary>
      <div className="flex flex-col gap-2 px-2.5 pb-2.5">
        <Grupo titulo="do sistema" itens={[...VARIAVEIS_DE_SISTEMA]} />
        <Grupo
          titulo="coletadas neste fluxo"
          itens={[...coletadas].sort()}
          vazio="Nenhuma ainda — acrescente um nó Pergunta."
        />
      </div>
    </details>
  );
}

function Grupo({
  titulo,
  itens,
  vazio,
}: {
  readonly titulo: string;
  readonly itens: readonly string[];
  readonly vazio?: string;
}) {
  return (
    <div>
      <p className="mb-1 text-[9.5px] uppercase tracking-[0.08em] text-texto-fraco">{titulo}</p>
      {itens.length === 0 ? (
        <p className="text-[10.5px] text-texto-fraco">{vazio}</p>
      ) : (
        <ul className="flex flex-wrap gap-1">
          {itens.map((v) => (
            <li
              key={v}
              className="rounded-1 bg-superficie-3 px-1.5 py-0.5 font-dado text-[10px] text-texto-suave"
            >
              {`{{${v}}}`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
