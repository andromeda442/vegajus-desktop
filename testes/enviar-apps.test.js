'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { identificar, planejar, executar, destinoLocal } = require('../scripts/enviar-apps')
const antigo = require('../scripts/enviar-painel')

test('o nome do arquivo diz o produto, o aparelho e a versão', () => {
  assert.deepEqual(identificar('dist/admin/VegaJus-Admin-1.4.0-mac-arm64.dmg'), { prefixo: 'platform-app', aparelho: 'mac-arm64', versao: '1.4.0' })
  assert.deepEqual(identificar('VegaJus-Admin-1.4.0-mac-x64.dmg'), { prefixo: 'platform-app', aparelho: 'mac-x64', versao: '1.4.0' })
  assert.deepEqual(identificar('VegaJus-Admin-1.4.0-windows-x64.exe'), { prefixo: 'platform-app', aparelho: 'windows-x64', versao: '1.4.0' })
  assert.deepEqual(identificar('VegaJus-Admin-1.4.0.apk'), { prefixo: 'platform-app', aparelho: 'android', versao: '1.4.0' })
  assert.deepEqual(identificar('dist/producao/VegaJus-1.4.0-mac-arm64.dmg'), { prefixo: 'user-app', aparelho: 'mac-arm64', versao: '1.4.0' })
  assert.deepEqual(identificar('VegaJus-1.4.0-windows-x64.exe'), { prefixo: 'user-app', aparelho: 'windows-x64', versao: '1.4.0' })
  assert.deepEqual(identificar('VegaJus-1.4.0.apk'), { prefixo: 'user-app', aparelho: 'android', versao: '1.4.0' })
  // O nome antigo do script continua servindo.
  assert.equal(antigo.identificar, identificar)
})

test('recusa desenvolvimento, candidato, extensão trocada e nome fixo', () => {
  for (const nome of [
    'VegaJus-Admin-Dev-1.4.0-mac-arm64.dmg',
    'VegaJus-Dev-1.4.0-mac-arm64.dmg',
    'VegaJus-Admin-1.4.0-rc.1-mac-arm64.dmg',
    'VegaJus-1.4.0-rc.1-windows-x64.exe',
    'VegaJus-Admin-1.4.0-mac-arm64.exe',
    'VegaJus-1.4.0-windows-x64.dmg',
    'VegaJus-1.4.0.dmg',
    'VegaJus-mac-arm64.dmg',
    'VegaJus-1.4.0-windows-x64.exe.blockmap',
    'Outro-1.4.0.apk'
  ])
    assert.equal(identificar(nome), null, nome)
})

/** Pasta com instaladores falsos e o `latest.yml` que o electron-builder geraria para o do Windows. */
function lote(versao = '1.4.0', { latest = true, adulterar = false } = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'enviar-apps-'))
  const arquivos = [`VegaJus-${versao}-mac-arm64.dmg`, `VegaJus-${versao}-windows-x64.exe`, `VegaJus-Admin-${versao}-windows-x64.exe`].map((nome) => {
    const caminho = path.join(pasta, nome)
    fs.writeFileSync(caminho, `conteúdo de ${nome}`)
    return caminho
  })
  if (latest) {
    const exe = fs.readFileSync(arquivos[1])
    const sha512 = createHash('sha512').update(adulterar ? 'outro' : exe).digest('base64')
    const caminho = path.join(pasta, 'latest.yml')
    fs.writeFileSync(caminho, `version: ${versao}\nfiles:\n  - url: VegaJus-${versao}-windows-x64.exe\n    sha512: ${sha512}\n    size: ${exe.length}\npath: VegaJus-${versao}-windows-x64.exe\nsha512: ${sha512}\nreleaseDate: '2026-12-22T12:00:00.000Z'\n`)
    arquivos.push(caminho)
  }
  return { pasta, arquivos }
}

test('cada produto no seu prefixo, o latest.yml logo depois do .exe e os manifestos por último', () => {
  const { arquivos } = lote()
  const { versao, envios, manifestos } = planejar(arquivos)
  assert.equal(versao, '1.4.0')
  assert.deepEqual(envios.map(({ chave }) => chave), [
    'user-app/mac-arm64/1.4.0/VegaJus-1.4.0-mac-arm64.dmg',
    'user-app/windows-x64/1.4.0/VegaJus-1.4.0-windows-x64.exe',
    'user-app/windows-x64/1.4.0/latest.yml',
    'platform-app/windows-x64/1.4.0/VegaJus-Admin-1.4.0-windows-x64.exe'
  ])
  assert.deepEqual(manifestos.map(({ chave }) => chave), [
    'user-app/mac-arm64/manifest.json',
    'user-app/windows-x64/manifest.json',
    'platform-app/windows-x64/manifest.json'
  ])
  const manifesto = JSON.parse(manifestos[1].conteudo)
  assert.deepEqual(Object.keys(manifesto), ['version', 'file', 'sizeBytes', 'sha256'])
  assert.equal(manifesto.file, 'VegaJus-1.4.0-windows-x64.exe')
  assert.equal(manifesto.sha256, createHash('sha256').update(fs.readFileSync(arquivos[1])).digest('hex'))

  const ordem = []
  executar(
    { envios, manifestos },
    { somaGuardada: () => null, gravarArquivo: ({ chave }) => ordem.push(chave), gravarManifesto: ({ chave }) => ordem.push(chave) },
    () => {}
  )
  assert.equal(ordem.findIndex((chave) => chave.endsWith('manifest.json')), envios.length, 'nenhum manifesto antes de todos os arquivos')
})

test('recusa lote com versões diferentes, latest.yml errado ou faltando', () => {
  const { arquivos } = lote()
  const { arquivos: outros } = lote('1.4.1', { latest: false })
  assert.throws(() => planejar([...arquivos, outros[0]]), /mistura versões \(1\.4\.0, 1\.4\.1\)/)
  assert.throws(() => planejar(arquivos.slice(0, 3)), /Falta o latest\.yml/)
  assert.throws(() => planejar(lote('1.4.0', { adulterar: true }).arquivos), /SHA-512 do latest\.yml/)
  assert.throws(() => planejar([arquivos[0], arquivos[3]]), /só vai junto do instalador do Windows/)
  const { arquivos: de141 } = lote('1.4.1')
  assert.throws(() => planejar([...arquivos.slice(0, 3), de141[3]]), /latest\.yml é da versão 1\.4\.1/)
  assert.throws(() => planejar([...arquivos, arquivos[0]]), /Dois arquivos para user-app\/mac-arm64/)
  assert.throws(() => planejar([path.join(os.tmpdir(), 'VegaJus-1.4.0-rc.1-mac-arm64.dmg')]), /não é um instalador de produção/)
})

test('no modo local grava na pasta do servidor de teste e nunca regrava uma versão', () => {
  const { pasta, arquivos } = lote()
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'armazenamento-'))
  // Versão anterior já guardada: fica.
  fs.mkdirSync(path.join(raiz, 'user-app/mac-arm64/1.3.1'), { recursive: true })
  fs.writeFileSync(path.join(raiz, 'user-app/mac-arm64/1.3.1/VegaJus-1.3.1-mac-arm64.dmg'), 'antigo')
  const destino = destinoLocal(raiz)
  const registro = []
  executar(planejar(arquivos), destino, (linha) => registro.push(linha))
  assert.equal(fs.readFileSync(path.join(raiz, 'user-app/windows-x64/1.4.0/latest.yml'), 'utf8'), fs.readFileSync(arquivos[3], 'utf8'))
  assert.equal(JSON.parse(fs.readFileSync(path.join(raiz, 'platform-app/windows-x64/manifest.json'))).file, 'VegaJus-Admin-1.4.0-windows-x64.exe')
  assert.equal(fs.readFileSync(path.join(raiz, 'user-app/mac-arm64/1.3.1/VegaJus-1.3.1-mac-arm64.dmg'), 'utf8'), 'antigo')
  assert.equal(registro.filter((linha) => linha.startsWith('enviado')).length, 4)

  // Reenviar o mesmo lote não regrava nada; só reafirma os manifestos.
  registro.length = 0
  executar(planejar(arquivos), destino, (linha) => registro.push(linha))
  assert.equal(registro.filter((linha) => linha.startsWith('já estava')).length, 4)

  // O mesmo número com outro conteúdo é recusado antes de qualquer manifesto mudar.
  const manifestoAntes = fs.readFileSync(path.join(raiz, 'user-app/mac-arm64/manifest.json'), 'utf8')
  fs.writeFileSync(path.join(pasta, 'VegaJus-1.4.0-mac-arm64.dmg'), 'outro conteúdo')
  assert.throws(() => executar(planejar(arquivos), destino, () => {}), /já existe com outro conteúdo/)
  assert.equal(fs.readFileSync(path.join(raiz, 'user-app/mac-arm64/manifest.json'), 'utf8'), manifestoAntes)
})
