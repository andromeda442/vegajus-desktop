'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { variante } = require('../src/variantes')
const { destinoDoRetorno, enderecoNosArgumentos } = require('../src/retorno')

const producao = variante('producao')
const dev = variante('desenvolvimento', {})
const STATE = 'desktop.djF8MTIz.a1b2c3'

test('leva cada fluxo à sua página de retorno, na origem do app', () => {
  assert.equal(
    destinoDoRetorno(`vegajus://google/entrar?code=4%2F0Ab_c-d&state=${STATE}`, producao),
    `https://app.vegajus.com.br/entrar/google/retorno?code=4%2F0Ab_c-d&state=${STATE}`
  )
  assert.equal(
    destinoDoRetorno('vegajus://google/integracoes?code=abc&state=desktop.ads.x.y', producao),
    'https://app.vegajus.com.br/integracoes/google/retorno?code=abc&state=desktop.ads.x.y'
  )
  assert.equal(
    destinoDoRetorno(`vegajus-dev://google/entrar?error=access_denied&state=${STATE}`, dev),
    `http://localhost:5175/entrar/google/retorno?error=access_denied&state=${STATE}`
  )
})

test('recusa tudo o que não é um retorno no formato exato', () => {
  const certo = `code=abc&state=${STATE}`
  for (const endereco of [
    undefined,
    null,
    '',
    'vegajus:',
    'vegajus://teste',
    'vegajus://google',
    'vegajus://google/',
    `vegajus://google/entrar/?${certo}`,
    `vegajus://google/configuracoes?${certo}`,
    `vegajus://google/entrar/..?${certo}`,
    `vegajus://google//golpe.com?${certo}`,
    `vegajus://golpe.com/entrar?${certo}`,
    `vegajus://google/constructor?${certo}`,
    `vegajus:///google/entrar?${certo}`,
    `vegajus:google/entrar?${certo}`,
    `vegajus://u:s@google/entrar?${certo}`,
    `vegajus://google:99/entrar?${certo}`,
    `vegajus://google/entrar?${certo}#x`,
    `https://google/entrar?${certo}`,
    `javascript://google/entrar?${certo}`,
    // Esquema da outra variante.
    `vegajus-dev://google/entrar?${certo}`,
    // Parâmetros a mais, repetidos, ausentes ou contraditórios.
    'vegajus://google/entrar?code=abc',
    `vegajus://google/entrar?state=${STATE}`,
    'vegajus://google/entrar?code=abc&state=djF8.a1',
    'vegajus://google/entrar?code=abc&state=desktop.',
    `vegajus://google/entrar?code=&state=${STATE}`,
    `vegajus://google/entrar?${certo}&code=outro`,
    `vegajus://google/entrar?${certo}&state=${STATE}`,
    `vegajus://google/entrar?${certo}&returnTo=https://golpe.com`,
    `vegajus://google/entrar?${certo}&__proto__=x`,
    `vegajus://google/entrar?${certo}&error=access_denied`,
    // Conteúdo fora do alfabeto esperado.
    `vegajus://google/entrar?code=%3Cscript%3E&state=${STATE}`,
    `vegajus://google/entrar?code=abc%0A&state=${STATE}`,
    `vegajus://google/entrar?error=Clique%20aqui&state=${STATE}`,
    // Tamanho.
    `vegajus://google/entrar?code=${'a'.repeat(513)}&state=${STATE}`,
    `vegajus://google/entrar?code=abc&state=desktop.${'a'.repeat(1501)}`,
    `vegajus://google/entrar?code=${'a'.repeat(512)}&state=desktop.${'a'.repeat(1500)}`
  ])
    assert.equal(destinoDoRetorno(endereco, producao), null, String(endereco))
})

test('acha o endereço entre os argumentos do Windows', () => {
  const endereco = `vegajus://google/entrar?code=abc&state=${STATE}`
  assert.equal(enderecoNosArgumentos(['C:\\VegaJus.exe', '--allow-file-access', endereco], producao), endereco)
  assert.equal(enderecoNosArgumentos(['C:\\VegaJus.exe', 'vegajus-dev://x'], producao), null)
  assert.equal(enderecoNosArgumentos(['C:\\VegaJus.exe'], producao), null)
})

test('só a variante de desenvolvimento aceita outro endereço local', () => {
  const env = { VEGAJUS_DEV_ORIGEM: 'http://localhost:5190' }
  assert.equal(variante('desenvolvimento', env).origemApp, 'http://localhost:5190')
  assert.equal(variante('desenvolvimento', env).inicio, 'http://localhost:5190/')
  assert.equal(variante('producao', env).origemApp, 'https://app.vegajus.com.br')
  assert.equal(variante('desconhecida', env).origemApp, 'https://app.vegajus.com.br')
  for (const origem of ['https://golpe.com', 'http://localhost.golpe.com:5190', 'http://localhost:5190@golpe.com', 'x'])
    assert.equal(variante('desenvolvimento', { VEGAJUS_DEV_ORIGEM: origem }).origemApp, 'http://localhost:5175', origem)
})
