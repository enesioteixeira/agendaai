import { describe, expect, it } from "vitest";

import {
  assumeAoResponder,
  podeDevolverParaFila,
  podeResponder,
  podeTransferir,
  type ConversaParaPermissao,
} from "./permissoes";

const ANA = { usuarioId: "u-ana", supervisiona: false };
const DIEGO = { usuarioId: "u-diego", supervisiona: false };
const GERENTE = { usuarioId: "u-gerente", supervisiona: true };

const naFilaSemDono: ConversaParaPermissao = { estado: "fila_humano", atendenteUsuarioId: null };
const naFilaComDono: ConversaParaPermissao = { estado: "fila_humano", atendenteUsuarioId: "u-ana" };
const comAna: ConversaParaPermissao = { estado: "humano", atendenteUsuarioId: "u-ana" };
const encerrada: ConversaParaPermissao = { estado: "encerrada", atendenteUsuarioId: "u-ana" };
const noBot: ConversaParaPermissao = { estado: "bot_ia", atendenteUsuarioId: null };

describe("responder", () => {
  it("qualquer atendente responde a que está livre na fila", () => {
    expect(podeResponder(naFilaSemDono, ANA)).toBe(true);
    expect(podeResponder(naFilaSemDono, DIEGO)).toBe(true);
  });

  // O CASO QUE ERA BUG. `fila_humano` não significa "sem dono": `rotearConversa`
  // grava o atendente escolhido pela distribuição SEM tocar no estado. A
  // conversa que a carteira reservou para o vendedor do cliente fica exatamente
  // assim — e o produto deixava o primeiro colega que digitasse levar a conta.
  it("conversa da fila JÁ RESERVADA não aceita resposta de outro atendente", () => {
    expect(podeResponder(naFilaComDono, ANA)).toBe(true);
    expect(podeResponder(naFilaComDono, DIEGO)).toBe(false);
  });

  it("só o dono responde a que está em atendimento", () => {
    expect(podeResponder(comAna, ANA)).toBe(true);
    expect(podeResponder(comAna, DIEGO)).toBe(false);
  });

  // Supervisionar é redistribuir, não escrever no lugar dos outros: o gerente
  // que quiser responder transfere para si primeiro, e aí a conversa é dele —
  // com dono registrado, que é o que o cliente e o time precisam enxergar.
  it("supervisionar NÃO dá o direito de responder pela pessoa", () => {
    expect(podeResponder(comAna, GERENTE)).toBe(false);
  });

  it("encerrada não aceita resposta de ninguém", () => {
    expect(podeResponder(encerrada, ANA)).toBe(false);
    expect(podeResponder(encerrada, GERENTE)).toBe(false);
  });
});

describe("responder assume?", () => {
  it("assume só quando estava na fila E sem dono", () => {
    expect(assumeAoResponder(naFilaSemDono, DIEGO)).toBe(true);
    expect(assumeAoResponder(naFilaComDono, ANA)).toBe(false); // já é dela
    expect(assumeAoResponder(comAna, ANA)).toBe(false);
  });
});

describe("devolver para a fila", () => {
  // O BURACO DE AUTORIZAÇÃO. A action exigia só `atendimento:responder` e o
  // claim filtrava apenas por `estado: "humano"` — nada conferia de quem era a
  // conversa. A tela escondia o botão; o endpoint, publicado por `"use server"`,
  // aceitava o POST de qualquer colega.
  it("o dono devolve a dele; o colega NÃO devolve a do outro", () => {
    expect(podeDevolverParaFila(comAna, ANA)).toBe(true);
    expect(podeDevolverParaFila(comAna, DIEGO)).toBe(false);
  });

  it("quem supervisiona devolve a de qualquer um — é a razão do escopo existir", () => {
    expect(podeDevolverParaFila(comAna, GERENTE)).toBe(true);
  });

  it("não se devolve o que não está em atendimento", () => {
    expect(podeDevolverParaFila(naFilaSemDono, GERENTE)).toBe(false);
    expect(podeDevolverParaFila(noBot, GERENTE)).toBe(false);
    expect(podeDevolverParaFila(encerrada, GERENTE)).toBe(false);
  });
});

describe("transferir", () => {
  it("exige supervisão, sempre — inclusive do dono", () => {
    expect(podeTransferir(comAna, GERENTE)).toBe(true);
    expect(podeTransferir(comAna, ANA)).toBe(false);
    expect(podeTransferir(naFilaSemDono, DIEGO)).toBe(false);
  });

  it("transfere o que está na fila e o que está em atendimento", () => {
    expect(podeTransferir(naFilaSemDono, GERENTE)).toBe(true);
    expect(podeTransferir(naFilaComDono, GERENTE)).toBe(true);
  });

  // Encerrada sai da caixa de trabalho: mover o que já terminou só produziria
  // uma linha de auditoria e uma nota sobre nada.
  it("não transfere conversa encerrada", () => {
    expect(podeTransferir(encerrada, GERENTE)).toBe(false);
  });

  // No bot a conversa não é de ninguém e a máquina de estados é quem manda —
  // "transferir" ali significaria tirar do robô, que é `assumir`.
  it("não transfere conversa que ainda está com o bot", () => {
    expect(podeTransferir(noBot, GERENTE)).toBe(false);
  });
});
