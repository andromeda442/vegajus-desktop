'use strict'
const { createHash, createPrivateKey, generateKeyPairSync, randomBytes, sign } = require('node:crypto')

/**
 * Autenticador de passkey da casca, para o Mac: o Touch ID que o Electron oferece exige assinatura paga da Apple. Aqui
 * fica a lógica, sem Electron; `digital-ipc.js` liga o Touch ID, as Chaves do Mac e o arquivo.
 *
 * A origem e o RP ID vêm da configuração do app, nunca da página: um pedido para outro endereço é recusado.
 */
const TAMANHO_MAXIMO = 20_000
const ES256 = -7
const BASE64URL = /^[A-Za-z0-9_-]+$/
/** Presença e verificação da pessoa. Sem as marcas de cópia (BE e BS): a chave não sai deste computador. */
const PRESENTE_E_VERIFICADA = 0x01 | 0x04
const COM_CREDENCIAL = 0x40

/** `name` é o nome do erro no WebAuthn; é só ele que chega à página. */
class ErroDaDigital extends Error {
  constructor(nome, mensagem) {
    super(mensagem)
    this.name = nome
  }
}

const sha256 = (dados) => createHash('sha256').update(dados).digest()

/**
 * @param origem endereço do app (`https://app.vegajus.com.br`)
 * @param cofre `{ ler(), gravar(lista), cifrar(texto), decifrar(texto) }`
 * @param confirmar pede o Touch ID; rejeita quando a pessoa cancela
 * @param escolher recebe os nomes das contas e devolve o índice, ou -1
 * @param motivos `{ cadastrar, entrar }`: o macOS escreve "<app> está tentando <motivo>."
 */
function criarDigital({ origem, cofre, confirmar, escolher, motivos }) {
  const rpId = new URL(origem).hostname
  let ocupada = false

  async function umaPorVez(acao) {
    if (ocupada) throw new ErroDaDigital('NotAllowedError', 'Já há um pedido de digital aberto.')
    ocupada = true
    try {
      return await acao()
    } finally {
      ocupada = false
    }
  }

  async function pedirDigital(motivo) {
    try {
      await confirmar(motivo)
    } catch {
      throw new ErroDaDigital('NotAllowedError', 'A digital não foi confirmada.')
    }
  }

  function conferir(opcoes, rpPedido) {
    if (!opcoes || typeof opcoes !== 'object' || JSON.stringify(opcoes).length > TAMANHO_MAXIMO)
      throw new TypeError('Pedido inválido.')
    if (rpPedido !== rpId) throw new ErroDaDigital('SecurityError', 'O pedido não é deste endereço.')
    exigirBase64url(opcoes.challenge, 1024)
  }

  const dadosDoCliente = (tipo, desafio) =>
    Buffer.from(JSON.stringify({ type: tipo, challenge: desafio, origin: origem, crossOrigin: false }))

  /** RP ID, marcas, contador em zero (a chave não é contada) e, no cadastro, a credencial. */
  const dadosDoAutenticador = (credencial = Buffer.alloc(0)) =>
    Buffer.concat([
      sha256(rpId),
      Buffer.from([PRESENTE_E_VERIFICADA | (credencial.length ? COM_CREDENCIAL : 0)]),
      Buffer.alloc(4),
      credencial
    ])

  const criar = (opcoes) =>
    umaPorVez(async () => {
      conferir(opcoes, opcoes?.rp?.id)
      const usuario = exigirBase64url(opcoes.user?.id, 86)
      if (!lista(opcoes.pubKeyCredParams).some((p) => p?.type === 'public-key' && p.alg === ES256))
        throw new ErroDaDigital('NotSupportedError', 'O servidor não aceita ES256.')
      const guardadas = await cofre.ler()
      const recusadas = idsDe(opcoes.excludeCredentials)
      if (guardadas.some((g) => g.rpId === rpId && recusadas.has(g.id)))
        throw new ErroDaDigital('InvalidStateError', 'Esta conta já tem a digital neste computador.')

      await pedirDigital(motivos.cadastrar)
      const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
      const id = randomBytes(32)
      const nova = {
        id: id.toString('base64url'),
        rpId,
        usuario,
        nome: texto(opcoes.user.name) || texto(opcoes.user.displayName) || 'Conta sem nome',
        chave: await cofre.cifrar(privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'))
      }
      // A outra digital desta conta, se havia, o servidor já não conhece: não veio em `excludeCredentials`.
      await cofre.gravar([...guardadas.filter((g) => g.rpId !== rpId || g.usuario !== usuario), nova])
      return credencial(nova.id, {
        clientDataJSON: dadosDoCliente('webauthn.create', opcoes.challenge).toString('base64url'),
        attestationObject: atestado(dadosDoAutenticador(credencialAtestada(id, publicKey))).toString('base64url'),
        transports: ['internal']
      })
    })

  const assinar = (opcoes) =>
    umaPorVez(async () => {
      conferir(opcoes, opcoes?.rpId)
      const pedidas = idsDe(opcoes.allowCredentials)
      const daqui = (await cofre.ler()).filter((g) => g.rpId === rpId && (!pedidas.size || pedidas.has(g.id)))
      if (!daqui.length) throw new ErroDaDigital('NotFoundError', 'Nenhuma digital cadastrada neste computador.')
      const indice = daqui.length === 1 ? 0 : await escolher(daqui.map((g) => g.nome))
      const escolhida = daqui[indice]
      if (!escolhida) throw new ErroDaDigital('NotAllowedError', 'Nenhuma conta escolhida.')

      await pedirDigital(motivos.entrar)
      const chave = createPrivateKey({
        key: Buffer.from(await cofre.decifrar(escolhida.chave), 'base64'),
        format: 'der',
        type: 'pkcs8'
      })
      const cliente = dadosDoCliente('webauthn.get', opcoes.challenge)
      const autenticador = dadosDoAutenticador()
      return credencial(escolhida.id, {
        clientDataJSON: cliente.toString('base64url'),
        authenticatorData: autenticador.toString('base64url'),
        signature: sign('sha256', Buffer.concat([autenticador, sha256(cliente)]), chave).toString('base64url'),
        userHandle: escolhida.usuario
      })
    })

  return { criar, assinar }
}

/** Credencial no JSON do WebAuthn, como a página a manda ao servidor. */
const credencial = (id, response) => ({
  id,
  rawId: id,
  type: 'public-key',
  response,
  clientExtensionResults: {},
  authenticatorAttachment: 'platform'
})

/** AAGUID zerado, tamanho e valor do id, e a chave pública em COSE: {1: 2, 3: -7, -1: 1, -2: x, -3: y}. */
function credencialAtestada(id, publica) {
  const { x, y } = publica.export({ format: 'jwk' })
  return Buffer.concat([
    Buffer.alloc(16),
    Buffer.from([0, id.length]),
    id,
    Buffer.from('a5010203262001215820', 'hex'),
    Buffer.from(x, 'base64url'),
    Buffer.from('225820', 'hex'),
    Buffer.from(y, 'base64url')
  ])
}

/** CBOR de {"fmt": "none", "attStmt": {}, "authData": dados}; os dados têm sempre menos de 256 bytes. */
const atestado = (dados) =>
  Buffer.concat([
    Buffer.from('a363666d74646e6f6e656761747453746d74a068617574684461746158', 'hex'),
    Buffer.from([dados.length]),
    dados
  ])

const lista = (valor) => (Array.isArray(valor) ? valor : [])
const idsDe = (descritores) => new Set(lista(descritores).map((d) => d?.id))
// Sem quebras de linha: o nome vai para um botão do diálogo de escolha.
const texto = (valor) => (typeof valor === 'string' ? valor.replace(/\s+/g, ' ').trim().slice(0, 120) : '')

function exigirBase64url(valor, maximo) {
  if (typeof valor !== 'string' || valor.length > maximo || !BASE64URL.test(valor)) throw new TypeError('Pedido inválido.')
  return valor
}

module.exports = { criarDigital, ErroDaDigital }
