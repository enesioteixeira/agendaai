import { describe, expect, it } from "vitest";

import { formatarDuracao } from "./ReguaDeEspera";

describe("formatarDuracao", () => {
  it("usa UMA unidade — a régua tem 168px, não cabe frase", () => {
    expect(formatarDuracao(45_000)).toBe("45s");
    expect(formatarDuracao(12 * 60_000)).toBe("12 min");
    expect(formatarDuracao(3 * 3_600_000)).toBe("3h");
  });

  it("mostra a segunda unidade só quando ela não é zero", () => {
    expect(formatarDuracao(73 * 60_000)).toBe("1h13");
    expect(formatarDuracao(120 * 60_000)).toBe("2h");
  });

  it("vira dias depois de 24h — espera de três dias em horas é ilegível", () => {
    expect(formatarDuracao(50 * 3_600_000)).toBe("2d2h");
    expect(formatarDuracao(48 * 3_600_000)).toBe("2d");
  });

  it("arredonda para o segundo, sem casa decimal", () => {
    expect(formatarDuracao(1_499)).toBe("1s");
    expect(formatarDuracao(1_500)).toBe("2s");
  });
});
