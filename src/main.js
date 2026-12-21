'use strict'
const { BrowserWindow, Menu, app, dialog, session } = require('electron')
const { variante: nomeDaVariante } = require('../package.json')
const { agente, variante } = require('./variantes')
const { criarNavegacao } = require('./navegacao')
const { restringirPermissoes } = require('./permissoes')
const { cuidarDosDownloads } = require('./downloads')
const { cuidarDaConexao } = require('./conexao')
const { cuidarDaAtualizacao } = require('./atualizacao')
const { lerEstado, lembrarEstado } = require('./estado-janela')
const { montarMenu, menuDeContexto } = require('./menu')
const { mostrarNaoLidas, manterContagemEmSegundoPlano } = require('./contador')
const { cuidarDaDigital, temDigital, PRELOAD } = require('./digital-ipc')
const { registrarEsquema } = require('./telas')
const { destinoDoRetorno, enderecoNosArgumentos } = require('./retorno')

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
// Retorno do Google que chegou antes de haver janela.
let retorno = null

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
  if (!config.painel) manterContagemEmSegundoPlano()
  app.userAgentFallback = agente(app.userAgentFallback, config, app.getVersion())
  if (process.platform === 'win32') app.setAppUserModelId(app.isPackaged ? config.appId : process.execPath)
  // Fora do pacote, o registro apontaria para o Electron genérico.
  if (app.isPackaged && config.esquema) app.setAsDefaultProtocolClient(config.esquema)

  const navegacao = criarNavegacao(config, PREFERENCIAS)

  app.on('web-contents-created', (_evento, conteudo) => {
    navegacao.travar(conteudo)
    menuDeContexto(conteudo)
    conteudo.on('will-prevent-unload', (evento) => {
      if (confirmarSaida(conteudo)) evento.preventDefault()
    })
  })

  // `vegajus://…`: no Windows, pelos argumentos desta abertura ou da segunda; no Mac, por `open-url`.
  if (process.platform !== 'darwin') retorno = destinoDoRetorno(enderecoNosArgumentos(process.argv, config), config)
  app.on('second-instance', (_evento, argumentos) => receberEndereco(enderecoNosArgumentos(argumentos, config)))
  app.on('open-url', (evento, endereco) => {
    evento.preventDefault()
    receberEndereco(endereco)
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
      applicationName: config.nome,
      applicationVersion: app.getVersion(),
      copyright: 'VegaJus'
    })
    Menu.setApplicationMenu(montarMenu(config, navegacao.abrirFora))
    cuidarDaDigital(config, () => principal)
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
    title: config.nome,
    backgroundColor: '#0A0B0D',
    // Só esta janela fala com a casca; as que o site abre ficam sem ponte.
    webPreferences: temDigital(config) ? { ...PREFERENCIAS, preload: PRELOAD } : PREFERENCIAS
  })
  if (maximizada) principal.maximize()
  lembrarEstado(principal)
  if (!config.painel) mostrarNaoLidas(principal)
  principal.on('page-title-updated', (evento) => evento.preventDefault())
  principal.on('closed', () => {
    principal = null
    // Relatório ou pagamento dependem da janela que os abriu.
    for (const janela of BrowserWindow.getAllWindows()) janela.close()
  })
  cuidarDaConexao(principal, config)
  abrir(retorno ?? config.inicio)
  retorno = null
}

// A falha é tratada em `cuidarDaConexao`.
function abrir(endereco) {
  principal.loadURL(endereco).catch(() => {})
}

/** Retorno válido do Google abre a página que o conclui; qualquer outro endereço só traz a janela. */
function receberEndereco(endereco) {
  const destino = destinoDoRetorno(endereco, config)
  if (destino && app.isReady() && principal) abrir(destino)
  else if (destino) retorno = destino
  trazerParaFrente()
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
