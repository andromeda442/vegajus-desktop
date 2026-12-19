'use strict'
const fs = require('node:fs/promises')
const path = require('node:path')
const { WebContentsView, ipcMain, protocol, session } = require('electron')

/**
 * Telas da própria casca (sem conexão, aviso de download e versão nova). Vivem numa sessão separada e no esquema
 * `casca://`, que a sessão do site não conhece: o site não abre, não lê nem conversa com elas.
 */
const PASTA = path.join(__dirname, 'casca')
const ARQUIVOS = {
  '/sem-conexao.html': 'text/html; charset=utf-8',
  '/sem-conexao.js': 'text/javascript; charset=utf-8',
  '/aviso.html': 'text/html; charset=utf-8',
  '/aviso.js': 'text/javascript; charset=utf-8',
  '/atualizacao.html': 'text/html; charset=utf-8',
  '/atualizacao.js': 'text/javascript; charset=utf-8',
  '/casca.css': 'text/css; charset=utf-8'
}
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

function registrarEsquema() {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'casca', privileges: { standard: true, secure: true } }
  ])
}

function sessaoDaCasca() {
  const sessao = session.fromPartition('casca')
  if (sessao.protocol.isProtocolHandled('casca')) return sessao
  sessao.protocol.handle('casca', async (pedido) => {
    const { host, pathname } = new URL(pedido.url)
    if (host !== 'local' || !Object.hasOwn(ARQUIVOS, pathname))
      return new Response('Não encontrado', { status: 404 })
    return new Response(await fs.readFile(path.join(PASTA, pathname.slice(1))), {
      headers: { 'content-type': ARQUIVOS[pathname], 'content-security-policy': CSP }
    })
  })
  sessao.setPermissionCheckHandler(() => false)
  sessao.setPermissionRequestHandler((_conteudo, _permissao, responder) => responder(false))
  return sessao
}

function criarTela(pagina, config) {
  const tela = new WebContentsView({
    webPreferences: {
      session: sessaoDaCasca(),
      preload: path.join(PASTA, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      devTools: config.ferramentasDev
    }
  })
  tela.pronta = tela.webContents.loadURL(`casca://local/${pagina}`)
  return tela
}

/** Só as telas da casca usam este canal; mensagem de qualquer outra origem é descartada. */
function ouvir(canal, acao) {
  ipcMain.on(canal, (evento, ...argumentos) => {
    const origem = evento.senderFrame ? new URL(evento.senderFrame.url) : null
    if (origem?.protocol === 'casca:' && origem.host === 'local')
      acao(evento.sender, ...argumentos)
  })
}

module.exports = { registrarEsquema, criarTela, ouvir }
