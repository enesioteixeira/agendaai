import { describe, expect, it } from "vitest";

import { centavosParaTexto } from "./moeda";

describe("centavosParaTexto", () => {
  it("converte sem passar por ponto flutuante", () => {
    // O caso que motivou a função: 43760/100 dá 43.760000000000005 em float.
    expect(centavosParaTexto(43_760)).toBe("437.60");
    expect(centavosParaTexto(1990)).toBe("19.90");
  });

  it("preenche os centavos com zero à esquerda", () => {
    expect(centavosParaTexto(5)).toBe("0.05");
    expect(centavosParaTexto(100)).toBe("1.00");
    expect(centavosParaTexto(0)).toBe("0.00");
  });

  it("mantém o sinal do negativo — estorno é valor, não ausência", () => {
    expect(centavosParaTexto(-1990)).toBe("-19.90");
    expect(centavosParaTexto(-5)).toBe("-0.05");
  });

  it("trunca fração de centavo em vez de arredondar em silêncio", () => {
    // Centavo fracionado não deveria chegar aqui; se chegar, truncar é o
    // comportamento previsível — arredondar criaria dinheiro do nada.
    expect(centavosParaTexto(1990.9)).toBe("19.90");
  });
});
