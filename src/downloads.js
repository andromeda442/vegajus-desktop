'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { app, shell } = require('electron')
const { criarTela, ouvir } = require('./telas')
const { caminhoLivre, podeAbrir } = require('./nomes')

const LARGURA = 380
const ALTURA = 124
const DURACAO_MS = 10_000

/** Salva na pasta Downloads, sem sobrescrever, e avisa no canto da janela quando termina. */
function cuidarDosDownloads(sessao, config, janelaPrincipal) {
  const emAndamento = new Set()
  let aviso = null

  sessao.on('will-download', (_evento, item) => {
    const caminho = caminhoLivre(
      app.getPath('downloads'),
      item.getFilename() || 'arquivo',
      (destino) => emAndamento.has(destino) || fs.existsSync(destino)
    )
    emAndamento.add(caminho)
    item.setSavePath(caminho)
    item.once('done', (_fim, estado) => {
      emAndamento.delete(caminho)
      const concluido = estado === 'completed'
      if (concluido && process.platform === 'darwin') app.dock?.downloadFinished(caminho)
      void avisar(caminho, concluido)
    })
  })

  async function avisar(caminho, concluido) {
    const janela = janelaPrincipal()
    if (!janela) return
    fechar()
    const tela = criarTela('aviso.html', config)
    tela.setBackgroundColor('#00000000')
    const posicionar = () => {
      const { width, height } = janela.getContentBounds()
      tela.setBounds({
        x: Math.max(0, width - LARGURA - 12),
        y: Math.max(0, height - ALTURA - 12),
        width: LARGURA,
        height: ALTURA
      })
    }
    const atual = { tela, janela, posicionar, caminho }
    aviso = atual
    await tela.pronta
    if (aviso !== atual || janela.isDestroyed()) return
    tela.webContents.send('casca:dados', {
      nome: path.basename(caminho),
      concluido,
      podeAbrir: concluido && podeAbrir(caminho)
    })
    posicionar()
    janela.contentView.addChildView(tela)
    janela.on('resize', posicionar)
    atual.prazo = setTimeout(fechar, DURACAO_MS)
  }

  function fechar() {
    if (!aviso) return
    const { tela, janela, posicionar, prazo } = aviso
    aviso = null
    clearTimeout(prazo)
    if (!janela.isDestroyed()) {
      janela.off('resize', posicionar)
      janela.contentView.removeChildView(tela)
    }
    if (!tela.webContents.isDestroyed()) tela.webContents.close()
  }

  ouvir('casca:abrir-arquivo', () => {
    if (aviso && podeAbrir(aviso.caminho)) void shell.openPath(aviso.caminho)
    fechar()
  })
  ouvir('casca:mostrar-na-pasta', () => {
    if (aviso) shell.showItemInFolder(aviso.caminho)
    fechar()
  })
  ouvir('casca:fechar-aviso', fechar)
}

module.exports = { cuidarDosDownloads }
