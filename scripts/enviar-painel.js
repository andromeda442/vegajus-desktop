'use strict'
// Põe os apps do painel no armazenamento privado de onde o backend os entrega: o arquivo em
// platform-app/<aparelho>/<versão>/ e, por último, o manifest.json que o torna a versão vigente.
//
//   node scripts/enviar-painel.js local dist/admin/*.dmg dist/admin/*.exe caminho/VegaJus-Admin-1.1.1.apk
//   AWS_PROFILE=vegajus VEGAJUS_BUCKET=<bucket> node scripts/enviar-painel.js s3 <os mesmos arquivos>
//
// `local` é a pasta do servidor de teste. O nome do arquivo diz o aparelho e a versão. Voltar de versão é enviar de
// novo o arquivo antigo: ele já está lá, e só o manifesto muda.
const { execFileSync, spawnSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const BUCKET = process.env.VEGAJUS_BUCKET
const REGIAO = 'sa-east-1'
const LOCAL = process.env.STORAGE_LOCAL_DIR ?? path.join(os.homedir(), '.vegajus/armazenamento-local')
const NOME = /^VegaJus-Admin-(\d+\.\d+\.\d+)(?:-(mac-arm64|mac-x64|windows-x64))?\.(dmg|exe|apk)$/
const EXTENSAO = { android: 'apk', 'mac-arm64': 'dmg', 'mac-x64': 'dmg', 'windows-x64': 'exe' }

/** Aparelho e versão pelo nome, ou `null` se não é um app do painel. */
function identificar(arquivo) {
  const [, versao, sufixo, extensao] = NOME.exec(path.basename(arquivo)) ?? []
  const aparelho = sufixo ?? 'android'
  return versao && EXTENSAO[aparelho] === extensao ? { aparelho, versao } : null
}

function descrever(arquivo) {
  const { aparelho, versao } = identificar(arquivo) ?? {}
  if (!versao) throw new Error(`${path.basename(arquivo)} não é um app do painel de produção.`)
  const dados = fs.readFileSync(arquivo)
  const file = path.basename(arquivo)
  return {
    arquivo,
    pasta: `platform-app/${aparelho}`,
    manifesto: { version: versao, file, sizeBytes: dados.length, sha256: createHash('sha256').update(dados).digest('hex') }
  }
}

function enviarLocal({ arquivo, pasta, manifesto }) {
  const destino = path.join(LOCAL, pasta, manifesto.version)
  fs.mkdirSync(destino, { recursive: true })
  fs.copyFileSync(arquivo, path.join(destino, manifesto.file))
  fs.writeFileSync(path.join(LOCAL, pasta, 'manifest.json'), JSON.stringify(manifesto))
}

const s3 = (...argumentos) => ['s3api', ...argumentos, '--bucket', BUCKET, '--region', REGIAO]

function enviarS3({ arquivo, pasta, manifesto }) {
  const chave = `${pasta}/${manifesto.version}/${manifesto.file}`
  const guardado = spawnSync('aws', s3('head-object', '--key', chave), { encoding: 'utf8' })
  if (guardado.status === 0) {
    // Versão publicada não muda de conteúdo: quem já baixou teria outro arquivo com o mesmo número.
    if (JSON.parse(guardado.stdout).Metadata?.sha256 !== manifesto.sha256)
      throw new Error(`${chave} já existe com outro conteúdo. Suba a versão.`)
  } else if (/\b404\b/.test(guardado.stderr)) {
    execFileSync('aws', s3('put-object', '--key', chave, '--body', arquivo, '--if-none-match', '*',
      '--content-type', 'application/octet-stream', '--metadata', `sha256=${manifesto.sha256}`), { stdio: ['ignore', 'ignore', 'inherit'] })
  } else throw new Error(guardado.stderr || String(guardado.error))
  const temporario = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'manifesto-')), 'manifest.json')
  fs.writeFileSync(temporario, JSON.stringify(manifesto))
  execFileSync('aws', s3('put-object', '--key', `${pasta}/manifest.json`, '--body', temporario,
    '--content-type', 'application/json'), { stdio: ['ignore', 'ignore', 'inherit'] })
}

function principal([destino, ...arquivos]) {
  const enviar = { local: enviarLocal, s3: enviarS3 }[destino]
  if (!enviar || !arquivos.length) throw new Error('Uso: node scripts/enviar-painel.js local|s3 <arquivos>')
  // Fora do código: este repositório é público.
  if (destino === 's3' && !BUCKET) throw new Error('Informe o bucket privado em VEGAJUS_BUCKET.')
  // Descreve todos antes: um nome errado não deixa a metade publicada.
  for (const item of arquivos.map(descrever)) {
    enviar(item)
    console.log(`${item.pasta}  ${item.manifesto.version}  ${item.manifesto.sizeBytes} bytes  ${item.manifesto.sha256}`)
  }
}

if (require.main === module) {
  try {
    principal(process.argv.slice(2))
  } catch (erro) {
    console.error(erro.message)
    process.exitCode = 1
  }
}
module.exports = { identificar }
