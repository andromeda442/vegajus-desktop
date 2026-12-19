'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { lerNaoLidas, nomeDoSelo } = require('../src/nao-lidas')
const { permitida } = require('../src/permissoes')
const { variante } = require('../src/variantes')

const producao = variante('producao')
const APP = producao.origemApp

test('lê o total de não lidas só no começo do título', () => {
  for (const [titulo, total] of [
    ['(3) vegajus', 3],
    ['(120) vegajus', 120],
    ['vegajus', 0],
    ['', 0],
    ['Processo (3) vegajus', 0],
    ['(3)vegajus', 0],
    ['(-1) vegajus', 0],
    ['(99999) vegajus', 0]
  ])
    assert.equal(lerNaoLidas(titulo), total, titulo)
})

test('todo total tem selo no Windows, e zero não tem', () => {
  assert.equal(nomeDoSelo(0), null)
  for (let total = 1; total <= 12; total++)
    assert.ok(fs.existsSync(path.join(__dirname, '../src/selos', nomeDoSelo(total))), String(total))
  assert.equal(nomeDoSelo(10), '9mais.png')
})

test('notificação só para a origem do app', () => {
  assert.equal(permitida('notifications', `${APP}/`, `${APP}/inbox`, producao), true)
  for (const origem of ['https://www.youtube-nocookie.com/', 'https://golpe.com/', '', undefined])
    assert.equal(permitida('notifications', origem, `${APP}/inbox`, producao), false, origem)
})

test('tela cheia para o app e para o player dentro dele', () => {
  const player = 'https://www.youtube-nocookie.com/embed/abc?rel=0'
  assert.equal(permitida('fullscreen', `${APP}/inbox`, `${APP}/inbox`, producao), true)
  assert.equal(permitida('fullscreen', player, `${APP}/academy`, producao), true)
  assert.equal(permitida('fullscreen', player, 'https://www.facebook.com/dialog/oauth', producao), false)
  assert.equal(permitida('fullscreen', player, undefined, producao), false)
  assert.equal(permitida('fullscreen', 'https://www.youtube.com/embed/abc', `${APP}/academy`, producao), false)
  assert.equal(permitida('media', player, `${APP}/academy`, producao), false)
  assert.equal(permitida('usb', APP, APP, producao), false)
})
