'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { app, screen } = require('electron')

const PADRAO = { width: 1360, height: 860 }
const arquivo = () => path.join(app.getPath('userData'), 'janela.json')

/** Tamanho e posição da última abertura; ignora a posição se aquele monitor não existe mais. */
function lerEstado() {
  let salvo
  try {
    salvo = JSON.parse(fs.readFileSync(arquivo(), 'utf8'))
  } catch {
    return { limites: PADRAO, maximizada: false }
  }
  const { x, y, width, height } = salvo.limites ?? {}
  if (![x, y, width, height].every(Number.isInteger))
    return { limites: PADRAO, maximizada: false }
  const area = screen.getDisplayMatching({ x, y, width, height }).workArea
  const visivel =
    x + 100 < area.x + area.width &&
    x + width - 100 > area.x &&
    y >= area.y - 10 &&
    y + 60 < area.y + area.height
  return {
    limites: visivel ? { x, y, width, height } : { width, height },
    maximizada: salvo.maximizada === true
  }
}

function lembrarEstado(janela) {
  const salvar = () => {
    try {
      fs.writeFileSync(
        arquivo(),
        JSON.stringify({ limites: janela.getNormalBounds(), maximizada: janela.isMaximized() })
      )
    } catch (erro) {
      console.error('Não foi possível guardar a posição da janela:', erro.message)
    }
  }
  let espera
  const agendar = () => {
    clearTimeout(espera)
    espera = setTimeout(salvar, 400)
  }
  janela.on('resize', agendar)
  janela.on('move', agendar)
  janela.on('close', () => {
    clearTimeout(espera)
    salvar()
  })
}

module.exports = { lerEstado, lembrarEstado }
