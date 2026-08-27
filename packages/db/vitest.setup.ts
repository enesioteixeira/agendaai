// Diz a cada worker onde os testes de banco escrevem.
//
// A criação do banco e as migrations acontecem uma vez só, no
// `vitest.global-setup.ts`. Aqui é apenas o cálculo da URL — barato e
// determinístico — porque `setupFiles` roda em processo separado por worker e
// a variável definida no global setup não atravessa essa fronteira.
//
// Precisa ser em `setupFiles`, e não dentro dos testes, porque o
// `describe.skipIf(!DATABASE_URL_TEST)` de cada e2e é avaliado na IMPORTAÇÃO
// do módulo — depois disso já é tarde.

import { lerDatabaseUrl, urlDoBancoDeTeste } from "./vitest.banco-de-teste";

if (!process.env.DATABASE_URL_TEST) {
  const url = urlDoBancoDeTeste(lerDatabaseUrl());
  if (url) process.env.DATABASE_URL_TEST = url;
}

// O client do Prisma lê `DATABASE_URL`. Sem esta linha, um worker que recebeu
// `DATABASE_URL_TEST` do `.env` mas não tem `DATABASE_URL` no ambiente abriria
// conexão com string vazia — e o e2e falharia por configuração, não por bug.
if (!process.env.DATABASE_URL && process.env.DATABASE_URL_TEST) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
}
