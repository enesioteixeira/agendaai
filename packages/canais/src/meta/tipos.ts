// Os três canais que chegam pelo webhook unificado da Meta.
//
// Existe como tipo próprio, e não como o `TipoCanal` inteiro do schema, porque
// o parser do envelope só sabe produzir estes três — Baileys, Telegram, webchat
// e e-mail nunca passam por ali. Um tipo mais largo faria o compilador aceitar
// combinações que o código não sabe montar.

export type TipoCanalMeta = "whatsapp_oficial" | "instagram" | "messenger";

/** O valor do campo `object` do envelope, por tipo de canal. */
export const OBJETO_DO_ENVELOPE: Record<TipoCanalMeta, string> = {
  whatsapp_oficial: "whatsapp_business_account",
  instagram: "instagram",
  messenger: "page",
};
