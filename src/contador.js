'use strict'
const path = require('node:path')
const { app, nativeImage } = require('electron')
const { lerNaoLidas, nomeDoSelo } = require('./nao-lidas')

/**
 * O site põe o total de conversas não lidas no título (`(3) vegajus`); a casca leva o número ao ícone.
 * Assim o site não precisa de ponte com o processo principal.
 */
function mostrarNaoLidas(janela) {
  let atual = 0
  const mostrar = (total) => {
    if (total === atual) return
    atual = total
    if (process.platform === 'darwin') app.dock.setBadge(total ? String(total) : '')
    else if (process.platform === 'win32' && !janela.isDestroyed()) {
      const selo = nomeDoSelo(total)
      janela.setOverlayIcon(
        selo && nativeImage.createFromPath(path.join(__dirname, 'selos', selo)),
        total ? `${total} ${total === 1 ? 'conversa não lida' : 'conversas não lidas'}` : ''
      )
    }
  }
  janela.on('page-title-updated', (_evento, titulo) => mostrar(lerNaoLidas(titulo)))
  janela.on('closed', () => mostrar(0))
}

/**
 * Depois de 5 minutos escondida, o Chromium deixa a página acordar só uma vez por minuto, e o aviso de
 * mensagem atrasaria junto. A página continua sabendo que está escondida.
 */
function manterContagemEmSegundoPlano() {
  app.commandLine.appendSwitch('disable-features', 'IntensiveWakeUpThrottling')
}

module.exports = { mostrarNaoLidas, manterContagemEmSegundoPlano }
