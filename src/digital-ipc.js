'use strict'
const fs = require('node:fs/promises')
const path = require('node:path')
const { app, dialog, ipcMain, safeStorage, systemPreferences } = require('electron')
const { criarDigital } = require('./digital')
const { doApp } = require('./destinos')

/** Só no app do usuário e no Mac. No Windows vale o Windows Hello, direto no Chromium; o painel não usa a digital. */
const temDigital = (config) => process.platform === 'darwin' && !config.painel
const PRELOAD = path.join(__dirname, 'digital-preload.js')

/** Chaves privadas cifradas pelas Chaves do Mac. A primeira cifra é que toca as Chaves: nada disso roda ao abrir o app. */
function criarCofre(arquivo) {
  return {
    async ler() {
      try {
        const lista = JSON.parse(await fs.readFile(arquivo, 'utf8'))
        return Array.isArray(lista) ? lista : []
      } catch (erro) {
        if (erro.code === 'ENOENT' || erro instanceof SyntaxError) return []
        throw erro
      }
    },
    async gravar(lista) {
      const novo = `${arquivo}.novo`
      await fs.writeFile(novo, JSON.stringify(lista), { mode: 0o600 })
      await fs.rename(novo, arquivo)
    },
    async cifrar(texto) {
      if (!(await safeStorage.isAsyncEncryptionAvailable())) throw new Error('Chaves do Mac indisponíveis.')
      return (await safeStorage.encryptStringAsync(texto)).toString('base64')
    },
    async decifrar(cifrado) {
      return (await safeStorage.decryptStringAsync(Buffer.from(cifrado, 'base64'))).result
    }
  }
}

/** Atende só o quadro principal da janela principal, e só na origem do app. */
function cuidarDaDigital(config, janela) {
  if (!temDigital(config)) return
  const digital = criarDigital({
    origem: config.origemApp,
    cofre: criarCofre(path.join(app.getPath('userData'), 'digital.json')),
    confirmar: (motivo) => systemPreferences.promptTouchID(motivo),
    escolher: async (nomes) => {
      const { response } = await dialog.showMessageBox(janela(), {
        type: 'question',
        message: 'Entrar com qual conta?',
        buttons: [...nomes, 'Cancelar'],
        defaultId: 0,
        cancelId: nomes.length
      })
      return response < nomes.length ? response : -1
    }
  })
  const confiavel = ({ sender, senderFrame }) =>
    !!senderFrame &&
    sender === janela()?.webContents &&
    senderFrame === sender.mainFrame &&
    doApp(senderFrame.url, config)

  ipcMain.on('digital:disponivel', (evento) => {
    evento.returnValue = confiavel(evento) && systemPreferences.canPromptTouchID()
  })
  const atender = (canal, acao) =>
    ipcMain.handle(canal, async (evento, opcoes) => {
      if (!confiavel(evento)) return { erro: 'SecurityError' }
      if (!systemPreferences.canPromptTouchID()) return { erro: 'NotSupportedError' }
      try {
        return { credencial: await acao(opcoes) }
      } catch (erro) {
        // O nome basta à página; o motivo fica aqui, sem o conteúdo do pedido.
        console.error('Digital:', erro.name, erro.message)
        return { erro: erro.name }
      }
    })
  atender('digital:criar', digital.criar)
  atender('digital:assinar', digital.assinar)
}

module.exports = { cuidarDaDigital, temDigital, PRELOAD }
