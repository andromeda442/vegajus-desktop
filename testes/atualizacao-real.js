'use strict'
// Atualização do Windows com o `electron-updater` de verdade, rodando dentro do Electron (no Mac ou no Windows):
// o mesmo `NsisUpdater`, o mesmo cliente HTTP (`net` do Chromium), a mesma configuração (`src/atualizador.js`) e a
// mesma trava de destinos (`ehDaAtualizacao`) do app. Só não instala: isso é a esteira `ensaiar-atualizacao.yml`.
//
//   npm run testar:atualizacao
//
// Prova que o atualizador lê o `latest.yml`, segue o redirecionamento da API até o arquivo, baixa sem `.blockmap` e
// confere o SHA-512; que recusa arquivo com soma errada; e que a trava barra redirecionamento para outro endereço.
const assert = require('node:assert/strict')
const { createHash, randomBytes } = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { app, session } = require('electron')
const { NsisUpdater } = require('electron-updater')
const { ElectronHttpExecutor, NET_SESSION_NAME } = require('electron-updater/out/electronHttpExecutor')
const { configurarAtualizador } = require('../src/atualizador')
const { ehDaAtualizacao } = require('../src/destinos')
const { criarServidor, ROTA } = require('../scripts/servidor-atualizacao')

const VERSAO_NOVA = '1.4.0'
const INSTALADOR = `VegaJus-${VERSAO_NOVA}-windows-x64.exe`
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'vegajus-atualizacao-'))

function latestYml(conteudo, { sha512 } = {}) {
  const soma = sha512 ?? createHash('sha512').update(conteudo).digest('base64')
  return [
    `version: ${VERSAO_NOVA}`,
    'files:',
    `  - url: ${INSTALADOR}`,
    `    sha512: ${soma}`,
    `    size: ${conteudo.length}`,
    `path: ${INSTALADOR}`,
    `sha512: ${soma}`,
    "releaseDate: '2026-12-22T12:00:00.000Z'",
    ''
  ].join('\n')
}

/** Um atualizador como o do app 1.3.1 instalado, com a pasta de cache própria do caso. */
function atualizador(caso, config) {
  const pasta = path.join(raiz, caso)
  fs.mkdirSync(pasta, { recursive: true })
  const appUpdate = path.join(pasta, 'app-update.yml')
  fs.writeFileSync(appUpdate, `provider: generic\nurl: ${config.atualizacaoWindows}\nupdaterCacheDirName: ${caso}\n`)
  const adaptador = {
    version: '1.3.1',
    name: 'VegaJus',
    isPackaged: true,
    appUpdateConfigPath: appUpdate,
    userDataPath: path.join(pasta, 'dados'),
    baseCachePath: path.join(pasta, 'cache'),
    whenReady: () => Promise.resolve(),
    quit() {},
    relaunch() {},
    onQuit() {}
  }
  const resultado = new NsisUpdater(null, adaptador)
  // Com o adaptador de teste o atualizador fica sem cliente HTTP; este é o mesmo que ele cria no app.
  resultado.httpExecutor = new ElectronHttpExecutor()
  resultado.logger = null
  // Procura o `latest.yml` do Windows mesmo no Mac. Com o diferencial ligado aqui, só a configuração do app o desliga:
  // se ela falhasse, o atualizador pediria o `.blockmap` e, neste modo, o erro não seria engolido.
  resultado._testOnlyOptions = { platform: 'win32', isUseDifferentialDownload: true }
  configurarAtualizador(resultado, config)
  return resultado
}

async function principal() {
  const conteudo = randomBytes(3 * 1024 * 1024)
  const pasta = path.join(raiz, 'servidor')
  fs.mkdirSync(pasta)
  fs.writeFileSync(path.join(pasta, INSTALADOR), conteudo)
  fs.writeFileSync(path.join(pasta, 'latest.yml'), latestYml(conteudo))

  const servidor = criarServidor(pasta)
  await new Promise((pronto) => servidor.listen(0, 'localhost', pronto))
  const porta = servidor.address().port
  const config = { versaoNova: null, atualizacaoWindows: `http://localhost:${porta}${ROTA}` }

  // A mesma trava do app (`limitarDestinos`), na sessão que o `electron-updater` usa.
  const barrados = []
  session.fromPartition(NET_SESSION_NAME, { cache: false }).webRequest.onBeforeRequest(({ url }, responder) => {
    const cancelar = !ehDaAtualizacao(url, config)
    if (cancelar) barrados.push(url)
    responder({ cancel: cancelar })
  })

  try {
    // 1. Baixa pelo redirecionamento e confere o SHA-512.
    const certo = atualizador('certo', config)
    assert.equal(certo.disableDifferentialDownload, true)
    const resultado = await certo.checkForUpdates()
    assert.equal(resultado.updateInfo.version, VERSAO_NOVA)
    assert.equal(resultado.isUpdateAvailable, true)
    const [baixado] = await resultado.downloadPromise
    assert.equal(path.basename(baixado), INSTALADOR)
    assert.ok(fs.readFileSync(baixado).equals(conteudo), 'o arquivo baixado é igual ao original')
    assert.deepEqual(servidor.pedidos, [
      `${ROTA}latest.yml`,
      `${ROTA}${INSTALADOR}`,
      '/api/public/apps/windows-x64/file'
    ])
    assert.equal(barrados.length, 0)
    console.log('OK  baixou pelo 302, sem .blockmap, e o SHA-512 conferiu')

    // 2. Arquivo diferente do que o latest.yml promete: recusado.
    fs.writeFileSync(path.join(pasta, 'latest.yml'), latestYml(conteudo, { sha512: createHash('sha512').update('outro').digest('base64') }))
    const errado = atualizador('soma-errada', config)
    const comSomaErrada = await errado.checkForUpdates()
    await assert.rejects(comSomaErrada.downloadPromise, /sha512 checksum mismatch/)
    console.log('OK  recusou o arquivo com SHA-512 diferente')

    // 3. Redirecionamento para outro endereço: a trava barra antes de baixar.
    fs.writeFileSync(path.join(pasta, 'latest.yml'), latestYml(conteudo))
    const outro = atualizador('desvio', config)
    const original = servidor.listeners('request')[0]
    servidor.removeAllListeners('request')
    servidor.on('request', (pedido, resposta) => {
      if (pedido.url.endsWith(INSTALADOR)) {
        resposta.writeHead(302, { location: 'https://golpe.example.com/VegaJus.exe' })
        return resposta.end()
      }
      original(pedido, resposta)
    })
    const comDesvio = await outro.checkForUpdates()
    await assert.rejects(comDesvio.downloadPromise)
    assert.ok(barrados.some((url) => url.startsWith('https://golpe.example.com/')), 'a trava barrou o desvio')
    console.log('OK  a trava barrou o redirecionamento para fora da API e do armazenamento')
  } finally {
    servidor.close()
    fs.rmSync(raiz, { recursive: true, force: true })
  }
}

app.dock?.hide()
app
  .whenReady()
  .then(principal)
  .then(
    () => app.exit(0),
    (erro) => {
      console.error('FALHOU:', erro)
      app.exit(1)
    }
  )
