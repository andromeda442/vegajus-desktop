'use strict'
const { criarTela, ouvir } = require('./telas')
const { ehInterno } = require('./destinos')

const CANCELADA = -3
const SEM_REDE = new Set([-21, -105, -106, -137])

/** Cobre a janela com a tela da casca quando o site não abre, no lugar da página de erro do Chromium. */
function cuidarDaConexao(janela, config) {
  const { webContents } = janela
  let tela = null
  let endereco = config.inicio

  const ocupar = () => {
    const { width, height } = janela.getContentBounds()
    tela?.setBounds({ x: 0, y: 0, width, height })
  }

  async function mostrar(motivo) {
    if (!tela) {
      tela = criarTela('sem-conexao.html', config)
      tela.setBackgroundColor('#0A0B0D')
      ocupar()
      janela.contentView.addChildView(tela)
      janela.on('resize', ocupar)
    }
    const atual = tela
    await atual.pronta
    if (tela !== atual) return
    atual.webContents.send('casca:dados', motivo)
    atual.webContents.focus()
  }

  function esconder() {
    if (!tela) return
    janela.off('resize', ocupar)
    janela.contentView.removeChildView(tela)
    tela.webContents.close()
    tela = null
    webContents.focus()
  }

  let falhou = false
  webContents.on('did-start-navigation', (detalhes) => {
    if (detalhes.isMainFrame && !detalhes.isSameDocument) falhou = false
  })
  webContents.on('did-fail-load', (_evento, codigo, _descricao, url, quadroPrincipal) => {
    if (!quadroPrincipal || codigo === CANCELADA) return
    falhou = true
    if (ehInterno(url, config)) endereco = url
    void mostrar(SEM_REDE.has(codigo) ? 'rede' : 'servidor')
  })
  webContents.on('did-navigate', (_evento, url, resposta) => {
    if (resposta < 500) return
    falhou = true
    endereco = url
    void mostrar('servidor')
  })
  webContents.on('did-finish-load', () => {
    if (!falhou) esconder()
  })
  webContents.on('render-process-gone', (_evento, { reason }) => {
    if (reason === 'clean-exit') return
    endereco = ehInterno(webContents.getURL(), config) ? webContents.getURL() : config.inicio
    void mostrar('travou')
  })

  const tentar = (remetente) => {
    // A falha já chega por `did-fail-load`; a promessa rejeitada não precisa de outro tratamento.
    if (tela && remetente === tela.webContents) webContents.loadURL(endereco).catch(() => {})
  }
  ouvir('casca:tentar-de-novo', tentar)
}

module.exports = { cuidarDaConexao }
