'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { app, session } = require('electron')
const { PAGINA_DE_DOWNLOAD, ehDaAtualizacao } = require('./destinos')
const { criarTela, ouvir } = require('./telas')
const { maisNova, versaoPublicada } = require('./versoes')

const PRIMEIRA_MS = 15_000
const INTERVALO_MS = 6 * 60 * 60_000
const LIMITE_MS = 15_000
const ADIAR_MS = 3 * 24 * 60 * 60_000
const LARGURA = 380
const ALTURA = 124
const NA_TELA_MS = 30_000

/**
 * Versão nova do app. Windows: baixa e instala sozinho quando a pessoa fecha o app. Mac: sem assinatura não há
 * atualização automática, então só avisa, com o botão que abre a página de download no navegador.
 */
function cuidarDaAtualizacao(config, janelaPrincipal, abrirFora) {
  if (!app.isPackaged || !config.versaoNova) return
  const conferir =
    process.platform === 'darwin'
      ? avisoNoMac(config, janelaPrincipal, abrirFora)
      : process.platform === 'win32' && !config.ferramentasDev
        ? automaticaNoWindows()
        : null
  if (!conferir) return
  // Sem internet ou GitHub fora do ar: fica para a próxima, sem incomodar.
  const tentar = () => conferir().catch((erro) => console.error('Atualização:', erro.message))
  setTimeout(tentar, PRIMEIRA_MS)
  setInterval(tentar, INTERVALO_MS)
}

/** A sessão da atualização só alcança o repositório do app no GitHub. */
function limitarDestinos(sessao) {
  sessao.webRequest.onBeforeRequest(({ url }, responder) => responder({ cancel: !ehDaAtualizacao(url) }))
  return sessao
}

function automaticaNoWindows() {
  const { autoUpdater } = require('electron-updater')
  limitarDestinos(autoUpdater.netSession)
  autoUpdater.logger = null
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  // Quem instalou um candidato (`-rc`) passa para a próxima versão final, nunca para outro candidato.
  autoUpdater.allowPrerelease = false
  autoUpdater.on('error', (erro) => console.error('Atualização:', erro.message))
  return () => autoUpdater.checkForUpdates()
}

function avisoNoMac(config, janelaPrincipal, abrirFora) {
  const sessao = limitarDestinos(session.fromPartition('atualizacao'))
  let aviso = null

  async function conferir() {
    const resposta = await sessao.fetch(config.versaoNova, {
      headers: { accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(LIMITE_MS)
    })
    if (!resposta.ok) throw new Error(`o GitHub respondeu ${resposta.status}`)
    const versao = versaoPublicada(await resposta.json())
    if (maisNova(versao, app.getVersion()) && !estaAdiada(versao)) await avisar(versao)
  }

  async function avisar(versao) {
    const janela = janelaPrincipal()
    if (!janela) return
    fechar()
    const tela = criarTela('atualizacao.html', config)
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
    const atual = { tela, janela, posicionar, versao }
    aviso = atual
    await tela.pronta
    if (aviso !== atual || janela.isDestroyed()) return
    tela.webContents.send('casca:dados', { versao, instalada: app.getVersion() })
    posicionar()
    janela.contentView.addChildView(tela)
    janela.on('resize', posicionar)
    atual.prazo = setTimeout(fechar, NA_TELA_MS)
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

  ouvir('casca:baixar-versao', () => {
    abrirFora(PAGINA_DE_DOWNLOAD)
    fechar()
  })
  ouvir('casca:adiar-versao', () => {
    if (aviso) adiar(aviso.versao)
    fechar()
  })
  return conferir
}

const arquivo = () => path.join(app.getPath('userData'), 'atualizacao.json')

function estaAdiada(versao) {
  try {
    const adiada = JSON.parse(fs.readFileSync(arquivo(), 'utf8'))
    return adiada.versao === versao && Date.now() < adiada.ate
  } catch {
    return false
  }
}

function adiar(versao) {
  try {
    fs.writeFileSync(arquivo(), JSON.stringify({ versao, ate: Date.now() + ADIAR_MS }))
  } catch (erro) {
    console.error('Não foi possível adiar o aviso:', erro.message)
  }
}

module.exports = { cuidarDaAtualizacao }
