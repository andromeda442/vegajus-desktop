'use strict'
// Imita, numa pasta local, a rota de atualização do Windows na API (`/api/public/apps/windows-x64/update/`): entrega o
// `latest.yml` e responde ao pedido do `.exe` com um redirecionamento, como a API faz para o link assinado do S3.
// Usado pela esteira `ensaiar-atualizacao.yml` e pelo teste `testes/atualizacao-real.js`.
//
//   node scripts/servidor-atualizacao.js dist/ensaio 47615
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')

const ROTA = '/api/public/apps/windows-x64/update/'
// No servidor de teste do backend o redirecionamento vai para esta rota; em produção, para o S3 assinado.
const ARQUIVO = '/api/public/apps/windows-x64/file'

/** `path:` do `latest.yml`, o nome do instalador vigente. */
function instaladorVigente(pasta) {
  const yml = fs.readFileSync(path.join(pasta, 'latest.yml'), 'utf8')
  return /^path: *'?([^'\r\n]+?)'? *$/m.exec(yml)?.[1] ?? null
}

function criarServidor(pasta) {
  const pedidos = []
  const servidor = http.createServer((pedido, resposta) => {
    const url = new URL(pedido.url, 'http://localhost')
    pedidos.push(url.pathname)
    const responder = (status, cabecalhos = {}, corpo) => {
      resposta.writeHead(status, { 'cache-control': 'no-store', ...cabecalhos })
      resposta.end(corpo)
    }
    if (pedido.method !== 'GET') return responder(405)
    const vigente = instaladorVigente(pasta)
    if (url.pathname === `${ROTA}latest.yml`)
      return responder(200, { 'content-type': 'text/yaml' }, fs.readFileSync(path.join(pasta, 'latest.yml')))
    if (vigente && url.pathname === `${ROTA}${encodeURIComponent(vigente)}`) {
      const destino = new URL(`${ARQUIVO}?X-Amz-Signature=ensaio`, `http://${pedido.headers.host}`)
      return responder(302, { location: destino.href })
    }
    if (vigente && url.pathname === ARQUIVO) {
      const arquivo = path.join(pasta, vigente)
      resposta.writeHead(200, {
        'cache-control': 'no-store',
        'content-type': 'application/octet-stream',
        'content-length': fs.statSync(arquivo).size
      })
      return fs.createReadStream(arquivo).pipe(resposta)
    }
    responder(404)
  })
  servidor.pedidos = pedidos
  return servidor
}

if (require.main === module) {
  const [pasta, porta = '47615'] = process.argv.slice(2)
  if (!pasta) {
    console.error('Uso: node scripts/servidor-atualizacao.js <pasta com latest.yml e o .exe> [porta]')
    process.exit(1)
  }
  // Sem endereço fixo: atende `localhost` tanto por 127.0.0.1 quanto por ::1.
  criarServidor(pasta).listen(Number(porta), () =>
    console.log(`Atualização de teste em http://localhost:${porta}${ROTA} (instalador: ${instaladorVigente(pasta)})`)
  )
}

module.exports = { criarServidor, instaladorVigente, ROTA }
