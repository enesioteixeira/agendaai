import { describe, expect, it } from "vitest";

import { JANELA_MS, decidirEnvio, restaDaJanelaMs } from "./janela";

const agora = new Date("2026-08-21T12:00:00.000Z");
const atras = (ms: number): Date => new Date(agora.getTime() - ms);

describe("janela de 24 horas", () => {
  it("permite texto livre logo depois de o cliente escrever", () => {
    expect(decidirEnvio(agora, agora)).toEqual({ permite: "texto-livre" });
    expect(decidirEnvio(atras(60_000), agora)).toEqual({ permite: "texto-livre" });
  });

  it("permite texto livre a poucos minutos do fim", () => {
    expect(decidirEnvio(atras(JANELA_MS - 60_000), agora).permite).toBe("texto-livre");
  });

  /**
   * A borda pertence ao lado restritivo. Errar para o lado permissivo faz a
   * Graph API recusar a mensagem DEPOIS de o atendente achar que enviou.
   */
  it("exige template exatamente às 24 horas", () => {
    expect(decidirEnvio(atras(JANELA_MS), agora)).toEqual({
      permite: "somente-template",
      motivo: "janela-fechada",
    });
  });

  it("exige template depois das 24 horas", () => {
    expect(decidirEnvio(atras(JANELA_MS + 1), agora)).toMatchObject({
      permite: "somente-template",
      motivo: "janela-fechada",
    });
    expect(decidirEnvio(atras(7 * JANELA_MS), agora)).toMatchObject({ motivo: "janela-fechada" });
  });

  /**
   * Cliente que nunca escreveu não é "janela recém-aberta": é o oposto. O
   * motivo é separado porque a tela precisa dizer coisas diferentes — "não fala
   * há mais de 24 horas" e "esta conversa nunca começou" levam o atendente a
   * ações distintas.
   */
  it("distingue conversa nunca iniciada de janela fechada", () => {
    expect(decidirEnvio(null, agora)).toEqual({
      permite: "somente-template",
      motivo: "sem-conversa",
    });
    expect(decidirEnvio(undefined, agora)).toMatchObject({ motivo: "sem-conversa" });
  });
});

describe("quanto falta da janela", () => {
  it("conta o que resta", () => {
    expect(restaDaJanelaMs(agora, agora)).toBe(JANELA_MS);
    expect(restaDaJanelaMs(atras(JANELA_MS - 5_000), agora)).toBe(5_000);
  });

  it("nunca devolve negativo", () => {
    expect(restaDaJanelaMs(atras(JANELA_MS), agora)).toBe(0);
    expect(restaDaJanelaMs(atras(10 * JANELA_MS), agora)).toBe(0);
  });

  it("devolve zero quando não há conversa para contar", () => {
    expect(restaDaJanelaMs(null, agora)).toBe(0);
  });
});
