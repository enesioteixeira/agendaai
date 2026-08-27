// CAPTURA DE TELAS DO PAINEL — verificação visual, sem Playwright.
//
// POR QUE EXISTE. Typecheck e teste não veem layout: o cabeçalho da conversa
// colapsando a 1440px e o nome do agente sumindo do estúdio só apareceram em
// captura de tela (spec §11). Este script é o jeito de olhar todas as rotas de
// uma vez, nos dois temas e no celular, sem instalar nada — usa o Chrome da
// máquina pelo protocolo DevTools, via WebSocket nativo do Node 22.
//
// USO (com o `next dev` no ar e o seed aplicado):
//
//   node apps/web/scripts/capturar-telas.cjs <pasta-de-saida> [all|quick|paineis]
//
//   all      — todas as rotas, escuro + claro + celular (padrão)
//   quick    — painel, inbox, agentes, equipe
//   paineis  — as listas com o painel "Novo X" aberto (clica no gatilho antes)
//
// Variáveis: BASE_URL (padrão http://localhost:3000), CHROME (caminho do exe),
// LOGIN_EMAIL / LOGIN_SENHA (padrão: o usuário do seed, ver CLAUDE.md).
//
// Reusa um Chrome já aberto na porta 9223 se houver; senão abre um headless com
// perfil próprio dentro da pasta de saída (o cookie de sessão fica lá).
const { spawn } = require('child_process')
const fs = require('fs')
const path = require('path')

const OUT = path.resolve(process.argv[2] ?? 'capturas')
const MODO = process.argv[3] ?? 'all'
const BASE = process.env.BASE_URL ?? 'http://localhost:3000'
const PORT = 9223
const CHROME =
  process.env.CHROME ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const EMAIL = process.env.LOGIN_EMAIL ?? 'ana@aurora.com.br'
const SENHA = process.env.LOGIN_SENHA ?? 'aurora-local-123'

fs.mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let chrome = { kill() {} }
async function portaAberta() {
  try {
    return (await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok
  } catch {
    return false
  }
}
async function garantirChrome() {
  if (await portaAberta()) return
  chrome = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${path.join(OUT, 'perfil')}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--disable-gpu',
      '--window-size=1440,900',
      'about:blank',
    ],
    { stdio: 'ignore' },
  )
  for (let i = 0; i < 100 && !(await portaAberta()); i++) await sleep(150)
}
process.on('exit', () => chrome.kill())

class CDP {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pend = new Map()
    this.handlers = []
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data)
      if (m.id && this.pend.has(m.id)) {
        const { res, rej } = this.pend.get(m.id)
        this.pend.delete(m.id)
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)
      } else if (m.method) this.handlers.forEach((h) => h(m))
    })
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id
    return new Promise((res, rej) => {
      this.pend.set(id, { res, rej })
      this.ws.send(JSON.stringify({ id, method, params, sessionId }))
    })
  }
  on(fn) {
    this.handlers.push(fn)
  }
}

const ROTAS = [
  ['01-painel', '/painel'],
  ['02-inbox', '/inbox'],
  ['04-clientes', '/clientes'],
  ['05-agentes', '/agentes'],
  ['07-fluxos', '/fluxos'],
  ['09-conhecimento', '/conhecimento'],
  ['10-catalogo', '/catalogo'],
  ['11-pedidos', '/pedidos'],
  ['12-config-equipe', '/configuracoes'],
  ['13-config-plano', '/configuracoes/plano'],
  ['14-config-canais', '/configuracoes/canais'],
  ['16-config-filas', '/configuracoes/atendimento/filas'],
  ['17-config-respostas', '/configuracoes/atendimento/respostas'],
  ['18-config-catalogos', '/configuracoes/atendimento/catalogos'],
  ['19-integracoes', '/integracoes'],
  ['20-404', '/pagina-que-nao-existe'],
  ['21-convite-invalido', '/convite/token-invalido'],
  ['22-cadastro', '/cadastro'],
]
const RAPIDAS = new Set(['01-painel', '02-inbox', '05-agentes', '12-config-equipe'])
const COM_PAINEL = [
  ['p-agentes', '/agentes'],
  ['p-fluxos', '/fluxos'],
  ['p-clientes', '/clientes'],
  ['p-canais', '/configuracoes/canais'],
  ['p-integracoes', '/integracoes'],
  ['p-filas', '/configuracoes/atendimento/filas'],
  ['p-respostas', '/configuracoes/atendimento/respostas'],
  ['p-equipe', '/configuracoes'],
]

async function main() {
  await garantirChrome()
  const ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()
  const ws = new WebSocket(ver.webSocketDebuggerUrl)
  await new Promise((r) => ws.addEventListener('open', r))
  const cdp = new CDP(ws)
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId: S } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
  await cdp.send('Page.enable', {}, S)
  await cdp.send('Runtime.enable', {}, S)

  let aoCarregar = null
  cdp.on((m) => {
    if (m.sessionId === S && m.method === 'Page.loadEventFired' && aoCarregar) {
      aoCarregar()
      aoCarregar = null
    }
  })
  const esperarCarga = (ms = 20000) =>
    new Promise((res) => {
      const t = setTimeout(() => {
        aoCarregar = null
        res()
      }, ms)
      aoCarregar = () => {
        clearTimeout(t)
        res()
      }
    })
  const avaliar = async (expr) =>
    (await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, S))
      .result?.value
  const ir = async (url, assentar = 900) => {
    const p = esperarCarga()
    await cdp.send('Page.navigate', { url: BASE + url }, S)
    await p
    await sleep(assentar)
    return avaliar('location.pathname')
  }
  const foto = async (nome) => {
    const r = await cdp.send('Page.captureScreenshot', { format: 'png' }, S)
    fs.writeFileSync(path.join(OUT, `${nome}.png`), Buffer.from(r.data, 'base64'))
    console.log('ok', nome)
  }
  const viewport = (w, h, mobile = false) =>
    cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }, S)
  const tema = (t) => avaliar(`localStorage.setItem('mensvra:tema','${t}')`)

  await viewport(1440, 900)

  // ── login (o cookie fica no perfil; numa segunda rodada já entra logado)
  let onde = await ir('/login')
  if (onde.startsWith('/login')) {
    await foto('00-login')
    await avaliar(`(function(){
      const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el, v); el.dispatchEvent(new Event('input',{bubbles:true})) }
      set(document.querySelector('input[name=email]'), ${JSON.stringify(EMAIL)})
      set(document.querySelector('input[name=senha]'), ${JSON.stringify(SENHA)})
      document.querySelector('form').requestSubmit()
    })()`)
    for (let i = 0; i < 60; i++) {
      await sleep(500)
      onde = await avaliar('location.pathname')
      if (!onde.startsWith('/login')) break
    }
    console.log('após login:', onde)
  }

  if (MODO === 'paineis') {
    for (const [nome, url] of COM_PAINEL) {
      await ir(url)
      await avaliar(
        `(function(){const b=document.querySelector('button[aria-expanded="false"]'); if(b) b.click()})()`,
      )
      await sleep(500)
      await foto(nome)
    }
    ws.close()
    chrome.kill()
    return
  }

  const dinamicos = {}
  for (const [nome, url] of ROTAS) {
    if (MODO === 'quick' && !RAPIDAS.has(nome)) continue
    await ir(url)
    await foto(nome)
    const primeiro = (prefixo) =>
      avaliar(`(function(){const a=document.querySelector('a[href^="${prefixo}"]');return a?a.getAttribute('href'):null})()`)
    if (url === '/inbox') dinamicos.inbox = await primeiro('/inbox/')
    if (url === '/agentes') dinamicos.agente = await primeiro('/agentes/')
    if (url === '/fluxos') dinamicos.fluxo = await primeiro('/fluxos/')
  }

  if (MODO !== 'quick') {
    if (dinamicos.inbox) (await ir(dinamicos.inbox, 1200), await foto('03-inbox-conversa'))
    if (dinamicos.agente) (await ir(dinamicos.agente, 1200), await foto('06-agente-estudio'))
    if (dinamicos.fluxo) (await ir(dinamicos.fluxo, 2200), await foto('08-fluxo-editor'))

    await tema('claro')
    for (const [nome, url] of [
      ['30-claro-painel', '/painel'],
      ['31-claro-inbox', '/inbox'],
      ['33-claro-plano', '/configuracoes/plano'],
      ['34-claro-login', '/login'],
    ])
      (await ir(url), await foto(nome))
    if (dinamicos.inbox) (await ir(dinamicos.inbox, 1200), await foto('35-claro-conversa'))
    if (dinamicos.fluxo) (await ir(dinamicos.fluxo, 2200), await foto('36-claro-fluxo'))
    await tema('escuro')

    await viewport(390, 844, true)
    for (const [nome, url] of [
      ['40-mob-inbox', '/inbox'],
      ['41-mob-painel', '/painel'],
      ['43-mob-config', '/configuracoes'],
      ['44-mob-login', '/login'],
    ])
      (await ir(url), await foto(nome))
    if (dinamicos.inbox) (await ir(dinamicos.inbox, 1200), await foto('46-mob-conversa'))
    if (dinamicos.fluxo) (await ir(dinamicos.fluxo, 2200), await foto('47-mob-fluxo'))
  }

  ws.close()
  chrome.kill()
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error('ERRO', e)
    chrome.kill()
    process.exit(1)
  },
)
