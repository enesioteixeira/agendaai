import { describe, expect, it } from "vitest";

import { extrairOrigem, lerWebhookMeta } from "./webhook";

// Derivado, e não escrito à mão: um epoch digitado de memória cai no ano errado
// e o teste passa a medir a minha aritmética em vez do parser.
const QUANDO = "2026-08-21T12:40:00.000Z";
const EPOCH_S = Math.floor(Date.parse(QUANDO) / 1000);
const EPOCH_MS = Date.parse(QUANDO);

/** Envelope do WhatsApp Cloud, no formato que a Graph API entrega. */
const whatsapp = (valor: unknown) => ({
  object: "whatsapp_business_account",
  entry: [{ id: "WABA_1", changes: [{ field: "messages", value: valor }] }],
});

const metadata = { display_phone_number: "5511999998888", phone_number_id: "PNID_1" };

describe("WhatsApp Cloud", () => {
  it("lê uma mensagem de texto e devolve o identificador do canal", () => {
    const eventos = lerWebhookMeta(
      whatsapp({
        messaging_product: "whatsapp",
        metadata,
        messages: [
          { from: "5511911112222", id: "wamid.A", timestamp: String(EPOCH_S), type: "text", text: { body: "bom dia" } },
        ],
      }),
    );

    expect(eventos).toHaveLength(1);
    const e = eventos[0]!;
    expect(e.tipo).toBe("mensagem");
    expect(e.identificadorCanal).toBe("PNID_1");
    expect(e.tipoCanal).toBe("whatsapp_oficial");
    if (e.tipo !== "mensagem") throw new Error("esperava mensagem");
    expect(e.mensagem.texto).toBe("bom dia");
    expect(e.mensagem.idExterno).toBe("wamid.A");
    expect(e.mensagem.timestamp.toISOString()).toBe(QUANDO);
  });

  /**
   * O `from` da Meta vem sem "+" e o cadastro guarda E.164 com ele. Sem a
   * normalização, o mesmo cliente vira duas identidades e a conversa se parte.
   */
  it("normaliza o telefone para E.164", () => {
    const [e] = lerWebhookMeta(
      whatsapp({
        metadata,
        messages: [{ from: "5511911112222", id: "wamid.B", timestamp: "1", type: "text", text: { body: "oi" } }],
      }),
    );
    if (e?.tipo !== "mensagem") throw new Error("esperava mensagem");
    expect(e.mensagem.identidadeExterna).toEqual({ tipo: "telefone", valor: "+5511911112222" });
  });

  it("mapeia os tipos de mídia e guarda a legenda como texto", () => {
    const [e] = lerWebhookMeta(
      whatsapp({
        metadata,
        messages: [
          {
            from: "5511911112222",
            id: "wamid.C",
            timestamp: "1",
            type: "image",
            image: { id: "MID", mime_type: "image/jpeg", caption: "a foto do pedido" },
          },
        ],
      }),
    );
    if (e?.tipo !== "mensagem") throw new Error("esperava mensagem");
    expect(e.mensagem.tipo).toBe("imagem");
    expect(e.mensagem.texto).toBe("a foto do pedido");
  });

  it("lê a resposta a uma mensagem citada", () => {
    const [e] = lerWebhookMeta(
      whatsapp({
        metadata,
        messages: [
          { from: "5511911112222", id: "wamid.D", timestamp: "1", type: "text", text: { body: "esse" }, context: { id: "wamid.ANTERIOR" } },
        ],
      }),
    );
    if (e?.tipo !== "mensagem") throw new Error("esperava mensagem");
    expect(e.mensagem.respostaA).toBe("wamid.ANTERIOR");
  });

  it("traduz os recibos de entrega", () => {
    const eventos = lerWebhookMeta(
      whatsapp({
        metadata,
        statuses: [
          { id: "wamid.A", status: "sent", timestamp: "1" },
          { id: "wamid.B", status: "delivered", timestamp: "1" },
          { id: "wamid.C", status: "read", timestamp: "1" },
          { id: "wamid.D", status: "failed", timestamp: "1" },
          { id: "wamid.E", status: "inventado", timestamp: "1" },
        ],
      }),
    );
    expect(eventos.map((e) => (e.tipo === "recibo" ? e.status : null))).toEqual([
      "enviada",
      "entregue",
      "lida",
      "falhou",
    ]);
  });

  /** Sem `phone_number_id` não há como resolver o canal, e o tenant não pode sair do payload. */
  it("descarta o evento quando não sabe a qual canal pertence", () => {
    expect(
      lerWebhookMeta(
        whatsapp({ messages: [{ from: "5511911112222", id: "wamid.X", timestamp: "1", type: "text", text: { body: "oi" } }] }),
      ),
    ).toEqual([]);
  });

  it("ignora mensagem de protocolo sem corpo", () => {
    expect(lerWebhookMeta(whatsapp({ metadata, messages: [{ from: "551199", id: "wamid.Y", timestamp: "1", type: "text" }] }))).toEqual([]);
  });
});

describe("origem do anúncio (Click-to-WhatsApp)", () => {
  it("captura o clique e o anúncio da primeira mensagem", () => {
    const [e] = lerWebhookMeta(
      whatsapp({
        metadata,
        messages: [
          {
            from: "5511911112222",
            id: "wamid.E",
            timestamp: "1",
            type: "text",
            text: { body: "vi o anúncio" },
            referral: {
              source_url: "https://fb.me/abc",
              source_id: "AD_123",
              source_type: "ad",
              headline: "Consórcio de imóvel",
              ctwa_clid: "CLID_XYZ",
            },
          },
        ],
      }),
    );
    if (e?.tipo !== "mensagem") throw new Error("esperava mensagem");
    expect(e.mensagem.origem).toEqual({
      fonte: "ad",
      cliqueId: "CLID_XYZ",
      anuncioId: "AD_123",
      url: "https://fb.me/abc",
      titulo: "Consórcio de imóvel",
    });
  });

  /** Objeto vazio no banco é pior que ausência: parece atribuição feita. */
  it("devolve indefinido quando não há nada de útil", () => {
    expect(extrairOrigem(undefined)).toBeUndefined();
    expect(extrairOrigem({})).toBeUndefined();
    expect(extrairOrigem({ source_id: "" })).toBeUndefined();
    expect(extrairOrigem("texto")).toBeUndefined();
  });

  it("aceita atribuição parcial — a Meta varia o que manda", () => {
    expect(extrairOrigem({ ctwa_clid: "CLID" })).toEqual({
      fonte: undefined,
      cliqueId: "CLID",
      anuncioId: undefined,
      url: undefined,
      titulo: undefined,
    });
  });
});

describe("Instagram e Messenger", () => {
  const messaging = (objeto: string) => ({
    object: objeto,
    entry: [
      {
        id: "CONTA_1",
        time: EPOCH_MS,
        messaging: [
          {
            sender: { id: "USUARIO_9" },
            recipient: { id: "CONTA_1" },
            timestamp: EPOCH_MS,
            message: { mid: "mid.A", text: "tem em estoque?" },
          },
        ],
      },
    ],
  });

  it("lê o Instagram pelo id da conta", () => {
    const [e] = lerWebhookMeta(messaging("instagram"));
    if (e?.tipo !== "mensagem") throw new Error("esperava mensagem");
    expect(e.identificadorCanal).toBe("CONTA_1");
    expect(e.tipoCanal).toBe("instagram");
    expect(e.mensagem.identidadeExterna).toEqual({ tipo: "instagram_id", valor: "USUARIO_9" });
    // Aqui o timestamp vem em milissegundos, ao contrário do WhatsApp.
    expect(e.mensagem.timestamp.toISOString()).toBe(QUANDO);
  });

  it("lê o Messenger pelo id da página", () => {
    const [e] = lerWebhookMeta(messaging("page"));
    if (e?.tipo !== "mensagem") throw new Error("esperava mensagem");
    expect(e.tipoCanal).toBe("messenger");
    expect(e.mensagem.identidadeExterna.tipo).toBe("messenger_id");
  });

  /**
   * A Meta reentrega o que NÓS enviamos, marcado com `is_echo`. Sem este
   * filtro, cada resposta do atendente voltaria como mensagem do cliente e a
   * conversa se duplicaria sozinha.
   */
  it("descarta o eco da própria mensagem", () => {
    const envelope = messaging("instagram");
    (envelope.entry[0]!.messaging[0]!.message as Record<string, unknown>)["is_echo"] = true;
    expect(lerWebhookMeta(envelope)).toEqual([]);
  });

  it("reconhece anexo quando não há texto", () => {
    const envelope = messaging("page");
    const msg = envelope.entry[0]!.messaging[0]!.message as Record<string, unknown>;
    delete msg["text"];
    msg["attachments"] = [{ type: "image", payload: { url: "https://..." } }];
    const [e] = lerWebhookMeta(envelope);
    if (e?.tipo !== "mensagem") throw new Error("esperava mensagem");
    expect(e.mensagem.tipo).toBe("imagem");
  });
});

describe("tolerância do envelope", () => {
  /**
   * A Meta acrescenta tipos de evento sem avisar. Webhook que estoura recebe
   * reentrega em laço e acaba desativado por eles.
   */
  it("nunca lança, e devolve vazio para o que não entende", () => {
    for (const lixo of [
      null,
      undefined,
      "",
      7,
      [],
      {},
      { object: "desconhecido", entry: [{ id: "1" }] },
      { object: "page" },
      { object: "whatsapp_business_account", entry: "nao-e-lista" },
      { object: "whatsapp_business_account", entry: [null, 3, "x"] },
    ]) {
      expect(() => lerWebhookMeta(lixo), JSON.stringify(lixo)).not.toThrow();
      expect(lerWebhookMeta(lixo), JSON.stringify(lixo)).toEqual([]);
    }
  });

  it("lê várias entradas e vários eventos de uma vez", () => {
    const eventos = lerWebhookMeta({
      object: "whatsapp_business_account",
      entry: [
        {
          id: "W1",
          changes: [
            {
              value: {
                metadata,
                messages: [
                  { from: "551191", id: "m1", timestamp: "1", type: "text", text: { body: "a" } },
                  { from: "551192", id: "m2", timestamp: "1", type: "text", text: { body: "b" } },
                ],
                statuses: [{ id: "m0", status: "read", timestamp: "1" }],
              },
            },
          ],
        },
      ],
    });
    expect(eventos).toHaveLength(3);
    expect(eventos.filter((e) => e.tipo === "mensagem")).toHaveLength(2);
    expect(eventos.filter((e) => e.tipo === "recibo")).toHaveLength(1);
  });
});
