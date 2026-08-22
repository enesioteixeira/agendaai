// Onde os testes de banco escrevem — a regra, num lugar só.
//
// Os e2e deste pacote abrem com `describe.skipIf(!DATABASE_URL_TEST)`, e
// `pnpm test` não define essa variável: a suíte fechava VERDE tendo pulado a
// camada de banco inteira, incluindo `isolamento.test.ts`, que é a prova da
// regra inviolável 1. Teste ausente é visível; teste pulado passa por cobertura.
//
// Apontar os testes para o banco de desenvolvimento resolveria isso e criaria
// outro problema, já observado: cada rodada deixa dezenas de tenants e canais
// no banco que o painel e o worker usam, e o worker passa a abrir um socket
// Baileys para cada canal de teste. Daí o banco irmão `<banco>_test`, no mesmo
// container.
//
// Exigir `localhost` não é burocracia: estes testes criam e apagam tenants, e
// contra um banco hospedado isso destrói dado real — já aconteceu neste
// projeto. `DATABASE_URL_TEST` definida à mão continua vencendo.

import { readFileSync } from "node:fs";

const HOSTS_LOCAIS = new Set(["localhost", "127.0.0.1", "[::1]", "host.docker.internal"]);

/**
 * A URL do banco de teste a partir da URL de desenvolvimento.
 *
 * `null` quando não dá para derivar com segurança — URL inválida ou destino que
 * não é local. Nesse caso os testes de banco voltam a ser pulados, e é
 * `exigencia.test.ts` que transforma esse silêncio em falha quando se pede.
 */
export function urlDoBancoDeTeste(url: string | undefined): string | null {
  if (!url) return null;

  let alvo: URL;
  try {
    alvo = new URL(url);
  } catch {
    return null;
  }
  if (!HOSTS_LOCAIS.has(alvo.hostname)) return null;

  const nome = alvo.pathname.replace(/^\//, "");
  if (!nome) return null;
  if (nome.endsWith("_test")) return alvo.toString();

  alvo.pathname = `/${nome}_test`;
  return alvo.toString();
}

/** O nome do banco dentro da URL — usado para criá-lo se faltar. */
export function nomeDoBanco(url: string): string {
  return new URL(url).pathname.replace(/^\//, "");
}

/**
 * A `DATABASE_URL` — do ambiente ou, faltando, do `.env` DESTE pacote.
 *
 * Por que isto existe: o vitest, diferente do CLI do Prisma, não lê `.env`.
 * Quem rodava `pnpm test` sem `export DATABASE_URL=...` no shell via a suíte
 * fechar VERDE com os 12 arquivos de e2e pulados — `isolamento.test.ts`
 * incluído, que é a prova da regra inviolável 1. O `.env` estava lá, com a URL
 * certa, e ninguém o entregava a `process.env`. A catraca do `exigencia.test.ts`
 * cobria a máquina sem banco; não cobria a máquina COM banco e sem `export`,
 * que é a máquina de todo dia.
 *
 * O leitor é mínimo de propósito — `CHAVE=valor`, aspas opcionais, `#` é
 * comentário. Não é um dotenv completo e não deve virar um: o único consumidor
 * é o preparo dos testes, e a URL do banco não tem interpolação nem multilinha.
 * O ambiente sempre vence o arquivo, para que a escolha explícita continue
 * mandando.
 */
export function lerDatabaseUrl(): string | undefined {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  let texto: string;
  try {
    texto = readFileSync(new URL("./.env", import.meta.url), "utf8");
  } catch {
    return undefined; // sem `.env` — os e2e voltam a pular, e a catraca opina.
  }

  for (const linha of texto.split(/\r?\n/)) {
    const limpa = linha.trim();
    if (!limpa || limpa.startsWith("#")) continue;

    const corte = limpa.indexOf("=");
    if (corte < 1) continue;
    if (limpa.slice(0, corte).trim() !== "DATABASE_URL") continue;

    const valor = limpa.slice(corte + 1).trim();
    const semAspas =
      (valor.startsWith('"') && valor.endsWith('"')) ||
      (valor.startsWith("'") && valor.endsWith("'"))
        ? valor.slice(1, -1)
        : valor;
    return semAspas || undefined;
  }
  return undefined;
}
