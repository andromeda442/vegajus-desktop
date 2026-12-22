'use strict'
// Põe os apps no armazenamento privado de onde o backend os entrega: os do usuário em `user-app/`, os do painel em
// `platform-app/`. Cada arquivo vai para `<prefixo>/<aparelho>/<versão>/` e, por último, o `manifest.json` de cada
// aparelho o torna a versão vigente. O Windows do usuário leva também o `latest.yml`, que a atualização automática lê.
//
//   node scripts/enviar-apps.js local dist/producao/*.dmg dist/producao/*.exe dist/producao/latest.yml
//   AWS_PROFILE=vegajus VEGAJUS_BUCKET=<bucket> node scripts/enviar-apps.js s3 <os mesmos arquivos>
//
// `local` é a pasta do servidor de teste (`STORAGE_LOCAL_DIR` troca). O nome do arquivo diz o produto (`VegaJus-` ou
// `VegaJus-Admin-`), o aparelho e a versão; o lote inteiro tem de ter uma versão só. Versão publicada nunca muda de
// conteúdo. Voltar de versão é enviar de novo os arquivos antigos: eles já estão lá, e só o manifesto muda (o
// `latest.yml` não faz o Windows voltar: o atualizador não instala versão mais velha).
const { execFileSync, spawnSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const REGIAO = 'sa-east-1'
const NOME = /^VegaJus(-Admin)?-(\d+\.\d+\.\d+)(?:-(mac-arm64|mac-x64|windows-x64))?\.(dmg|exe|apk)$/
const EXTENSAO = { android: 'apk', 'mac-arm64': 'dmg', 'mac-x64': 'dmg', 'windows-x64': 'exe' }
const LATEST = 'latest.yml'

/** Produto, aparelho e versão pelo nome, ou `null` se não é um instalador de produção. */
function identificar(arquivo) {
  const [, admin, versao, sufixo, extensao] = NOME.exec(path.basename(arquivo)) ?? []
  const aparelho = sufixo ?? 'android'
  if (!versao || EXTENSAO[aparelho] !== extensao) return null
  return { prefixo: admin ? 'platform-app' : 'user-app', aparelho, versao }
}

const sha256 = (dados) => createHash('sha256').update(dados).digest('hex')

/** Campos de primeiro nível do `latest.yml` que o electron-builder gera (`version`, `path`, `sha512`). */
function lerLatest(texto) {
  const campo = (nome) => new RegExp(`^${nome}: *'?([^'\\r\\n]+?)'? *$`, 'm').exec(texto)?.[1] ?? null
  return { versao: campo('version'), caminho: campo('path'), sha512: campo('sha512') }
}

/**
 * Confere o lote inteiro antes de enviar qualquer coisa: um nome errado ou uma versão trocada não deixam a metade
 * publicada. Devolve os arquivos, na ordem em que vão, e os manifestos, que vão depois de todos eles.
 */
function planejar(arquivos) {
  if (!arquivos.length) throw new Error('Nenhum arquivo para enviar.')
  const instaladores = []
  let latest = null
  for (const arquivo of arquivos) {
    if (path.basename(arquivo) === LATEST) {
      if (latest) throw new Error('Mais de um latest.yml no lote.')
      latest = arquivo
      continue
    }
    const dados = identificar(arquivo)
    if (!dados) throw new Error(`${path.basename(arquivo)} não é um instalador de produção do VegaJus.`)
    instaladores.push({ arquivo, ...dados })
  }
  if (!instaladores.length) throw new Error('O lote não tem instalador.')
  const versoes = new Set(instaladores.map(({ versao }) => versao))
  if (versoes.size > 1) throw new Error(`O lote mistura versões (${[...versoes].join(', ')}): os apps sobem todos juntos, com o mesmo número.`)
  const [versao] = versoes
  const pastas = instaladores.map(({ prefixo, aparelho }) => `${prefixo}/${aparelho}`)
  const repetida = pastas.find((pasta, indice) => pastas.indexOf(pasta) !== indice)
  if (repetida) throw new Error(`Dois arquivos para ${repetida} no mesmo lote.`)

  const envios = []
  const manifestos = []
  for (const { arquivo, prefixo, aparelho } of instaladores) {
    const conteudo = fs.readFileSync(arquivo)
    const file = path.basename(arquivo)
    const manifesto = { version: versao, file, sizeBytes: conteudo.length, sha256: sha256(conteudo) }
    envios.push({ origem: arquivo, chave: `${prefixo}/${aparelho}/${versao}/${file}`, sha256: manifesto.sha256, tamanho: conteudo.length, tipo: 'application/octet-stream' })
    manifestos.push({ chave: `${prefixo}/${aparelho}/manifest.json`, conteudo: JSON.stringify(manifesto) })
  }

  const windows = instaladores.find(({ prefixo, aparelho }) => prefixo === 'user-app' && aparelho === 'windows-x64')
  if (windows && !latest) throw new Error(`Falta o latest.yml do ${path.basename(windows.arquivo)}: sem ele o Windows não se atualiza.`)
  if (latest) {
    if (!windows) throw new Error('O latest.yml só vai junto do instalador do Windows do app do usuário.')
    const texto = fs.readFileSync(latest)
    const { versao: doLatest, caminho, sha512 } = lerLatest(texto.toString('utf8'))
    const instalador = fs.readFileSync(windows.arquivo)
    if (doLatest !== versao) throw new Error(`O latest.yml é da versão ${doLatest}, e o lote, da ${versao}.`)
    if (caminho !== path.basename(windows.arquivo)) throw new Error(`O latest.yml aponta para ${caminho}, não para ${path.basename(windows.arquivo)}.`)
    if (sha512 !== createHash('sha512').update(instalador).digest('base64'))
      throw new Error('O SHA-512 do latest.yml não é o do instalador do Windows: gere os dois juntos.')
    // Depois do instalador: o latest.yml nunca aponta para um arquivo que ainda não está lá.
    const posicao = envios.findIndex(({ chave }) => chave.startsWith('user-app/windows-x64/')) + 1
    envios.splice(posicao, 0, { origem: latest, chave: `user-app/windows-x64/${versao}/${LATEST}`, sha256: sha256(texto), tamanho: texto.length, tipo: 'text/yaml' })
  }
  return { versao, envios, manifestos }
}

/** Envia o plano: todos os arquivos e só então os manifestos. Arquivo já publicado com o mesmo conteúdo fica como está. */
function executar({ envios, manifestos }, destino, registrar = console.log) {
  for (const envio of envios) {
    const guardado = destino.somaGuardada(envio.chave)
    if (guardado === null) {
      destino.gravarArquivo(envio)
      registrar(`enviado    ${envio.chave}  ${envio.tamanho} bytes  ${envio.sha256}`)
    } else if (guardado === envio.sha256) {
      registrar(`já estava  ${envio.chave}`)
    } else {
      // Quem já baixou teria outro arquivo com o mesmo número.
      throw new Error(`${envio.chave} já existe com outro conteúdo. Versão publicada não muda: suba a versão.`)
    }
  }
  for (const manifesto of manifestos) {
    destino.gravarManifesto(manifesto)
    registrar(`vigente    ${manifesto.chave}  ${manifesto.conteudo}`)
  }
}

/** Pasta do servidor de teste: `~/.vegajus/armazenamento-local/<prefixo>/...`, a mesma que o backend local lê. */
function destinoLocal(raiz) {
  const caminho = (chave) => path.join(raiz, ...chave.split('/'))
  return {
    somaGuardada: (chave) => (fs.existsSync(caminho(chave)) ? sha256(fs.readFileSync(caminho(chave))) : null),
    gravarArquivo({ origem, chave }) {
      fs.mkdirSync(path.dirname(caminho(chave)), { recursive: true })
      // `COPYFILE_EXCL`: nunca por cima de um arquivo que apareceu nesse meio-tempo.
      fs.copyFileSync(origem, caminho(chave), fs.constants.COPYFILE_EXCL)
    },
    gravarManifesto({ chave, conteudo }) {
      fs.mkdirSync(path.dirname(caminho(chave)), { recursive: true })
      const temporario = `${caminho(chave)}.${process.pid}.tmp`
      fs.writeFileSync(temporario, conteudo)
      fs.renameSync(temporario, caminho(chave))
    }
  }
}

/** O bucket privado, pela AWS CLI. O nome vem de `VEGAJUS_BUCKET`: este repositório é público. */
function destinoS3(bucket) {
  const s3 = (...argumentos) => ['s3api', ...argumentos, '--bucket', bucket, '--region', REGIAO]
  const silencioso = { stdio: ['ignore', 'ignore', 'inherit'] }
  return {
    somaGuardada(chave) {
      const guardado = spawnSync('aws', s3('head-object', '--key', chave), { encoding: 'utf8' })
      if (guardado.status === 0) return JSON.parse(guardado.stdout).Metadata?.sha256 ?? 'sem-soma'
      if (/\b404\b|Not Found/.test(guardado.stderr)) return null
      throw new Error(guardado.stderr || String(guardado.error))
    },
    gravarArquivo({ origem, chave, sha256: soma, tipo }) {
      // `--if-none-match '*'`: o próprio S3 recusa se a chave tiver surgido depois da consulta.
      execFileSync('aws', s3('put-object', '--key', chave, '--body', origem, '--if-none-match', '*',
        '--content-type', tipo, '--metadata', `sha256=${soma}`), silencioso)
    },
    gravarManifesto({ chave, conteudo }) {
      const temporario = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'manifesto-')), 'manifest.json')
      fs.writeFileSync(temporario, conteudo)
      execFileSync('aws', s3('put-object', '--key', chave, '--body', temporario,
        '--content-type', 'application/json', '--cache-control', 'no-store'), silencioso)
    }
  }
}

function principal([modo, ...arquivos], ambiente = process.env) {
  if (!['local', 's3'].includes(modo) || !arquivos.length)
    throw new Error('Uso: node scripts/enviar-apps.js local|s3 <instaladores> [latest.yml]')
  if (modo === 's3' && !ambiente.VEGAJUS_BUCKET) throw new Error('Informe o bucket privado em VEGAJUS_BUCKET.')
  const plano = planejar(arquivos)
  const destino =
    modo === 's3'
      ? destinoS3(ambiente.VEGAJUS_BUCKET)
      : destinoLocal(ambiente.STORAGE_LOCAL_DIR ?? path.join(os.homedir(), '.vegajus/armazenamento-local'))
  console.log(`Versão ${plano.versao}, ${plano.envios.length} arquivos, ${plano.manifestos.length} manifestos (${modo}).`)
  executar(plano, destino)
}

if (require.main === module) {
  try {
    principal(process.argv.slice(2))
  } catch (erro) {
    console.error(erro.message)
    process.exitCode = 1
  }
}

module.exports = { identificar, planejar, executar, destinoLocal, lerLatest, principal }
