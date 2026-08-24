// Parse do envelope do webhook da Meta.
//
// WhatsApp Cloud, Instagram Messaging e Messenger são a MESMA Graph API, o
// mesmo app e o mesmo webhook — o payload difere no campo `object`
// (`whatsapp_business_account` | `instagram` | `page`). Tratá-los como três
// integrações triplicaria a manutenção sem ganho nenhum.
//
// **O que este módulo deliberadamente NÃO faz: resolver o tenant.** Ele devolve
// o identificador do canal no provedor (`phone_number_id`, `ig_user_id`,
// `page_id`) e nada mais. Quem descobre `empresaId` é o chamador, consultando o
// registro do `Canal` — porque o `empresaId` jamais pode sair do corpo da
// requisição (regra inviolável 3), e um parser que o inventasse tornaria a
// regra impossível de cumprir mais adiante.
//
// Tudo aqui é puro e tolerante: payload estranho vira lista vazia, nunca
// exceção. A Meta acrescenta campos e tipos de evento sem avisar, e um webhook
// que estoura passa a receber reentregas em laço — e depois é desativado por
// eles.

import type { MensagemInboundNormalizada, OrigemDoLead } from "@mensvra/core";
import type { StatusEntrega } from "../baileys/acks";
import type { TipoCanalMeta } from "./tipos";

/** A mensagem sem o que o parser não tem o direito de saber. */
export type MensagemMetaNormalizada = Omit<MensagemInboundNormalizada, "empresaId" | "canalId">;

export type EventoMeta =
  | {
      readonly tipo: "mensagem";
      /** `phone_number_id`, `ig_user_id` ou `page_id`. */
      readonly identificadorCanal: string;
      readonly tipoCanal: TipoCanalMeta;
      readonly mensagem: MensagemMetaNormalizada;
    }
  | {
      readonly tipo: "recibo";
      readonly identificadorCanal: string;
      readonly tipoCanal: TipoCanalMeta;
      readonly idExterno: string;
      readonly status: StatusEntrega;
    };

const obj = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const texto = (v: unknown): string | undefined =>
  typeof v === "string" && v.length > 0 ? v : undefined;

/** Segundos do epoch (a Meta manda como string) → Date. */
function instante(v: unknown): Date {
  const n = typeof v === "number" ? v : Number.parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000) : new Date();
}

/** `status` da Meta → nossa escala. `null` quando não diz nada de novo. */
function statusDoRecibo(v: unknown): StatusEntrega | null {
  switch (v) {
    case "sent":
      return "enviada";
    case "delivered":
      return "entregue";
    case "read":
      return "lida";
    case "failed":
      return "falhou";
    default:
      return null;
  }
}

const TIPOS_DE_MENSAGEM: Record<string, MensagemInboundNormalizada["tipo"]> = {
  text: "texto",
  image: "imagem",
  audio: "audio",
  video: "video",
  document: "documento",
  sticker: "imagem",
  location: "localizacao",
  interactive: "interativo",
  button: "interativo",
};

/**
 * O `referral` da primeira mensagem de quem veio de anúncio.
 *
 * É o único lugar onde a origem existe, e ela só vem no canal oficial: pelo
 * Baileys o clique num anúncio chega como mensagem comum. Devolve `undefined`
 * quando não há nada de útil — objeto vazio no banco é pior que ausência,
 * porque parece atribuição feita.
 */
export function extrairOrigem(bruto: unknown): OrigemDoLead | undefined {
  const r = obj(bruto);
  if (!r) return undefined;
  const origem: OrigemDoLead = {
    fonte: texto(r["source_type"]),
    cliqueId: texto(r["ctwa_clid"]),
    anuncioId: texto(r["source_id"]),
    url: texto(r["source_url"]),
    titulo: texto(r["headline"]),
  };
  return Object.values(origem).some((v) => v !== undefined) ? origem : undefined;
}

/** Envelope do WhatsApp Cloud → eventos. */
function doWhatsApp(entrada: Record<string, unknown>): EventoMeta[] {
  const eventos: EventoMeta[] = [];

  for (const mudanca of lista(entrada["changes"])) {
    const valor = obj(obj(mudanca)?.["value"]);
    if (!valor) continue;

    const identificadorCanal = texto(obj(valor["metadata"])?.["phone_number_id"]);
    if (!identificadorCanal) continue; // sem destinatário não há como resolver o canal

    for (const bruta of lista(valor["messages"])) {
      const m = obj(bruta);
      if (!m) continue;
      const idExterno = texto(m["id"]);
      const de = texto(m["from"]);
      if (!idExterno || !de) continue;

      const tipoBruto = texto(m["type"]) ?? "text";
      const tipo = TIPOS_DE_MENSAGEM[tipoBruto] ?? "texto";
      const corpo =
        texto(obj(m["text"])?.["body"]) ??
        texto(obj(m["image"])?.["caption"]) ??
        texto(obj(m["video"])?.["caption"]) ??
        texto(obj(obj(m["interactive"])?.["button_reply"])?.["title"]) ??
        texto(obj(obj(m["interactive"])?.["list_reply"])?.["title"]) ??
        texto(obj(m["button"])?.["text"]);

      // Protocolo e efêmera sem corpo não viram conversa — mesma regra do
      // Baileys.
      if (!corpo && tipo === "texto") continue;

      eventos.push({
        tipo: "mensagem",
        identificadorCanal,
        tipoCanal: "whatsapp_oficial",
        mensagem: {
          // O `from` vem sem "+"; o E.164 do nosso cadastro tem.
          identidadeExterna: { tipo: "telefone", valor: de.startsWith("+") ? de : `+${de}` },
          tipo,
          texto: corpo,
          midia: [],
          origem: extrairOrigem(m["referral"]),
          idExterno,
          respostaA: texto(obj(m["context"])?.["id"]),
          timestamp: instante(m["timestamp"]),
        },
      });
    }

    for (const bruto of lista(valor["statuses"])) {
      const s = obj(bruto);
      const idExterno = texto(s?.["id"]);
      const status = statusDoRecibo(s?.["status"]);
      if (!s || !idExterno || !status) continue;
      eventos.push({
        tipo: "recibo",
        identificadorCanal,
        tipoCanal: "whatsapp_oficial",
        idExterno,
        status,
      });
    }
  }

  return eventos;
}

/**
 * Envelope do Instagram e do Messenger → eventos.
 *
 * Os dois compartilham o formato `messaging`; o que muda é o `object` do
 * envelope e o significado do `entry.id` (conta do Instagram ou página).
 */
function doMessaging(
  entrada: Record<string, unknown>,
  tipoCanal: "instagram" | "messenger",
): EventoMeta[] {
  const identificadorCanal = texto(entrada["id"]);
  if (!identificadorCanal) return [];

  const eventos: EventoMeta[] = [];
  for (const bruto of lista(entrada["messaging"])) {
    const e = obj(bruto);
    const mensagem = obj(e?.["message"]);
    const remetente = texto(obj(e?.["sender"])?.["id"]);
    const idExterno = texto(mensagem?.["mid"]);
    if (!e || !mensagem || !remetente || !idExterno) continue;

    // Eco da nossa própria mensagem: a Meta reentrega o que NÓS enviamos, e
    // sem este filtro cada resposta do atendente voltaria como mensagem do
    // cliente e a conversa se duplicaria sozinha.
    if (mensagem["is_echo"] === true) continue;

    const corpo = texto(mensagem["text"]);
    const anexos = lista(mensagem["attachments"]);
    if (!corpo && anexos.length === 0) continue;

    const tipoAnexo = texto(obj(anexos[0])?.["type"]);
    const tipo: MensagemInboundNormalizada["tipo"] = corpo
      ? "texto"
      : tipoAnexo === "image"
        ? "imagem"
        : tipoAnexo === "audio"
          ? "audio"
          : tipoAnexo === "video"
            ? "video"
            : "documento";

    eventos.push({
      tipo: "mensagem",
      identificadorCanal,
      tipoCanal,
      mensagem: {
        identidadeExterna: {
          tipo: tipoCanal === "instagram" ? "instagram_id" : "messenger_id",
          valor: remetente,
        },
        tipo,
        texto: corpo,
        midia: [],
        origem: extrairOrigem(e["referral"] ?? mensagem["referral"]),
        idExterno,
        respostaA: texto(obj(mensagem["reply_to"])?.["mid"]),
        // Aqui o timestamp vem em MILISSEGUNDOS, ao contrário do WhatsApp.
        timestamp: (() => {
          const n = Number(e["timestamp"]);
          return Number.isFinite(n) && n > 0 ? new Date(n) : new Date();
        })(),
      },
    });
  }
  return eventos;
}

/**
 * Envelope da Meta → lista de eventos, já sabendo de qual canal cada um veio.
 *
 * Nunca lança. Envelope desconhecido devolve lista vazia: a Meta acrescenta
 * tipos de evento sem aviso, e um webhook que estoura recebe reentrega em laço
 * até ser desativado por eles.
 */
export function lerWebhookMeta(bruto: unknown): EventoMeta[] {
  const envelope = obj(bruto);
  if (!envelope) return [];

  const objeto = texto(envelope["object"]);
  const entradas = lista(envelope["entry"]);
  const eventos: EventoMeta[] = [];

  for (const bruta of entradas) {
    const entrada = obj(bruta);
    if (!entrada) continue;
    if (objeto === "whatsapp_business_account") eventos.push(...doWhatsApp(entrada));
    else if (objeto === "instagram") eventos.push(...doMessaging(entrada, "instagram"));
    else if (objeto === "page") eventos.push(...doMessaging(entrada, "messenger"));
  }

  return eventos;
}
