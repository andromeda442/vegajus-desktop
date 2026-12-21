'use strict'
const { contextBridge, ipcRenderer } = require('electron')

/**
 * Tudo o que o site enxerga da casca. Cada pedido devolve `{ credencial }` ou `{ erro }`, com o nome do erro do
 * WebAuthn: um `Error` perderia o nome ao atravessar a ponte.
 */
contextBridge.exposeInMainWorld('vegajusDesktop', {
  digital: {
    disponivel: ipcRenderer.sendSync('digital:disponivel') === true,
    criar: (opcoes) => ipcRenderer.invoke('digital:criar', opcoes),
    assinar: (opcoes) => ipcRenderer.invoke('digital:assinar', opcoes)
  }
})
