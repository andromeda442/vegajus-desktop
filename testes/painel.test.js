'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { agente, variante, VARIANTES } = require('../src/variantes')
const { ehInterno, permitida } = require('../src/destinos')
const { destinoDoRetorno, enderecoNosArgumentos } = require('../src/retorno')

const painel = variante('admin')
const dev = variante('adminDesenvolvimento', {})

test('no app do painel só a origem dele abre dentro', () => {
  assert.equal(ehInterno('https://admin.vegajus.com.br/seguranca', painel), true)
  assert.equal(ehInterno('blob:https://admin.vegajus.com.br/3f1c', painel), true)
  for (const url of [
    'https://app.vegajus.com.br/',
    'https://api.vegajus.com.br/api/admin/app',
    'https://vegajus.com.br/',
    'https://admin.vegajus.com.br.golpe.com/',
    'https://admin.vegajus.com.br@golpe.com/',
    'http://admin.vegajus.com.br/',
    'https://vegajus-files-sa-east-1-1.s3.sa-east-1.amazonaws.com/platform-app/x',
    'data:text/html,oi',
    'blob:null/3f1c'
  ])
    assert.equal(ehInterno(url, painel), false, url)
  assert.equal(ehInterno('http://admin.localhost:5175/', dev), true)
  assert.equal(ehInterno('http://localhost:5175/', dev), false)
})

test('o user agent do painel não se confunde com o do app Android nem com o do usuário', () => {
  // O Electron põe o nome do app, sem espaços, no user agent padrão.
  const padrao = 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 VegaJusAdmin/1.0.0 Chrome/156.0.0.0 Electron/45.8.2 Safari/537.36'
  const doPainel = agente(padrao, painel, '1.0.0')
  assert.match(doPainel, /\bVegaJusAdminDesktop\/1\.0\.0$/)
  assert.doesNotMatch(doPainel, /\bVegaJusAdmin\//)
  assert.doesNotMatch(doPainel, /\bVegaJusDesktop\//)
  const comDev = agente(padrao.replace('VegaJusAdmin/', 'VegaJusAdminDev/'), dev, '1.0.0')
  assert.equal(comDev.match(/VegaJus/g).length, 1)
  const doUsuario = agente(padrao.replace('VegaJusAdmin/', 'VegaJus/'), variante('producao'), '1.2.2')
  assert.match(doUsuario, / VegaJusDesktop\/1\.2\.2$/)
  assert.doesNotMatch(doUsuario, /VegaJusAdmin/)
})

test('o painel não recebe endereços de fora', () => {
  assert.equal(enderecoNosArgumentos(['app.exe', 'vegajus://google/entrar', 'null:x'], painel), null)
  assert.equal(destinoDoRetorno('vegajus://google/entrar?code=abc&state=desktop.a', painel), null)
  assert.equal(destinoDoRetorno('null://google/entrar?code=abc&state=desktop.a', painel), null)
})

test('o painel só copia e abre em tela cheia', () => {
  const origem = painel.origemApp
  for (const permissao of ['clipboard-read', 'clipboard-sanitized-write', 'fullscreen'])
    assert.equal(permitida(permissao, origem, origem, painel), true, permissao)
  for (const permissao of ['media', 'geolocation', 'notifications', 'usb'])
    assert.equal(permitida(permissao, origem, origem, painel), false, permissao)
  assert.equal(permitida('clipboard-read', 'https://app.vegajus.com.br', origem, painel), false)
})

test('os apps instalam lado a lado', () => {
  // O ensaio da esteira é a produção de propósito: instala por cima dela, numa máquina descartável.
  const variantes = Object.entries(VARIANTES).filter(([nome]) => nome !== 'ensaio').map(([, config]) => config)
  for (const campo of ['nome', 'appId']) assert.equal(new Set(variantes.map((v) => v[campo])).size, variantes.length, campo)
  // No Windows a pasta de instalação é o nome do pacote.
  assert.notEqual(painel.pacote, variante('producao').pacote)
  assert.notEqual(painel.pacote, dev.pacote)
})

test('a produção do painel não tem DevTools nem aceita outro endereço', () => {
  const env = { VEGAJUS_DEV_ORIGEM: 'http://admin.localhost:5190' }
  assert.equal(painel.ferramentasDev, false)
  assert.equal(variante('admin', env).origemApp, 'https://admin.vegajus.com.br')
  assert.equal(variante('adminDesenvolvimento', env).origemApp, 'http://admin.localhost:5190')
  for (const origem of ['http://localhost:5190', 'https://golpe.com', 'http://admin.localhost.golpe.com:5190'])
    assert.equal(variante('adminDesenvolvimento', { VEGAJUS_DEV_ORIGEM: origem }).origemApp, 'http://admin.localhost:5175', origem)
})
