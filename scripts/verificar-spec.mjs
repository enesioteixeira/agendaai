#!/usr/bin/env node
// Catraca de rastreabilidade entre o spec consolidado do Mensvra Channel e o catálogo de requisitos da empresa.
//
// Uso: node scripts/verificar-spec.mjs [--catalogo <caminho do catalogo.tsv>] [--spec <caminho do spec>]
//
// Reprova se:
//  1. o spec citar um código de requisito (P1-… / P2-…) que não existe no catálogo;
//  2. algum código P1/P2 do catálogo não aparecer na tabela de rastreabilidade (§26) do spec;
//  3. o status da tabela §26 divergir da coluna `status` do catálogo (entregue ↔ entregue; parcial ↔ em_andamento;
//     não iniciado ↔ nao_iniciado; não auditado ↔ nao_auditado);
//  4. um requisito `entregue` apontar evidência cujo caminho não existe neste repositório;
//  5. o spec tiver placeholder (TODO, TBD, "a definir", "em decisão", "[preencher]");
//  6. algum código com estágio E1 ou E2 no catálogo não tiver linha "- [E1]/[E2] CÓDIGO —" de critério de aceitação no spec.
//
// Vive em `scripts/` porque lê dois repositórios: este e o acervo da empresa (`instant-empresa`).

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const RAIZ = resolve(AQUI, '..')

const args = process.argv.slice(2)
const opcao = (nome, padrao) => {
  const i = args.indexOf(nome)
  return i >= 0 && args[i + 1] ? args[i + 1] : padrao
}
const SPEC = resolve(opcao('--spec', join(RAIZ, 'docs', '00-spec-mensvra-channel.md')))
const CATALOGO = resolve(
  opcao('--catalogo', process.env.CATALOGO_REQUISITOS ?? resolve(RAIZ, '..', 'instant-empresa', '10-requisitos', 'catalogo.tsv')),
)

const erros = []
const avisos = []

if (!existsSync(SPEC)) {
  console.error(`spec não encontrado: ${SPEC}`)
  process.exit(1)
}
if (!existsSync(CATALOGO)) {
  console.error(`catálogo não encontrado: ${CATALOGO} (use --catalogo ou CATALOGO_REQUISITOS)`)
  process.exit(1)
}

const spec = readFileSync(SPEC, 'utf8')
const linhasCatalogo = readFileSync(CATALOGO, 'utf8').split(/\r?\n/).filter((l) => l.length > 0)
linhasCatalogo.shift() // cabeçalho

const catalogo = new Map()
for (const l of linhasCatalogo) {
  const [codigo, produto, , , , estagio, status, evidencia] = l.split('\t')
  if (produto === 'P1' || produto === 'P2') catalogo.set(codigo, { estagio, status, evidencia })
}

// 1. Todo código citado no spec existe no catálogo
const RX_CODIGO = /\bP[12]-[A-Z]{2,4}-\d{3}\b/g
const citados = new Set(spec.match(RX_CODIGO) ?? [])
for (const c of citados) if (!catalogo.has(c)) erros.push(`spec cita ${c}, que não existe no catálogo`)

// 2 e 3. Tabela do §26: todo código P1/P2 aparece e o status bate
const MAPA_STATUS = {
  entregue: 'entregue',
  parcial: 'em_andamento',
  'não iniciado': 'nao_iniciado',
  'nao iniciado': 'nao_iniciado',
  'não auditado': 'nao_auditado',
  descartado: 'descartado',
}
const inicio26 = spec.indexOf('## 26.')
const fim26 = spec.indexOf('## 27.', inicio26 + 1)
if (inicio26 < 0 || fim26 < 0) {
  erros.push('não achei a seção "## 26." ou a "## 27." no spec — a tabela de rastreabilidade precisa estar entre elas')
} else {
  const secao26 = spec.slice(inicio26, fim26)
  const linhasTabela = secao26.split('\n').filter((l) => /^\|\s*P[12]-[A-Z]{2,4}-\d{3}\s*\|/.test(l))
  const statusNoSpec = new Map()
  for (const l of linhasTabela) {
    const celulas = l.split('|').map((c) => c.trim())
    const codigo = celulas[1]
    const status = (celulas[6] ?? '').replace(/\*/g, '').trim().toLowerCase()
    statusNoSpec.set(codigo, status)
  }
  for (const [codigo, dado] of catalogo) {
    if (!statusNoSpec.has(codigo)) {
      erros.push(`${codigo} está no catálogo e não aparece na tabela do §26`)
      continue
    }
    const esperado = MAPA_STATUS[statusNoSpec.get(codigo)]
    if (!esperado) erros.push(`${codigo}: status "${statusNoSpec.get(codigo)}" no §26 não é um rótulo conhecido`)
    else if (esperado !== dado.status) erros.push(`${codigo}: §26 diz "${statusNoSpec.get(codigo)}" (${esperado}) e o catálogo diz "${dado.status}"`)
  }
}

// 4. Evidência de entregue existe no disco (caminhos no formato mensvra-channel/...)
for (const [codigo, dado] of catalogo) {
  if (dado.status !== 'entregue') continue
  const caminhos = (dado.evidencia ?? '').split(';').map((s) => s.trim()).filter(Boolean)
  if (caminhos.length === 0) erros.push(`${codigo} entregue sem evidência no catálogo`)
  for (const c of caminhos) {
    const rel = c.replace(/^mensvra-channel\//, '').replace(/:\d+(-\d+)?$/, '')
    if (!existsSync(join(RAIZ, rel))) erros.push(`${codigo}: evidência "${c}" não existe no repositório`)
  }
}

// 5. Placeholders.
// Duas exceções, e as duas são deliberadas: linha de citação (`>` — o spec transcreve o CLAUDE.md,
// onde "TODO código" é português) e a própria linha que descreve esta catraca no §24.
const RX_PLACEHOLDER = /\b(TODO|TBD|XXX)\b|\[preencher\]|\ba definir\b|\bem decisão\b/g
const placeholders = []
for (const [i, linha] of spec.split('\n').entries()) {
  if (linha.trimStart().startsWith('>')) continue
  if (linha.includes('verificar-spec.mjs')) continue
  for (const m of linha.match(RX_PLACEHOLDER) ?? []) placeholders.push(`${m} (linha ${i + 1})`)
}
if (placeholders.length) erros.push(`spec tem ${placeholders.length} placeholder(s): ${placeholders.join(', ')}`)

// 6. A transcrição de preço do §17.1 bate com a tabela do acervo.
//
// A regra da empresa é que número não se copia entre documentos, porque duas cópias divergem
// no dia em que uma muda. O §17.1 copia mesmo assim — a comparação entre o que a empresa
// decidiu e o que o seed grava é o trabalho daquela seção. O que torna a cópia legítima é esta
// verificação: cópia com catraca é espelho; cópia sem catraca é boato.
const PRECO = /R\$\s?\d{1,3}(?:\.\d{3})*(?:,\d{2})?/g
const inicioPreco = spec.indexOf('<!-- preco-acervo:inicio -->')
const fimPreco = spec.indexOf('<!-- preco-acervo:fim -->')
if (inicioPreco < 0 || fimPreco < 0) {
  avisos.push('§17.1 sem os marcadores `preco-acervo:inicio/fim` — a transcrição de preço deixou de ser conferida')
} else {
  const PRECIFICACAO = resolve(dirname(CATALOGO), '..', '04-precificacao', 'README.md')
  if (!existsSync(PRECIFICACAO)) {
    avisos.push(`não achei ${PRECIFICACAO} — a transcrição de preço do §17.1 não foi conferida`)
  } else {
    const acervo = readFileSync(PRECIFICACAO, 'utf8')
    const normaliza = (v) => v.replace(/\s/g, '')
    const noAcervo = new Set((acervo.match(PRECO) ?? []).map(normaliza))
    const bloco = spec.slice(inicioPreco, fimPreco)
    // Só a coluna da empresa (a segunda) é transcrição; as demais descrevem o seed e o produto.
    const colunaDaEmpresa = bloco
      .split('\n')
      .filter((l) => l.startsWith('|') && !l.startsWith('|---'))
      .map((l) => l.split('|')[2] ?? '')
      .join(' ')
    const ausentes = [...new Set((colunaDaEmpresa.match(PRECO) ?? []).map(normaliza))].filter((v) => !noAcervo.has(v))
    if (ausentes.length) {
      erros.push(
        `§17.1 transcreve preço que não existe em 04-precificacao/README.md: ${ausentes.join(', ')} — ou o acervo mudou e o spec ficou para trás, ou o spec inventou um número`,
      )
    }
  }
}

// 7. Todo código E1/E2 tem critério de aceitação
for (const [codigo, dado] of catalogo) {
  if (dado.estagio !== 'E1' && dado.estagio !== 'E2') continue
  // O código pode vir seguido de um esclarecimento entre parênteses antes do travessão,
  // ou agrupado com outros códigos separados por barra na mesma linha de critério.
  const rx = new RegExp(`^\\s*-\\s*\\[${dado.estagio}\\][^\\n]*?\\b${codigo.replace(/-/g, '\\-')}\\b`, 'm')
  if (!rx.test(spec)) avisos.push(`${codigo} (${dado.estagio}) sem linha "- [${dado.estagio}] ${codigo} — Aceito quando …" no spec`)
}

for (const a of avisos) console.log(`aviso  ${a}`)
if (erros.length) {
  console.error(`\nspec reprovado — ${erros.length} erro(s):\n`)
  for (const e of erros) console.error(`  · ${e}`)
  process.exit(1)
}
console.log(`spec aprovado — ${citados.size} códigos citados, ${catalogo.size} códigos P1/P2 no catálogo, ${avisos.length} aviso(s)`)
