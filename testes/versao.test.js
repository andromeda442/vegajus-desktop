'use strict'
// Uma versão só para os quatro apps (decisão de 22/12/2026): VegaJus e VegaJus Admin, no Windows e no Mac, saem com o
// mesmo número, que é também o do Android. Este teste falha se alguma fonte divergir.
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const pacote = require('../package.json')
const trava = require('../package-lock.json')
const { agente, variante, VARIANTES } = require('../src/variantes')

const CONFIG = path.join(__dirname, '..', 'electron-builder.config.js')

/** A configuração do empacotador como a esteira a lê, com `VARIANTE` (e, se houver, `VERSAO`) no ambiente. */
function configuracao(nome, versao) {
  const antes = { VARIANTE: process.env.VARIANTE, VERSAO: process.env.VERSAO }
  process.env.VARIANTE = nome
  if (versao) process.env.VERSAO = versao
  else delete process.env.VERSAO
  delete require.cache[CONFIG]
  try {
    return require(CONFIG)
  } finally {
    for (const [chave, valor] of Object.entries(antes))
      if (valor === undefined) delete process.env[chave]
      else process.env[chave] = valor
    delete require.cache[CONFIG]
  }
}

/** Nome do arquivo que o electron-builder gera a partir do `artifactName`. */
function nomeDoArquivo(modelo, config, extras) {
  const valores = { productName: config.productName, version: pacote.version, ...extras }
  return modelo.replace(/\$\{(\w+)\}/g, (_, chave) => valores[chave])
}

test('package.json e package-lock.json têm a mesma versão, sem número à parte para o painel', () => {
  assert.match(pacote.version, /^\d+\.\d+\.\d+$/)
  assert.equal(trava.version, pacote.version)
  assert.equal(trava.packages[''].version, pacote.version)
  assert.equal(Object.hasOwn(pacote, 'versaoPainel'), false)
})

test('todas as variantes saem com a versão do package.json', () => {
  for (const nome of Object.keys(VARIANTES)) {
    const config = configuracao(nome)
    // Sem `version` no extraMetadata, vale a do package.json.
    assert.equal(config.extraMetadata.version, undefined, nome)
    assert.equal(config.extraMetadata.variante, nome)
  }
  // Só a esteira passa outra (`1.4.0-rc.1`), e vale para qualquer variante.
  assert.equal(configuracao('admin', '1.4.0-rc.1').extraMetadata.version, '1.4.0-rc.1')
})

test('os arquivos dos dois apps levam a mesma versão no nome', () => {
  const v = pacote.version
  const usuario = configuracao('producao')
  const painel = configuracao('admin')
  const nomes = [usuario, painel].flatMap((config) => [
    nomeDoArquivo(config.mac.artifactName, config, { arch: 'arm64', ext: 'dmg' }),
    nomeDoArquivo(config.mac.artifactName, config, { arch: 'x64', ext: 'dmg' }),
    nomeDoArquivo(config.win.artifactName, config, { arch: 'x64', ext: 'exe' })
  ])
  assert.deepEqual(nomes, [
    `VegaJus-${v}-mac-arm64.dmg`,
    `VegaJus-${v}-mac-x64.dmg`,
    `VegaJus-${v}-windows-x64.exe`,
    `VegaJus-Admin-${v}-mac-arm64.dmg`,
    `VegaJus-Admin-${v}-mac-x64.dmg`,
    `VegaJus-Admin-${v}-windows-x64.exe`
  ])
})

test('o user agent dos dois apps mostra a mesma versão', () => {
  const padrao = (nome) => `Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 ${nome}/${pacote.version} Chrome/156.0.0.0 Electron/45.8.2 Safari/537.36`
  assert.match(agente(padrao('VegaJus'), variante('producao'), pacote.version), new RegExp(` VegaJusDesktop/${pacote.version}$`))
  assert.match(agente(padrao('VegaJusAdmin'), variante('admin'), pacote.version), new RegExp(` VegaJusAdminDesktop/${pacote.version}$`))
})

test('só o app do usuário se atualiza sozinho, pela API; nenhum consulta o GitHub', () => {
  assert.deepEqual(configuracao('producao').publish, {
    provider: 'generic',
    url: 'https://api.vegajus.com.br/api/public/apps/windows-x64/update/',
    channel: 'latest'
  })
  for (const nome of ['admin', 'adminDesenvolvimento', 'desenvolvimento']) assert.equal(configuracao(nome).publish, null, nome)
  for (const [nome, config] of Object.entries(VARIANTES))
    assert.doesNotMatch(JSON.stringify(config), /github/i, nome)
})
