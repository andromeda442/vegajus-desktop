'use strict'
const { shell } = require('electron')
const {
  ehDaMeta,
  ehInterno,
  ehJanelaEmBranco,
  ehLoginDaMeta,
  enderecoExterno
} = require('./destinos')

const REPETIDO_MS = 1500
const ESPERA_JANELA_MS = 1200
const TAMANHO_JANELA = { width: 1100, height: 820 }

/** Trava a janela nos endereços do VegaJus; qualquer outro destino vai para o navegador do sistema. */
function criarNavegacao(config, preferencias) {
  let ultimo = { url: null, quando: 0 }

  function abrirFora(endereco) {
    const url = enderecoExterno(endereco)
    if (!url) return
    // O pagamento tenta `window.open` e, bloqueado, `location.assign`: o mesmo destino abriria duas vezes.
    const agora = Date.now()
    if (ultimo.url === url && agora - ultimo.quando < REPETIDO_MS) return
    ultimo = { url, quando: agora }
    shell.openExternal(url).catch((erro) => console.error('Link externo:', erro.message))
  }

  function travar(conteudo) {
    const barrar = (evento) => {
      if (!evento.isMainFrame || ehInterno(evento.url, config)) return
      if (conteudo.loginDaMeta && ehDaMeta(evento.url)) return
      evento.preventDefault()
      abrirFora(evento.url)
      // Janela que nasceu em branco só para levar a outro site não tem mais o que mostrar.
      if (conteudo.abertaEmBranco && ehJanelaEmBranco(conteudo.getURL())) conteudo.close()
    }
    conteudo.on('will-navigate', barrar)
    conteudo.on('will-redirect', barrar)
    conteudo.on('will-attach-webview', (evento) => evento.preventDefault())

    conteudo.setWindowOpenHandler(({ url, features }) => {
      const emBranco = ehJanelaEmBranco(url)
      const meta = !config.painel && ehLoginDaMeta(url) && ehInterno(conteudo.getURL(), config)
      if (!emBranco && !meta && !ehInterno(url, config)) {
        abrirFora(url)
        return { action: 'deny' }
      }
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          // Sem tamanho pedido pelo app, o padrão do Electron (800 × 600) cortaria o relatório.
          ...(/\bwidth=/.test(features) ? {} : TAMANHO_JANELA),
          show: !emBranco,
          backgroundColor: '#FFFFFF',
          webPreferences: preferencias
        }
      }
    })
    conteudo.on('did-create-window', (filha, { url }) => {
      if (ehLoginDaMeta(url)) return identificarLoginDaMeta(filha)
      if (!ehJanelaEmBranco(url)) return
      filha.webContents.abertaEmBranco = true
      // Aparece quando o app escreve nela; a que só leva a outro site fecha antes de piscar na tela.
      const mostrar = () => {
        clearTimeout(prazo)
        if (!filha.isDestroyed() && !filha.isVisible()) filha.show()
      }
      const prazo = setTimeout(mostrar, ESPERA_JANELA_MS)
      filha.webContents.once('page-title-updated', mostrar)
      filha.once('closed', () => clearTimeout(prazo))
    })
  }

  /** Sem barra de endereço, o título diz em que site a pessoa está digitando a senha. */
  function identificarLoginDaMeta(janela) {
    const conteudo = janela.webContents
    conteudo.loginDaMeta = true
    const intitular = () => {
      const { host } = new URL(conteudo.getURL())
      if (host) janela.setTitle(`${host} — ${conteudo.getTitle()}`)
    }
    conteudo.on('did-navigate', intitular)
    janela.on('page-title-updated', (evento) => {
      evento.preventDefault()
      intitular()
    })
  }

  return { travar, abrirFora }
}

module.exports = { criarNavegacao }
