import { describe, expect, it } from "vitest";

import { avaliarCondicao, avaliarConjunto, interpolar } from "./avaliacao";
import type { Condicao } from "./schemas";

const c = (campo: string, operador: Condicao["operador"], valor?: Condicao["valor"]): Condicao =>
  ({ campo, operador, valor }) as Condicao;

describe("avaliarCondicao", () => {
  const ctx = { opcao: "2", nome: "José", total: "150", vazio: "  " };

  it("igual ignora acento e caixa — o cliente digita como quiser", () => {
    expect(avaliarCondicao(c("nome", "igual", "jose"), ctx)).toBe(true);
    expect(avaliarCondicao(c("nome", "igual", "JOSÉ"), ctx)).toBe(true);
    expect(avaliarCondicao(c("nome", "igual", "joão"), ctx)).toBe(false);
  });

  it("contem procura pedaço, também sem acento", () => {
    expect(avaliarCondicao(c("nome", "contem", "os"), ctx)).toBe(true);
    expect(avaliarCondicao(c("nome", "contem", "sé"), ctx)).toBe(true);
  });

  it("em casa contra uma lista", () => {
    expect(avaliarCondicao(c("opcao", "em", ["1", "2", "3"]), ctx)).toBe(true);
    expect(avaliarCondicao(c("opcao", "em", ["7", "8"]), ctx)).toBe(false);
  });

  it("maiorQue compara como NÚMERO quando os dois lados são número", () => {
    // O caso que o comparador de texto erra: "150" < "9" alfabeticamente.
    expect(avaliarCondicao(c("total", "maiorQue", "9"), ctx)).toBe(true);
    expect(avaliarCondicao(c("total", "menorQue", "9"), ctx)).toBe(false);
  });

  it("maiorQue cai para texto quando um dos lados não é número", () => {
    expect(avaliarCondicao(c("nome", "maiorQue", "ana"), ctx)).toBe(true);
  });

  it("existe trata só-espaço como ausente", () => {
    expect(avaliarCondicao(c("vazio", "existe"), ctx)).toBe(false);
    expect(avaliarCondicao(c("vazio", "naoExiste"), ctx)).toBe(true);
    expect(avaliarCondicao(c("nome", "existe"), ctx)).toBe(true);
  });

  it("variável ausente nunca casa com comparação de conteúdo", () => {
    // Se ausente virasse "", `igual: ""` seria verdadeiro para toda variável que
    // ninguém coletou — e o ramo errado venceria calado.
    expect(avaliarCondicao(c("inexistente", "igual", ""), ctx)).toBe(false);
    expect(avaliarCondicao(c("inexistente", "diferente", "x"), ctx)).toBe(false);
  });
});

describe("avaliarConjunto", () => {
  const ctx = { a: "1", b: "2" };

  it("sem condição é verdadeiro — é a aresta padrão", () => {
    expect(avaliarConjunto([], "e", ctx)).toBe(true);
  });

  it("e exige todas; ou basta uma", () => {
    const cond = [c("a", "igual", "1"), c("b", "igual", "9")];
    expect(avaliarConjunto(cond, "e", ctx)).toBe(false);
    expect(avaliarConjunto(cond, "ou", ctx)).toBe(true);
  });
});

describe("interpolar", () => {
  it("troca a variável pelo valor", () => {
    expect(interpolar("Olá {{nome}}!", { nome: "Ana" })).toBe("Olá Ana!");
  });

  it("variável sem valor SOME em vez de imprimir a chave", () => {
    // "Olá !" é ruim; "Olá {{nome}}!" enviado a um cliente real é pior.
    expect(interpolar("Olá {{nome}}!", {})).toBe("Olá !");
  });

  it("tolera espaço dentro das chaves", () => {
    expect(interpolar("{{ nome }}", { nome: "Ana" })).toBe("Ana");
  });

  it("não interpreta nada além do padrão — sem execução de expressão", () => {
    const texto = "{{nome}} {{2+2}} {{Nome}}";
    expect(interpolar(texto, { nome: "Ana" })).toBe("Ana {{2+2}} {{Nome}}");
  });
});
