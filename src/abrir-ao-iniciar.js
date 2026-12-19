'use strict'
const { app } = require('electron')

const ID = 'abrir-ao-iniciar'

/** Estado real no sistema: a pessoa também pode mudar em Itens de Início (Mac) ou no Gerenciador de Tarefas. */
function ligado() {
  const { openAtLogin, executableWillLaunchAtLogin } = app.getLoginItemSettings()
  return process.platform === 'win32' ? openAtLogin && executableWillLaunchAtLogin : openAtLogin
}

function itemAbrirAoIniciar() {
  return {
    id: ID,
    label: 'Abrir ao iniciar o computador',
    type: 'checkbox',
    // Fora do pacote, o registro apontaria para o Electron genérico.
    enabled: app.isPackaged,
    checked: app.isPackaged && ligado(),
    click: (item) => {
      // Parte do sistema, e não da marca do item, que pode estar velha.
      app.setLoginItemSettings({ openAtLogin: !ligado() })
      item.checked = ligado()
    }
  }
}

/** Quem muda nos ajustes do sistema sai do app: relê o estado na volta. */
function acompanharSistema(menu) {
  if (!app.isPackaged) return
  app.on('browser-window-focus', () => {
    menu.getMenuItemById(ID).checked = ligado()
  })
}

module.exports = { itemAbrirAoIniciar, acompanharSistema }
