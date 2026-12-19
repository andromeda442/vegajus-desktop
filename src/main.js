'use strict'
const { BrowserWindow, Menu, app, dialog, session } = require('electron')
const { variante: nomeDaVariante } = require('../package.json')
const { variante } = require('./variantes')
const { criarNavegacao } = require('./navegacao')
const { restringirPermissoes } = require('./permissoes')
const { cuidarDosDownloads } = require('./downloads')
const { cuidarDaConexao } = require('./conexao')
const { cuidarDaAtualizacao } = require('./atualizacao')
const { lerEstado, lembrarEstado } = require('./estado-janela')
const { montarMenu, menuDeContexto } = require('./menu')
const { registrarEsquema } = require('./telas')

const config = variante(nomeDaVariante)
const PARTICAO = 'persist:vegajus'
const PREFERENCIAS = {
  partition: PARTICAO,
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  webSecurity: true,
  webviewTag: false,
  devTools: config.ferramentasDev
}

let principal = null

// Sem DevTools na produção: também não aceita a depuração remota pela linha de comando.
const depuracaoRemota = ['remote-debugging-port', 'remote-debugging-pipe'].some((nome) =>
  app.commandLine.hasSwitch(nome)
)
if (!config.ferramentasDev && depuracaoRemota) app.exit(1)
else if (!app.requestSingleInstanceLock()) app.quit()
else iniciar()

function iniciar() {
  registrarEsquema()
  app.enableSandbox()
  app.userAgentFallback = `${app.userAgentFallback} VegaJusDesktop/${app.getVersion()}`
  if (process.platform === 'win32') app.setAppUserModelId(app.isPackaged ? 'br.com.vegajus.desktop' : process.execPath)
  // Fora do pacote, o registro apontaria para o Electron genérico.
  if (app.isPackaged) app.setAsDefaultProtocolClient('vegajus')

  const navegacao = criarNavegacao(config, PREFERENCIAS)

  app.on('web-contents-created', (_evento, conteudo) => {
    navegacao.travar(conteudo)
    menuDeContexto(conteudo)
    conteudo.on('will-prevent-unload', (evento) => {
      if (confirmarSaida(conteudo)) evento.preventDefault()
    })
  })

  // Segunda abertura (no Windows o `vegajus://` também chega por aqui).
  app.on('second-instance', trazerParaFrente)
  // Mac: `vegajus://…`. Por enquanto só traz a janela; a fase 2 lê o endereço no login com Google.
  app.on('open-url', (evento) => {
    evento.preventDefault()
    if (app.isReady()) trazerParaFrente()
  })
  app.on('activate', trazerParaFrente)
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.whenReady().then(() => {
    const sessao = session.fromPartition(PARTICAO)
    restringirPermissoes(sessao, config)
    cuidarDosDownloads(sessao, config, () => principal)
    // No Mac o corretor é o do sistema, que reconhece o idioma sozinho.
    if (process.platform !== 'darwin') sessao.setSpellCheckerLanguages(['pt-BR'])
    app.setAboutPanelOptions({
      applicationName: 'VegaJus',
      applicationVersion: app.getVersion(),
      copyright: 'VegaJus'
    })
    Menu.setApplicationMenu(montarMenu(config, navegacao.abrirFora))
    criarJanela()
    cuidarDaAtualizacao(config, () => principal, navegacao.abrirFora)
  })
}

function criarJanela() {
  const { limites, maximizada } = lerEstado()
  principal = new BrowserWindow({
    ...limites,
    minWidth: 480,
    minHeight: 480,
    title: 'VegaJus',
    backgroundColor: '#0A0B0D',
    webPreferences: PREFERENCIAS
  })
  if (maximizada) principal.maximize()
  lembrarEstado(principal)
  principal.on('page-title-updated', (evento) => evento.preventDefault())
  principal.on('closed', () => {
    principal = null
    // Relatório ou pagamento dependem da janela que os abriu.
    for (const janela of BrowserWindow.getAllWindows()) janela.close()
  })
  cuidarDaConexao(principal, config)
  // A falha é tratada em `cuidarDaConexao`.
  principal.loadURL(config.inicio).catch(() => {})
}

function trazerParaFrente() {
  if (!app.isReady()) return
  if (!principal) return criarJanela()
  if (principal.isMinimized()) principal.restore()
  principal.show()
  principal.focus()
  app.focus({ steal: true })
}

function confirmarSaida(conteudo) {
  const opcoes = {
    type: 'question',
    message: 'Sair sem salvar?',
    detail: 'As alterações que você não salvou serão perdidas.',
    buttons: ['Continuar editando', 'Sair sem salvar'],
    defaultId: 0,
    cancelId: 0
  }
  const janela = BrowserWindow.fromWebContents(conteudo)
  const escolha = janela
    ? dialog.showMessageBoxSync(janela, opcoes)
    : dialog.showMessageBoxSync(opcoes)
  return escolha === 1
}
