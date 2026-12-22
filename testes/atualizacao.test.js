'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { configurarAtualizador } = require('../src/atualizador')
const { ehDaAtualizacao, enderecoDeDownload, ehInterno, enderecoExterno, PAGINA_DE_DOWNLOAD } = require('../src/destinos')
const { variante } = require('../src/variantes')
const { maisNova, versaoDoAparelho } = require('../src/versoes')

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

test('lê a versão do aparelho na lista da API', () => {
  const lista = [
    { platform: 'android', version: '1.4.0', downloadPath: '/api/public/apps/android/download' },
    { platform: 'mac-arm64', version: '1.4.0', downloadPath: '/api/public/apps/mac-arm64/download' },
    { platform: 'mac-x64', version: '1.3.9', downloadPath: '/api/public/apps/mac-x64/download' }
  ]
  assert.deepEqual(versaoDoAparelho(lista, 'mac-arm64'), { versao: '1.4.0', caminho: '/api/public/apps/mac-arm64/download' })
  assert.equal(versaoDoAparelho(lista, 'mac-x64').versao, '1.3.9')
  assert.equal(versaoDoAparelho(lista, 'windows-x64'), null)
  for (const resposta of [null, {}, { code: 'APP_RELEASES_UNAVAILABLE' }, [{ platform: 'mac-arm64', version: '<b>', downloadPath: '/x' }]])
    assert.equal(versaoDoAparelho(resposta, 'mac-arm64'), null)
  assert.equal(versaoDoAparelho([{ platform: 'mac-arm64', version: '1.4.0' }], 'mac-arm64'), null)
})

test('o download do aviso é a rota da API, nunca outro endereço que venha na resposta', () => {
  const producao = variante('producao')
  assert.equal(enderecoDeDownload('/api/public/apps/mac-arm64/download', producao), 'https://api.vegajus.com.br/api/public/apps/mac-arm64/download')
  assert.equal(
    enderecoDeDownload('/api/public/apps/mac-x64/download', variante('desenvolvimento', {})),
    'http://localhost:8080/api/public/apps/mac-x64/download'
  )
  for (const caminho of [
    'https://golpe.com/api/public/apps/mac-arm64/download',
    '//golpe.com/api/public/apps/mac-arm64/download',
    '/api/public/apps/../admin/app',
    '/api/admin/apps/mac-arm64/download',
    '/api/public/apps/mac-arm64/download?x=1',
    null
  ])
    assert.equal(enderecoDeDownload(caminho, producao), null, String(caminho))
  assert.equal(enderecoDeDownload('/api/public/apps/mac-arm64/download', variante('admin')), null)
})

const assinado = (caminho, host = 'vegajus-arquivos-teste.s3.sa-east-1.amazonaws.com') =>
  `https://${host}${caminho}?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=x&X-Amz-Expires=300&X-Amz-Signature=abc123`

test('a atualização só fala com as rotas de apps da API e com o link assinado do instalador', () => {
  const producao = variante('producao')
  for (const url of [
    producao.versaoNova,
    `${producao.atualizacaoWindows}latest.yml?noCache=1kaf2305a`,
    `${producao.atualizacaoWindows}VegaJus-1.4.0-windows-x64.exe`,
    assinado('/user-app/windows-x64/1.4.0/VegaJus-1.4.0-windows-x64.exe')
  ])
    assert.equal(ehDaAtualizacao(url, producao), true, url)
  for (const url of [
    'https://api.vegajus.com.br/api/auth/me',
    'https://api.vegajus.com.br/api/admin/apps',
    'https://api.vegajus.com.br/api/public/apps/../auth/me',
    'https://api.vegajus.com.br/api/public/appsx/releases',
    'http://api.vegajus.com.br/api/public/apps/releases',
    'https://usuario:senha@api.vegajus.com.br/api/public/apps/releases',
    'https://api.vegajus.com.br.golpe.com/api/public/apps/releases',
    'https://app.vegajus.com.br/',
    // Sem assinatura, de outra pasta, de outra região ou de outro jeito de escrever o endereço.
    'https://vegajus-arquivos-teste.s3.sa-east-1.amazonaws.com/user-app/windows-x64/1.4.0/VegaJus-1.4.0-windows-x64.exe',
    assinado('/platform-app/windows-x64/1.0.1/VegaJus-Admin-1.0.1-windows-x64.exe'),
    assinado('/user-app/x', 'vegajus-arquivos-teste.s3.us-east-1.amazonaws.com'),
    assinado('/user-app/x', 'golpe.vegajus.s3.sa-east-1.amazonaws.com'),
    assinado('/user-app/x', 's3.sa-east-1.amazonaws.com'),
    assinado('/user-app/x', 'vegajus-arquivos-teste.s3.sa-east-1.amazonaws.com.golpe.com'),
    assinado('/user-app/x').replace('https:', 'http:'),
    assinado('/user-app/x').replace('.com/', '.com:8443/'),
    // O GitHub não é mais destino de nada.
    'https://api.github.com/repos/andromeda442/vegajus-desktop/releases/latest',
    'https://github.com/andromeda442/vegajus-desktop/releases/download/v1.3.1/latest.yml',
    'https://release-assets.githubusercontent.com/github-production-release-asset/1/2?sp=r',
    ''
  ])
    assert.equal(ehDaAtualizacao(url, producao), false, url)
})

test('o Mac e o painel não alcançam o armazenamento', () => {
  const link = assinado('/user-app/mac-arm64/1.4.0/VegaJus-1.4.0-mac-arm64.dmg')
  assert.equal(ehDaAtualizacao(link, variante('desenvolvimento', {})), false)
  const painel = variante('admin')
  assert.equal(ehDaAtualizacao(link, painel), false)
  assert.equal(ehDaAtualizacao('https://api.vegajus.com.br/api/public/apps/releases', painel), false)
})

test('o desenvolvimento consulta o servidor de teste, e o ensaio, a máquina da esteira', () => {
  const dev = variante('desenvolvimento', {})
  assert.equal(ehDaAtualizacao('http://localhost:8080/api/public/apps/releases', dev), true)
  assert.equal(ehDaAtualizacao('http://localhost:8080/api/public/apps/mac-arm64/file', dev), true)
  assert.equal(ehDaAtualizacao('http://localhost:8080/api/auth/me', dev), false)
  assert.equal(dev.atualizacaoWindows, null)
  const ensaio = variante('ensaio')
  assert.equal(ehDaAtualizacao('http://localhost:47615/api/public/apps/windows-x64/update/latest.yml', ensaio), true)
  assert.equal(ehDaAtualizacao('http://localhost:8080/api/public/apps/windows-x64/update/latest.yml', ensaio), false)
  // Fora da atualização, o ensaio é a produção.
  for (const campo of ['nome', 'appId', 'pacote', 'origemApp', 'origemApi', 'esquema', 'ferramentasDev'])
    assert.equal(ensaio[campo], variante('producao')[campo], campo)
})

test('a API não vira destino de download dentro das janelas, e a página de download abre no navegador', () => {
  const producao = variante('producao')
  assert.equal(ehInterno(PAGINA_DE_DOWNLOAD, producao), false)
  assert.equal(ehInterno(assinado('/user-app/x'), producao), false)
  assert.equal(enderecoExterno(PAGINA_DE_DOWNLOAD), PAGINA_DE_DOWNLOAD)
  assert.equal(enderecoExterno('https://api.vegajus.com.br/api/public/apps/mac-arm64/download'), 'https://api.vegajus.com.br/api/public/apps/mac-arm64/download')
})

test('o atualizador do Windows usa a rota da variante, sem download diferencial', () => {
  const chamadas = []
  const falso = { setFeedURL: (opcoes) => chamadas.push(opcoes) }
  configurarAtualizador(falso, variante('producao'))
  assert.deepEqual(chamadas, [
    { provider: 'generic', url: 'https://api.vegajus.com.br/api/public/apps/windows-x64/update/', channel: 'latest' }
  ])
  assert.equal(falso.disableDifferentialDownload, true)
  assert.equal(falso.disableWebInstaller, true)
  assert.equal(falso.allowPrerelease, false)
  assert.equal(falso.autoInstallOnAppQuit, true)
})
