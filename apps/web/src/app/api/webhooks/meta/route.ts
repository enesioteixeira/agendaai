// O webhook da Meta — WhatsApp Cloud, Instagram e Messenger num endpoint só.
//
// Os três são a mesma Graph API, o mesmo app e o mesmo webhook; o payload
// difere no campo `object`. Um endpoint por canal triplicaria a manutenção e
// exigiria três verificações de assinatura idênticas.
//
// ESTA ROTA FAZ O MÍNIMO, E ISSO É O DESENHO. Ela confere a assinatura, resolve
// o canal pelo registro, grava o evento e responde 200. Processar o inbound
// aqui repetiria o erro que fez o turno de IA virar job: o painel roda no
// workerd, com teto de 10 ms de CPU, e a Meta reentrega o que demora a
// responder — um processamento lento aqui não fica lento, fica DUPLICADO.

import { NextResponse, type NextRequest } from "next/server";
import { lerWebhookMeta, assinaturaMetaConfere } from "@mensvra/canais";
import { gravarEventoCanal, resolverCanalPorIdentificador } from "@mensvra/db";

/**
 * Handshake de assinatura do webhook.
 *
 * A Meta chama uma vez, com um desafio, e espera o texto de volta em corpo
 * puro. Responder JSON aqui faz a assinatura falhar sem explicação.
 */
export function GET(req: NextRequest): NextResponse {
  const p = req.nextUrl.searchParams;
  const esperado = process.env.META_VERIFY_TOKEN;

  // Sem token configurado, o handshake recusa. Se aceitasse, qualquer um
  // poderia apontar o próprio app da Meta para este endereço.
  if (!esperado || p.get("hub.mode") !== "subscribe" || p.get("hub.verify_token") !== esperado) {
    return new NextResponse("não autorizado", { status: 403 });
  }
  return new NextResponse(p.get("hub.challenge") ?? "", {
    status: 200,
    headers: { "Content-Type": "text/plain" },
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  // O corpo CRU, byte a byte. Reserializar o JSON antes de conferir — o
  // `JSON.stringify(await req.json())` — muda espaçamento e ordem de chaves e
  // faz toda assinatura legítima falhar. O sintoma é "a Meta parou de
  // entregar", sem nada no log.
  const corpo = await req.text();

  const confere = await assinaturaMetaConfere(
    corpo,
    req.headers.get("x-hub-signature-256"),
    process.env.META_APP_SECRET ?? "",
  );
  if (!confere) return new NextResponse("assinatura inválida", { status: 401 });

  let envelope: unknown;
  try {
    envelope = JSON.parse(corpo);
  } catch {
    // Corpo assinado por nós e ainda assim ilegível é anomalia do provedor.
    // 200 mesmo assim: 4xx faz a Meta reentregar o mesmo lixo em laço.
    console.error("[webhook meta] corpo assinado mas não é JSON");
    return NextResponse.json({ recebidos: 0 });
  }

  const eventos = lerWebhookMeta(envelope);
  let gravados = 0;

  for (const evento of eventos) {
    // O empresaId sai DAQUI, do registro do canal — nunca do payload
    // (regra inviolável 3). Um identificador desconhecido não é erro nosso:
    // é webhook de um número que não está cadastrado neste ambiente.
    const canal = await resolverCanalPorIdentificador(evento.identificadorCanal);
    if (!canal) {
      console.warn(`[webhook meta] canal desconhecido: ${evento.identificadorCanal}`);
      continue;
    }
    if (!canal.ativo) continue;

    const idExterno =
      evento.tipo === "mensagem" ? evento.mensagem.idExterno : evento.idExterno;

    try {
      if (await gravarEventoCanal({
        empresaId: canal.empresaId,
        canalId: canal.canalId,
        tipo: evento.tipo,
        idExterno,
        payload: evento,
      })) {
        gravados++;
      }
    } catch (e) {
      // Falhar um evento não pode derrubar o lote: os outros ainda entram, e
      // a Meta reentrega o lote inteiro se respondermos erro — o que
      // reprocessaria os que deram certo.
      console.error(`[webhook meta] evento ${idExterno} não gravado:`, e);
    }
  }

  // Sempre 200. Erro faz a Meta reentregar, e reentrega em laço acaba em
  // webhook desativado por eles.
  return NextResponse.json({ recebidos: eventos.length, gravados });
}
