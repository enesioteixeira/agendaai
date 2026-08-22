// A TRILHA — vocabulário fechado de ações e a redação do que nunca pode entrar
// nela.
//
// A regra inviolável 5 manda auditar ANTES de mutação destrutiva. Até
// 2026-08-22 havia no repositório inteiro **um** `auditLog.create` de produção,
// e nenhuma convenção sobre o que escrever no campo `acao` — o que garante que o
// segundo escritor inventaria outra string e a trilha ficaria impesquisável no
// dia em que alguém precisasse dela, que é sempre o pior dia.
//
// Aqui ficam só as partes PURAS: o vocabulário, a classificação e a redação. O
// `create` mora em `packages/db`, porque escrever é I/O e o núcleo não conhece
// Prisma.

/**
 * Tudo que a trilha sabe nomear. Fechado de propósito: string livre em `acao`
 * transforma a trilha numa caixa de texto, e o cron de retenção precisa
 * distinguir prova de ruído para saber o que NÃO apagar.
 */
export const ACOES_AUDITADAS = [
  // Titular — as destrutivas, e as que a lei manda registrar (art. 37).
  "titular.exportar",
  "titular.anonimizar",
  "titular.excluir",
  // Operação sobre o trabalho de terceiro.
  "atendimento.transferir",
  // Política do tenant: mudar prazo de retenção é decisão do controlador com
  // efeito destrutivo em massa, e hoje não deixava rastro nenhum.
  "lgpd.politica_alterada",
  "lgpd.solicitacao_aberta",
  "lgpd.solicitacao_concluida",
  // Retenção automática — quem apagou foi o produto, e isso precisa ter autor.
  "retencao.expurgo",
] as const;

export type AcaoAuditada = (typeof ACOES_AUDITADAS)[number];

/**
 * Ações cuja trilha é PROVA e não pode ser apagada pela retenção.
 *
 * O cron apaga log velho; estas ficam. Sem a distinção, o produto apagaria em
 * silêncio o registro de que apagou dados de alguém — que é exatamente o
 * documento que a ANPD pediria.
 */
const DESTRUTIVAS = new Set<string>(["titular.exportar", "titular.anonimizar", "titular.excluir"]);

export function ehAcaoDestrutiva(acao: string): boolean {
  return DESTRUTIVAS.has(acao);
}

/**
 * Nomes de campo que NUNCA entram na trilha (regra inviolável 8).
 *
 * Casado por SUBSTRING em minúsculas, não por igualdade: o schema tem
 * `configCifrada`, `senhaHash`, `refreshTokenCifrado`, `segredoWebhook` — e a
 * próxima coluna secreta vai se chamar algo que ninguém previu aqui. Errar por
 * excesso põe `[removido]` num campo inocente; errar por falta põe uma
 * credencial numa tabela que existe para ser exportada em auditoria.
 */
const PEDACOS_PROIBIDOS = [
  "senha",
  "hash",
  "token",
  "secret",
  "segredo",
  "cifrad",
  "apikey",
  "api_key",
  "credencial",
  "authorization",
];

const REMOVIDO = "[removido]";

function ehCampoProibido(chave: string): boolean {
  const k = chave.toLowerCase();
  return PEDACOS_PROIBIDOS.some((p) => k.includes(p));
}

/**
 * Limpa o objeto que vai para `dadosAntes`/`dadosDepois`.
 *
 * Recursivo, atravessa lista, e devolve `[ciclo]` no que já visitou — um objeto
 * do Prisma com relação carregada dos dois lados vira referência circular, e
 * `JSON.stringify` no driver estouraria dentro da transação da mutação
 * destrutiva. Falhar ali derrubaria a exclusão que o titular pediu.
 */
export function redigirParaTrilha(valor: unknown): unknown {
  return limpar(valor, new WeakSet());
}

function limpar(valor: unknown, vistos: WeakSet<object>): unknown {
  if (valor === null || valor === undefined) return valor;
  if (valor instanceof Date) return valor.toISOString();

  const tipo = typeof valor;
  if (tipo !== "object") return valor;

  const obj = valor as object;
  if (vistos.has(obj)) return "[ciclo]";
  vistos.add(obj);

  if (Array.isArray(valor)) return valor.map((v) => limpar(v, vistos));

  const saida: Record<string, unknown> = {};
  for (const [chave, v] of Object.entries(valor as Record<string, unknown>)) {
    saida[chave] = ehCampoProibido(chave) ? REMOVIDO : limpar(v, vistos);
  }
  return saida;
}
