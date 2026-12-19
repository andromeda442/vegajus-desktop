'use strict'

/** Total de não lidas no começo do título, ou 0. O formato é o de `use-unread-title.ts`, no web client. */
function lerNaoLidas(titulo) {
  const [, numero] = /^\((\d{1,4})\) /.exec(titulo) ?? []
  return Number(numero ?? 0)
}

/** Arquivo em `src/selos/` para o ícone da barra de tarefas do Windows, que não escreve números. */
function nomeDoSelo(total) {
  if (!total) return null
  return total > 9 ? '9mais.png' : `${total}.png`
}

module.exports = { lerNaoLidas, nomeDoSelo }
