'use strict'
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('casca', {
  tentarDeNovo: () => ipcRenderer.send('casca:tentar-de-novo'),
  abrirArquivo: () => ipcRenderer.send('casca:abrir-arquivo'),
  mostrarNaPasta: () => ipcRenderer.send('casca:mostrar-na-pasta'),
  fecharAviso: () => ipcRenderer.send('casca:fechar-aviso'),
  aoReceber: (acao) => ipcRenderer.on('casca:dados', (_evento, dados) => acao(dados))
})
