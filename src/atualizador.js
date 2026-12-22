'use strict'

/**
 * Configuração do `electron-updater` no Windows, sem depender do Electron: o teste com o atualizador de verdade
 * (`testes/atualizacao-real.js`) usa esta mesma função.
 */
function configurarAtualizador(atualizador, config) {
  // A rota da variante vale mais que o `app-update.yml` gravado no instalador.
  atualizador.setFeedURL({ provider: 'generic', url: config.atualizacaoWindows, channel: 'latest' })
  // O `.exe` chega por um redirecionamento para um link assinado de 5 minutos, que não serve o `.blockmap` nem
  // pedidos em faixas: baixa o arquivo inteiro, sempre conferido pelo SHA-512 do `latest.yml`.
  atualizador.disableDifferentialDownload = true
  atualizador.disableWebInstaller = true
  atualizador.autoDownload = true
  atualizador.autoInstallOnAppQuit = true
  // Quem instalou um candidato (`-rc`) passa para a próxima versão final, nunca para outro candidato.
  atualizador.allowPrerelease = false
  return atualizador
}

module.exports = { configurarAtualizador }
