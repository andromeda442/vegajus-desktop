'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { ehDaAtualizacao, ehInterno, enderecoExterno, PAGINA_DE_DOWNLOAD } = require('../src/destinos')
const { variante } = require('../src/variantes')
const { maisNova, versaoPublicada } = require('../src/versoes')

test('compara versões, com a final depois dos candidatos', () => {
  for (const [nova, atual] of [
    ['1.2.0', '1.1.0'],
    ['1.10.0', '1.9.9'],
    ['2.0.0', '1.99.99'],
    ['1.2.0', '1.2.0-rc.3'],
    ['1.2.0-rc.10', '1.2.0-rc.9'],
    ['v1.2.0', '1.1.0']
  ]) {
    assert.equal(maisNova(nova, atual), true, `${nova} > ${atual}`)
    assert.equal(maisNova(atual, nova), false, `${atual} < ${nova}`)
  }
  assert.equal(maisNova('1.1.0', '1.1.0'), false)
  for (const estranha of [null, undefined, '', 'latest', '1.2', '1.2.0-beta.1', '1.2.0; rm'])
    assert.equal(maisNova(estranha, '1.0.0'), false, String(estranha))
})

test('lê a versão da resposta do GitHub', () => {
  assert.equal(versaoPublicada({ tag_name: 'v1.2.0' }), '1.2.0')
  assert.equal(versaoPublicada([{ draft: true, tag_name: 'v9.0.0' }, { tag_name: 'v1.1.0-rc.1' }]), '1.1.0-rc.1')
  for (const resposta of [[], null, {}, { message: 'Not Found' }, { tag_name: '<b>' }])
    assert.equal(versaoPublicada(resposta), null)
})

test('a atualização só fala com o repositório do app no GitHub', () => {
  for (const url of [
    variante('producao').versaoNova,
    variante('desenvolvimento').versaoNova,
    'https://github.com/andromeda442/vegajus-desktop/releases.atom',
    'https://github.com/andromeda442/vegajus-desktop/releases/latest',
    'https://github.com/andromeda442/vegajus-desktop/releases/download/v1.2.0/latest.yml',
    'https://release-assets.githubusercontent.com/github-production-release-asset/1/2?sp=r'
  ])
    assert.equal(ehDaAtualizacao(url), true, url)
  for (const url of [
    'https://github.com/golpe/vegajus-desktop/releases/latest',
    'https://github.com/andromeda442/vegajus-desktop/releases-falsos/latest.yml',
    'https://github.com/andromeda442/vegajus-desktop/releases/../../../golpe/x/releases/latest',
    'http://github.com/andromeda442/vegajus-desktop/releases/latest',
    'https://github.com.golpe.com/andromeda442/vegajus-desktop/releases/latest',
    'https://app.vegajus.com.br/',
    ''
  ])
    assert.equal(ehDaAtualizacao(url), false, url)
})

test('o GitHub não vira destino das janelas, e a página de download abre no navegador', () => {
  const producao = variante('producao')
  assert.equal(ehInterno(producao.versaoNova, producao), false)
  assert.equal(ehInterno(PAGINA_DE_DOWNLOAD, producao), false)
  assert.equal(enderecoExterno(PAGINA_DE_DOWNLOAD), PAGINA_DE_DOWNLOAD)
})
