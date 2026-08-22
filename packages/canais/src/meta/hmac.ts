// Verificação da assinatura do webhook da Meta (`X-Hub-Signature-256`).
//
// É a única coisa que separa "a Meta nos mandou uma mensagem" de "alguém que
// descobriu a URL nos mandou uma mensagem". O endpoint é público por natureza —
// a Meta precisa alcançá-lo — então o corpo só vale depois de conferido contra
// o app secret.
//
// **Web Crypto e não `node:crypto`.** O endpoint mora em `apps/web`, que roda no
// workerd; `node:crypto` não existe lá. `crypto.subtle` existe nos dois
// runtimes, e o `verify` dele já é de tempo constante — comparar strings à mão
// seria reintroduzir o vazamento por temporização que a API resolve.

/** Prefixo obrigatório do cabeçalho. A Meta manda `sha256=<hex>`. */
const PREFIXO = "sha256=";

function hexParaBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length === 0 || hex.length % 2 !== 0) return null;
  if (!/^[0-9a-fA-F]+$/.test(hex)) return null;
  // Sobre um ArrayBuffer explícito: o `Uint8Array` genérico do TS 5.9 pode ser
  // respaldado por SharedArrayBuffer, e o Web Crypto não aceita esse.
  const bytes = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/**
 * O corpo confere com a assinatura?
 *
 * `corpo` tem de ser o texto **cru** da requisição, byte a byte. Reserializar o
 * JSON — `JSON.stringify(await req.json())` — muda espaçamento e ordem de
 * chaves e faz toda assinatura legítima falhar; é o erro clássico deste
 * endpoint, e ele se manifesta como "a Meta parou de entregar".
 *
 * Devolve `false` em qualquer anomalia em vez de lançar: cabeçalho ausente,
 * malformado, hex inválido e segredo vazio são todos "não confere", e o
 * chamador tem uma decisão só a tomar.
 */
export async function assinaturaMetaConfere(
  corpo: string,
  cabecalho: string | null | undefined,
  appSecret: string,
): Promise<boolean> {
  if (!appSecret) return false;
  if (!cabecalho || !cabecalho.startsWith(PREFIXO)) return false;

  const assinatura = hexParaBytes(cabecalho.slice(PREFIXO.length));
  if (!assinatura) return false;

  const codificador = new TextEncoder();
  const chave = await crypto.subtle.importKey(
    "raw",
    codificador.encode(appSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );

  // O `verify` do Web Crypto compara em tempo constante. Uma assinatura de
  // tamanho errado ele simplesmente recusa.
  return crypto.subtle.verify("HMAC", chave, assinatura, codificador.encode(corpo));
}

/**
 * Assina — existe para o teste poder produzir um cabeçalho legítimo sem
 * depender de um payload capturado da Meta com o segredo real junto.
 */
export async function assinarComoAMeta(corpo: string, appSecret: string): Promise<string> {
  const codificador = new TextEncoder();
  const chave = await crypto.subtle.importKey(
    "raw",
    codificador.encode(appSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const assinatura = await crypto.subtle.sign("HMAC", chave, codificador.encode(corpo));
  const hex = [...new Uint8Array(assinatura)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return PREFIXO + hex;
}
