import { describe, expect, it } from "vitest";

import { assinarComoAMeta, assinaturaMetaConfere } from "./hmac";

const SEGREDO = "app-secret-de-teste";
const CORPO = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1" }] });

describe("assinatura do webhook da Meta", () => {
  it("aceita corpo e assinatura legítimos", async () => {
    const cabecalho = await assinarComoAMeta(CORPO, SEGREDO);
    expect(cabecalho).toMatch(/^sha256=[0-9a-f]{64}$/);
    await expect(assinaturaMetaConfere(CORPO, cabecalho, SEGREDO)).resolves.toBe(true);
  });

  /**
   * O erro clássico deste endpoint: reserializar o JSON antes de conferir. O
   * `JSON.stringify(await req.json())` muda espaçamento e ordem de chaves, e
   * toda assinatura legítima passa a falhar — o sintoma é "a Meta parou de
   * entregar", sem nada no log.
   */
  it("recusa o mesmo objeto reserializado com espaçamento diferente", async () => {
    const cabecalho = await assinarComoAMeta(CORPO, SEGREDO);
    const reserializado = JSON.stringify(JSON.parse(CORPO), null, 2);
    await expect(assinaturaMetaConfere(reserializado, cabecalho, SEGREDO)).resolves.toBe(false);
  });

  it("recusa corpo adulterado", async () => {
    const cabecalho = await assinarComoAMeta(CORPO, SEGREDO);
    await expect(assinaturaMetaConfere(CORPO + " ", cabecalho, SEGREDO)).resolves.toBe(false);
  });

  it("recusa segredo errado", async () => {
    const cabecalho = await assinarComoAMeta(CORPO, SEGREDO);
    await expect(assinaturaMetaConfere(CORPO, cabecalho, "outro-segredo")).resolves.toBe(false);
  });

  /**
   * Segredo vazio é configuração faltando, e tem de significar "não confere".
   * Se significasse "sem verificação", o endpoint ficaria aberto exatamente na
   * instalação que esqueceu de configurá-lo.
   */
  it("recusa quando o app secret não está configurado", async () => {
    const cabecalho = await assinarComoAMeta(CORPO, SEGREDO);
    await expect(assinaturaMetaConfere(CORPO, cabecalho, "")).resolves.toBe(false);
  });

  it("recusa cabeçalho ausente, sem prefixo ou com hex inválido", async () => {
    for (const cabecalho of [
      null,
      undefined,
      "",
      "abc",
      "sha1=deadbeef",
      "sha256=",
      "sha256=nao-e-hex",
      "sha256=abc", // comprimento ímpar
    ]) {
      await expect(
        assinaturaMetaConfere(CORPO, cabecalho, SEGREDO),
        String(cabecalho),
      ).resolves.toBe(false);
    }
  });

  it("recusa assinatura de tamanho errado sem estourar", async () => {
    await expect(assinaturaMetaConfere(CORPO, "sha256=" + "ab".repeat(16), SEGREDO)).resolves.toBe(
      false,
    );
  });
});
