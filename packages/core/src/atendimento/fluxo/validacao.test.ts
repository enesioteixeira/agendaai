import { describe, expect, it } from "vitest";

import type { ArestaDeFluxo, GrafoDeFluxo, NoDeFluxo } from "./schemas";
import { podePublicar, validarGrafo } from "./validacao";

// ────────────────────────────────────────────────────────────────── auxiliares

function no(chave: string, config: NoDeFluxo["config"], x = 0, y = 0): NoDeFluxo {
  return { chave, config, x, y };
}

function aresta(de: string, para: string, extra: Partial<ArestaDeFluxo> = {}): ArestaDeFluxo {
  return { de, para, ordem: 0, ehPadrao: true, logica: "e", condicoes: [], ...extra };
}

const INICIO = no("i", { tipo: "inicio", canais: [], palavrasChave: [], soForaDoHorario: false });
const FIM = no("f", { tipo: "fim" });

function codigos(g: GrafoDeFluxo): string[] {
  return validarGrafo(g).map((p) => p.codigo);
}

// ─────────────────────────────────────────────────────────────────────── testes

describe("validarGrafo — a topologia", () => {
  it("aceita o menor fluxo que faz sentido: início → fim", () => {
    const g: GrafoDeFluxo = { nos: [INICIO, FIM], arestas: [aresta("i", "f")] };
    expect(validarGrafo(g)).toEqual([]);
    expect(podePublicar(g)).toBe(true);
  });

  it("recusa fluxo sem nó de início — não há por onde a conversa entrar", () => {
    const g: GrafoDeFluxo = { nos: [FIM], arestas: [] };
    expect(codigos(g)).toContain("sem_inicio");
    expect(podePublicar(g)).toBe(false);
  });

  it("recusa dois nós de início — a conversa não pode começar em dois lugares", () => {
    const g: GrafoDeFluxo = {
      nos: [INICIO, { ...INICIO, chave: "i2" }, FIM],
      arestas: [aresta("i", "f"), aresta("i2", "f")],
    };
    expect(codigos(g)).toContain("inicio_duplicado");
  });

  it("recusa aresta que aponta para nó inexistente", () => {
    const g: GrafoDeFluxo = { nos: [INICIO, FIM], arestas: [aresta("i", "fantasma")] };
    expect(codigos(g)).toContain("destino_inexistente");
  });

  it("recusa nó inalcançável a partir do início — código morto no ar", () => {
    const orfao = no("o", { tipo: "mensagem", texto: "ninguém me vê" });
    const g: GrafoDeFluxo = { nos: [INICIO, FIM, orfao], arestas: [aresta("i", "f")] };
    const p = validarGrafo(g);
    expect(p.map((x) => x.codigo)).toContain("no_inalcancavel");
    expect(p.find((x) => x.codigo === "no_inalcancavel")?.chaveDoNo).toBe("o");
  });

  it("recusa beco sem saída — nó que não é fim nem humano e não leva a lugar nenhum", () => {
    const msg = no("m", { tipo: "mensagem", texto: "e agora?" });
    const g: GrafoDeFluxo = { nos: [INICIO, msg], arestas: [aresta("i", "m")] };
    expect(codigos(g)).toContain("beco_sem_saida");
  });

  it("aceita `humano` como terminal: a conversa continua, só que com gente", () => {
    const h = no("h", { tipo: "humano" });
    const g: GrafoDeFluxo = { nos: [INICIO, h], arestas: [aresta("i", "h")] };
    expect(codigos(g)).not.toContain("beco_sem_saida");
  });
});

describe("validarGrafo — a saída padrão", () => {
  const perg = no("p", {
    tipo: "pergunta",
    texto: "Qual opção?",
    variavel: "opcao",
    opcoes: [],
    validacao: "texto_livre",
    maxTentativas: 2,
  });

  it("recusa saída condicional sem aresta padrão — a conversa ficaria sem saída", () => {
    const g: GrafoDeFluxo = {
      nos: [INICIO, perg, FIM],
      arestas: [
        aresta("i", "p"),
        aresta("p", "f", {
          ehPadrao: false,
          condicoes: [{ campo: "opcao", operador: "igual", valor: "1" }],
        }),
      ],
    };
    const p = validarGrafo(g);
    expect(p.map((x) => x.codigo)).toContain("sem_saida_padrao");
    expect(p.find((x) => x.codigo === "sem_saida_padrao")?.chaveDoNo).toBe("p");
  });

  it("aceita quando existe a aresta padrão ao lado da condicional", () => {
    const outro = no("o", { tipo: "fim" });
    const g: GrafoDeFluxo = {
      nos: [INICIO, perg, FIM, outro],
      arestas: [
        aresta("i", "p"),
        aresta("p", "f", {
          ordem: 0,
          ehPadrao: false,
          condicoes: [{ campo: "opcao", operador: "igual", valor: "1" }],
        }),
        aresta("p", "o", { ordem: 1, ehPadrao: true }),
      ],
    };
    expect(codigos(g)).not.toContain("sem_saida_padrao");
  });

  it("recusa duas arestas padrão no mesmo nó — qual delas venceria?", () => {
    const outro = no("o", { tipo: "fim" });
    const g: GrafoDeFluxo = {
      nos: [INICIO, perg, FIM, outro],
      arestas: [
        aresta("i", "p"),
        aresta("p", "f", { ordem: 0, ehPadrao: true }),
        aresta("p", "o", { ordem: 1, ehPadrao: true }),
      ],
    };
    expect(codigos(g)).toContain("padrao_duplicado");
  });
});

describe("validarGrafo — variáveis", () => {
  it("recusa variável interpolada que nenhum caminho coletou antes", () => {
    const msg = no("m", { tipo: "mensagem", texto: "Olá {{nome_do_cliente}}!" });
    const g: GrafoDeFluxo = { nos: [INICIO, msg, FIM], arestas: [aresta("i", "m"), aresta("m", "f")] };
    const p = validarGrafo(g);
    expect(p.map((x) => x.codigo)).toContain("variavel_nao_coletada");
    expect(p.find((x) => x.codigo === "variavel_nao_coletada")?.mensagem).toContain(
      "nome_do_cliente",
    );
  });

  it("aceita variável coletada por uma pergunta anterior", () => {
    const perg = no("p", {
      tipo: "pergunta",
      texto: "Seu nome?",
      variavel: "nome",
      opcoes: [],
      validacao: "texto_livre",
      maxTentativas: 2,
    });
    const msg = no("m", { tipo: "mensagem", texto: "Olá {{nome}}!" });
    const g: GrafoDeFluxo = {
      nos: [INICIO, perg, msg, FIM],
      arestas: [aresta("i", "p"), aresta("p", "m"), aresta("m", "f")],
    };
    expect(codigos(g)).not.toContain("variavel_nao_coletada");
  });

  it("recusa quando a variável só é coletada em UM dos caminhos que chegam ao nó", () => {
    // O ramo de cima pergunta o nome; o de baixo não. Quem passar por baixo
    // chega na mensagem com `{{nome}}` vazio — e o cliente lê "Olá !".
    const cond = no("c", { tipo: "condicao" });
    const perg = no("p", {
      tipo: "pergunta",
      texto: "Seu nome?",
      variavel: "nome",
      opcoes: [],
      validacao: "texto_livre",
      maxTentativas: 2,
    });
    const atalho = no("a", { tipo: "mensagem", texto: "seguindo direto" });
    const msg = no("m", { tipo: "mensagem", texto: "Olá {{nome}}!" });
    const g: GrafoDeFluxo = {
      nos: [INICIO, cond, perg, atalho, msg, FIM],
      arestas: [
        aresta("i", "c"),
        aresta("c", "p", {
          ordem: 0,
          ehPadrao: false,
          condicoes: [{ campo: "canal", operador: "igual", valor: "whatsapp_oficial" }],
        }),
        aresta("c", "a", { ordem: 1, ehPadrao: true }),
        aresta("p", "m"),
        aresta("a", "m"),
        aresta("m", "f"),
      ],
    };
    expect(codigos(g)).toContain("variavel_nao_coletada");
  });

  it("não reclama de variável de sistema — elas existem desde o primeiro nó", () => {
    const msg = no("m", { tipo: "mensagem", texto: "Você veio pelo {{canal}}." });
    const g: GrafoDeFluxo = { nos: [INICIO, msg, FIM], arestas: [aresta("i", "m"), aresta("m", "f")] };
    expect(codigos(g)).not.toContain("variavel_nao_coletada");
  });

  it("cobra a mesma coisa da condição de uma aresta, não só do texto", () => {
    const cond = no("c", { tipo: "condicao" });
    const g: GrafoDeFluxo = {
      nos: [INICIO, cond, FIM],
      arestas: [
        aresta("i", "c"),
        aresta("c", "f", {
          ordem: 0,
          ehPadrao: false,
          condicoes: [{ campo: "cpf_do_cliente", operador: "existe" }],
        }),
        aresta("c", "f", { ordem: 1, ehPadrao: true }),
      ],
    };
    expect(codigos(g)).toContain("variavel_nao_coletada");
  });
});

describe("validarGrafo — configuração de nó", () => {
  it("recusa `cobrar` que não diz de onde vem o valor", () => {
    const c = no("c", { tipo: "cobrar", descricao: "Pedido" });
    const g: GrafoDeFluxo = { nos: [INICIO, c, FIM], arestas: [aresta("i", "c"), aresta("c", "f")] };
    expect(codigos(g)).toContain("cobranca_sem_valor");
  });

  it("aceita `cobrar` com valor fixo em centavos", () => {
    const c = no("c", { tipo: "cobrar", descricao: "Taxa", valorCentavos: 1990 });
    const g: GrafoDeFluxo = { nos: [INICIO, c, FIM], arestas: [aresta("i", "c"), aresta("c", "f")] };
    expect(codigos(g)).not.toContain("cobranca_sem_valor");
  });

  it("avisa — sem bloquear — sobre agente sem nenhuma ferramenta habilitada", () => {
    const a = no("a", {
      tipo: "agente",
      origem: "inline",
      rotulo: "Ana",
      persona: "Você é a Ana, atendente da loja, e responde com simpatia.",
      provedor: "anthropic",
      toolsHabilitadas: [],
      basesVinculadas: [],
      maxFalhas: 2,
    });
    const g: GrafoDeFluxo = { nos: [INICIO, a, FIM], arestas: [aresta("i", "a"), aresta("a", "f")] };
    const p = validarGrafo(g);
    const aviso = p.find((x) => x.codigo === "agente_sem_ferramenta");
    expect(aviso?.gravidade).toBe("aviso");
    // Aviso não impede publicar: um agente só de conversa é legítimo.
    expect(podePublicar(g)).toBe(true);
  });
});

describe("podePublicar", () => {
  it("bloqueia com erro e libera com aviso", () => {
    const comErro: GrafoDeFluxo = { nos: [FIM], arestas: [] };
    expect(podePublicar(comErro)).toBe(false);
  });
});
