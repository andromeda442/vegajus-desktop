'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createHash, createPublicKey, verify } = require('node:crypto')
const { criarDigital } = require('../src/digital')
const { doApp } = require('../src/destinos')
const { variante } = require('../src/variantes')

const ORIGEM = 'https://app.vegajus.com.br'
const RP = 'app.vegajus.com.br'
const PAINEL = variante('admin')
const RP_PAINEL = 'admin.vegajus.com.br'
const DESAFIO = Buffer.alloc(32, 7).toString('base64url')
const ANA = Buffer.alloc(16, 1).toString('base64url')
const BIA = Buffer.alloc(16, 2).toString('base64url')
const sha256 = (dados) => createHash('sha256').update(dados).digest()
const bytes = (valor) => Buffer.from(valor, 'base64url')

function montar({ origem = ORIGEM, motivos = variante('producao').motivosDigital, confirmar = async () => {}, escolher = async () => -1 } = {}) {
  const chamadas = { motivos: [], nomes: [] }
  let guardado = '[]'
  const cofre = {
    ler: async () => JSON.parse(guardado),
    gravar: async (lista) => void (guardado = JSON.stringify(lista)),
    cifrar: async (texto) => Buffer.from(texto).reverse().toString('base64'),
    decifrar: async (cifrado) => Buffer.from(cifrado, 'base64').reverse().toString()
  }
  const digital = criarDigital({
    origem,
    motivos,
    cofre,
    confirmar: (motivo) => (chamadas.motivos.push(motivo), confirmar(motivo)),
    escolher: (nomes) => (chamadas.nomes.push(nomes), escolher(nomes))
  })
  return { ...digital, chamadas, guardadas: () => JSON.parse(guardado) }
}

const cadastro = (extra = {}) => ({
  rp: { id: RP, name: 'VegaJus' },
  user: { id: ANA, name: 'ana@example.com', displayName: 'Ana' },
  challenge: DESAFIO,
  pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -8 }],
  excludeCredentials: [],
  attestation: 'none',
  ...extra
})
const entrada = (extra = {}) => ({ rpId: RP, challenge: DESAFIO, allowCredentials: [], userVerification: 'required', ...extra })

/** Lê o atestado como o servidor: cabeçalho CBOR fixo, dados do autenticador e a chave pública em COSE. */
function lerAtestado(resposta) {
  const atestado = bytes(resposta.response.attestationObject)
  assert.equal(atestado.subarray(0, 29).toString('latin1'), '\xa3cfmtdnonegattStmt\xa0hauthData\x58')
  const dados = atestado.subarray(30)
  assert.equal(atestado[29], dados.length)
  const tamanhoId = dados.readUInt16BE(53)
  const cose = dados.subarray(55 + tamanhoId)
  assert.equal(cose.length, 77)
  assert.equal(cose.subarray(0, 10).toString('hex'), 'a5010203262001215820')
  assert.equal(cose.subarray(42, 45).toString('hex'), '225820')
  return {
    dados,
    id: dados.subarray(55, 55 + tamanhoId),
    chave: createPublicKey({
      format: 'jwk',
      key: { kty: 'EC', crv: 'P-256', x: cose.subarray(10, 42).toString('base64url'), y: cose.subarray(45).toString('base64url') }
    })
  }
}

test('cadastra e assina no formato que o servidor confere', async () => {
  const d = montar()
  const criada = await d.criar(cadastro())
  const { dados, id, chave } = lerAtestado(criada)
  assert.equal(id.toString('base64url'), criada.id)
  assert.equal(criada.rawId, criada.id)
  assert.deepEqual(dados.subarray(0, 32), sha256(RP))
  // Presença, verificação e credencial; sem BE nem BS. Contador em zero.
  assert.equal(dados[32], 0x45)
  assert.equal(dados.readUInt32BE(33), 0)
  assert.deepEqual(JSON.parse(bytes(criada.response.clientDataJSON)), {
    type: 'webauthn.create', challenge: DESAFIO, origin: ORIGEM, crossOrigin: false
  })

  const assinada = await d.assinar(entrada())
  const { clientDataJSON, authenticatorData, signature, userHandle } = assinada.response
  assert.equal(assinada.id, criada.id)
  assert.equal(userHandle, ANA)
  assert.equal(JSON.parse(bytes(clientDataJSON)).type, 'webauthn.get')
  assert.equal(bytes(authenticatorData).length, 37)
  assert.equal(bytes(authenticatorData)[32], 0x05)
  const conteudo = Buffer.concat([bytes(authenticatorData), sha256(bytes(clientDataJSON))])
  assert.equal(verify('sha256', conteudo, chave, bytes(signature)), true)
  assert.equal(d.chamadas.motivos.length, 2)
})

test('a chave privada não fica legível no arquivo', async () => {
  const d = montar()
  await d.criar(cadastro())
  assert.deepEqual(Object.keys(d.guardadas()[0]).sort(), ['chave', 'id', 'nome', 'rpId', 'usuario'])
  // Todo PKCS#8 de P-256 começa igual.
  assert.doesNotMatch(Buffer.from(d.guardadas()[0].chave, 'base64').toString(), /^MIG/)
})

test('a origem é a do app, e outro RP ID é recusado antes do Touch ID', async () => {
  const d = montar()
  const criada = await d.criar(cadastro({ origin: 'https://golpe.com' }))
  assert.equal(JSON.parse(bytes(criada.response.clientDataJSON)).origin, ORIGEM)
  d.chamadas.motivos.length = 0
  for (const rp of ['vegajus.com.br', 'admin.vegajus.com.br', 'golpe.com', '', undefined]) {
    await assert.rejects(d.criar(cadastro({ rp: { id: rp } })), { name: 'SecurityError' })
    await assert.rejects(d.assinar(entrada({ rpId: rp })), { name: 'SecurityError' })
  }
  assert.equal(d.chamadas.motivos.length, 0)
  const dev = montar({ origem: 'http://localhost:5175' })
  const local = await dev.criar(cadastro({ rp: { id: 'localhost' } }))
  assert.equal(JSON.parse(bytes(local.response.clientDataJSON)).origin, 'http://localhost:5175')
})

test('o painel só aceita a própria origem e o próprio RP ID, e o Touch ID fala do painel', async () => {
  const d = montar({ origem: PAINEL.origemApp, motivos: PAINEL.motivosDigital })
  for (const rp of [RP, 'vegajus.com.br', 'localhost', undefined]) {
    await assert.rejects(d.criar(cadastro({ rp: { id: rp } })), { name: 'SecurityError' })
    await assert.rejects(d.assinar(entrada({ rpId: rp })), { name: 'SecurityError' })
  }
  assert.equal(d.chamadas.motivos.length, 0)
  const criada = await d.criar(cadastro({ rp: { id: RP_PAINEL }, origin: ORIGEM }))
  assert.equal(JSON.parse(bytes(criada.response.clientDataJSON)).origin, 'https://admin.vegajus.com.br')
  assert.deepEqual(lerAtestado(criada).dados.subarray(0, 32), sha256(RP_PAINEL))
  const assinada = await d.assinar(entrada({ rpId: RP_PAINEL }))
  assert.equal(JSON.parse(bytes(assinada.response.clientDataJSON)).origin, 'https://admin.vegajus.com.br')
  assert.deepEqual(d.chamadas.motivos, ['cadastrar a passkey do painel', 'entrar no painel'])
})

test('conta já cadastrada é recusada; a que o servidor esqueceu é trocada', async () => {
  const d = montar()
  const { id } = await d.criar(cadastro())
  await assert.rejects(d.criar(cadastro({ excludeCredentials: [{ id, type: 'public-key' }] })), { name: 'InvalidStateError' })
  assert.equal(d.chamadas.motivos.length, 1)
  const nova = await d.criar(cadastro())
  assert.deepEqual(d.guardadas().map((g) => g.id), [nova.id])
})

test('cancelar o Touch ID não cadastra nem assina', async () => {
  let recusar = true
  const d = montar({ confirmar: async () => { if (recusar) throw new Error('Canceled by user.') } })
  await assert.rejects(d.criar(cadastro()), { name: 'NotAllowedError' })
  assert.equal(d.guardadas().length, 0)
  recusar = false
  await d.criar(cadastro())
  recusar = true
  await assert.rejects(d.assinar(entrada()), { name: 'NotAllowedError' })
})

test('duas contas: pergunta qual; sem nenhuma, diz que não há', async () => {
  let indice = 1
  const d = montar({ escolher: async () => indice })
  await assert.rejects(d.assinar(entrada()), { name: 'NotFoundError' })
  const ana = await d.criar(cadastro())
  await d.criar(cadastro({ user: { id: BIA, name: 'bia@example.com' } }))
  assert.equal((await d.assinar(entrada())).response.userHandle, BIA)
  assert.deepEqual(d.chamadas.nomes, [['ana@example.com', 'bia@example.com']])
  assert.equal((await d.assinar(entrada({ allowCredentials: [{ id: ana.id }] }))).response.userHandle, ANA)
  assert.equal(d.chamadas.nomes.length, 1)
  indice = -1
  await assert.rejects(d.assinar(entrada()), { name: 'NotAllowedError' })
})

test('um pedido por vez, e pedido malformado não abre o Touch ID', async () => {
  let liberar
  const d = montar({ confirmar: () => new Promise((resolver) => (liberar = resolver)) })
  const primeiro = d.criar(cadastro())
  await assert.rejects(d.criar(cadastro()), { name: 'NotAllowedError' })
  while (!liberar) await new Promise(setImmediate)
  liberar()
  await primeiro
  d.chamadas.motivos.length = 0
  for (const pedido of [null, 'x', cadastro({ challenge: 'não é base64url' }), cadastro({ user: {} }), cadastro({ extra: 'x'.repeat(20_000) })])
    await assert.rejects(d.criar(pedido))
  await assert.rejects(d.criar(cadastro({ pubKeyCredParams: [{ type: 'public-key', alg: -257 }] })), { name: 'NotSupportedError' })
  assert.equal(d.chamadas.motivos.length, 0)
})

test('só a página do próprio app fala com a digital', () => {
  const producao = variante('producao')
  assert.equal(doApp('https://app.vegajus.com.br/login', producao), true)
  for (const url of ['https://api.vegajus.com.br/', 'https://admin.vegajus.com.br/', 'blob:https://app.vegajus.com.br/3f1c',
    'https://app.vegajus.com.br.golpe.com/', 'http://app.vegajus.com.br/', 'about:blank', ''])
    assert.equal(doApp(url, producao), false, url)
  assert.equal(doApp('https://admin.vegajus.com.br/seguranca', PAINEL), true)
  for (const url of ['https://app.vegajus.com.br/', 'blob:https://admin.vegajus.com.br/3f1c', 'https://admin.vegajus.com.br.golpe.com/',
    'http://admin.vegajus.com.br/', 'http://admin.localhost:5175/', 'about:blank', ''])
    assert.equal(doApp(url, PAINEL), false, url)
})
