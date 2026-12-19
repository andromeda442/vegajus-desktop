'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { variante } = require('../src/variantes')
const { ehDaMeta, ehInterno, ehLoginDaMeta, enderecoExterno, mesmaOrigem } = require('../src/destinos')
const { caminhoLivre, podeAbrir } = require('../src/nomes')

const producao = variante('producao')

test('abre dentro só o app e a API de produção', () => {
  for (const url of [
    'https://app.vegajus.com.br/conversas',
    'https://api.vegajus.com.br/api/files/1',
    'blob:https://app.vegajus.com.br/3f1c'
  ])
    assert.equal(ehInterno(url, producao), true, url)
  for (const url of [
    'http://app.vegajus.com.br/',
    'https://app.vegajus.com.br:8443/',
    'https://app.vegajus.com.br.golpe.com/',
    'https://golpe.com/?x=app.vegajus.com.br',
    'https://app.vegajus.com.br@golpe.com/',
    'https://admin.vegajus.com.br/',
    'https://vegajus.com.br/',
    'http://localhost:5175/',
    'blob:https://golpe.com/3f1c',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'data:text/html,oi',
    'não é url'
  ])
    assert.equal(ehInterno(url, producao), false, url)
})

test('só https e mailto saem para o sistema', () => {
  assert.equal(enderecoExterno('https://docs.new'), 'https://docs.new/')
  assert.equal(enderecoExterno('mailto:a@b.com'), 'mailto:a@b.com')
  assert.equal(enderecoExterno('http://www.tjrj.jus.br/x'), 'https://www.tjrj.jus.br/x')
  for (const url of [
    'file:///Applications',
    'smb://servidor/pasta',
    'javascript:alert(1)',
    'ms-msdt:/id',
    'vegajus://teste',
    'https://app.vegajus.com.br@golpe.com/',
    ''
  ])
    assert.equal(enderecoExterno(url), null, url)
})

test('variante desconhecida cai na produção', () => {
  assert.equal(variante('outra'), producao)
  assert.equal(variante('toString'), producao)
  assert.equal(variante(undefined), producao)
  assert.equal(producao.ferramentasDev, false)
})

test('permissão compara a origem exata', () => {
  assert.equal(mesmaOrigem('https://app.vegajus.com.br/', producao.origemApp), true)
  assert.equal(mesmaOrigem('https://api.vegajus.com.br/', producao.origemApp), false)
  assert.equal(mesmaOrigem('', producao.origemApp), false)
})

test('download não sobrescreve arquivo', () => {
  const ocupados = new Set(['/d/peca.pdf', '/d/peca (1).pdf'])
  const livre = (nome) => caminhoLivre('/d', nome, (c) => ocupados.has(c))
  assert.equal(livre('peca.pdf'), '/d/peca (2).pdf')
  assert.equal(livre('outra.docx'), '/d/outra.docx')
  assert.equal(podeAbrir('/d/peca.PDF'), true)
  assert.equal(podeAbrir('/d/instalador.exe'), false)
})

test('da Meta, só a tela de autorização abre no app', () => {
  for (const url of [
    'https://www.facebook.com/v25.0/dialog/oauth?app_id=1',
    'https://web.facebook.com/dialog/oauth/?app_id=1'
  ])
    assert.equal(ehLoginDaMeta(url), true, url)
  for (const url of [
    'https://www.facebook.com/vegajus',
    'https://www.facebook.com/dialog/share',
    'https://www.facebook.com/x/dialog/oauth',
    'http://www.facebook.com/dialog/oauth',
    'https://www.facebook.com.golpe.com/dialog/oauth',
    'https://golpe.com/dialog/oauth?x=www.facebook.com',
    'https://l.facebook.com/dialog/oauth'
  ])
    assert.equal(ehLoginDaMeta(url), false, url)
  assert.equal(ehDaMeta('https://business.facebook.com/messaging/whatsapp/onboard/'), true)
  assert.equal(ehDaMeta('https://l.facebook.com/l.php?u=https://golpe.com'), false)
  assert.equal(ehDaMeta('https://business.facebook.com.golpe.com/'), false)
})
