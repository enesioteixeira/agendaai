# AGENTS.md — packages/config

> **Spec:** `docs/00-spec-mensvra-channel.md` §23 e §24 — a fonte de verdade do produto; este arquivo descreve o módulo e suas invariantes.

## Propósito

Configuração compartilhada de ferramentas do monorepo. Hoje há **uma coisa só** aqui: `eslint/index.mjs`, que exporta `regraFronteiraUnsafe` — a regra `no-restricted-imports` que proíbe importar `packages/db/src/unsafe.ts` (o `prismaSemTenant`) fora da allowlist da regra inviolável 1. Quem monta o portão é a **configuração única da raiz**, `eslint.config.mjs`, que importa esta regra e expressa a allowlist por caminho; o doc 09 §3.2 previa uma configuração por workspace, e a divergência está registrada no doc 11, divergência 13. Fica **fora** daqui: a allowlist em si (mora na raiz, junto dos blocos `files:`) e qualquer regra de estilo — este pacote guarda a fronteira de tenancy, não a formatação.

## Contratos

Não há schema Zod: o pacote exporta configuração de ferramenta, não domínio.

| Contrato | Onde vive |
|---|---|
| `regraFronteiraUnsafe` (e o `default` equivalente) | `packages/config/eslint/index.mjs` |
| Allowlist por caminho + regras do Next | `eslint.config.mjs` (raiz) |
| Enunciado da fronteira | `CLAUDE.md` regra 1, `docs/09-estrutura-monorepo.md` §3.2 |

## Invariantes

1. **A allowlist de `prismaSemTenant` mora na configuração da raiz e é expressa por caminho.** O que se quer dizer é "ninguém importa `unsafe`, exceto `packages/db/**` e `apps/worker/src/consumers/plataforma.ts`" — e isso é uma afirmação sobre caminhos que cruzam pacotes. Num arquivo só, a fronteira inteira se lê de uma vez.
2. **A regra e a exceção vivem separadas.** Aqui fica a proibição; lá fica quem escapa dela. Um pacote que carregasse a própria exceção seria o pacote autorizando a si mesmo.
3. **A allowlist do lint espelha a do `CLAUDE.md` regra 1 e a do doc 09 §3.2** — as três dizem os mesmos dois lugares. Divergiram, é bug de segurança, não de documentação.
4. O pacote é sem dependências e sem build: `.mjs` puro, importado por caminho relativo pela raiz.

## O que NUNCA fazer

1. **Nunca duplicar a regra por workspace.** Nove configurações espalhariam a allowlist por nove arquivos, e ler a fronteira inteira deixaria de ser possível — é exatamente a divergência 13 do doc 11.
2. **Nunca acrescentar caminho à allowlist sem decisão registrada** em `CLAUDE.md` (regra 1) e no doc 09 §3.2 no mesmo PR. Ampliar a allowlist é ampliar a superfície de vazamento entre tenants.
3. Nunca desligar `no-restricted-imports` num arquivo com comentário de exceção: a exceção é concedida por bloco `files:` na raiz, onde fica visível, e não por diretiva enterrada no código.
4. Nunca ligar checagem com tipo (`parserOptions.project`) para esta regra: ela é sintática, e portão caro é portão que alguém desliga.

## Dependências

- **Importa:** nada.
- **É importado por:** `eslint.config.mjs` da raiz, por caminho relativo (`./packages/config/eslint/index.mjs`). Nenhum app ou package o consome em tempo de execução.

## Comandos

```bash
pnpm lint                       # eslint . na raiz — é aqui, e só aqui, que a regra vale
pnpm exec eslint apps/web       # o portão sobre um caminho fora da allowlist
```

O pacote não tem `test` nem `typecheck` próprios: não há o que tipar num `.mjs` de
configuração, e o teste da regra é o próprio `pnpm lint` sobre o repositório.

## Estado atual

Atualize esta seção NO MESMO PR de cada feature (doc 09 §7).

| Item | Status |
|---|---|
| `regraFronteiraUnsafe` (proibição de importar `unsafe`) | implementado |
| Allowlist por caminho na configuração da raiz | implementado (doc 11, divergência 13) |
| Regras do Next isoladas em bloco `files:` do `apps/web` | implementado |
| Config de TypeScript/Prettier compartilhada | planejado — hoje cada workspace estende `tsconfig.base.json` da raiz e não há Prettier no repositório |
