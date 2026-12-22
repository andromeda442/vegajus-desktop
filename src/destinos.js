'use strict'

/** Regras de navegação, sem depender do Electron. Sempre sobre a URL já analisada, nunca por `includes`. */

function analisar(endereco) {
  try {
    return new URL(endereco)
  } catch {
    return null
  }
}

function mesmaOrigem(endereco, origem) {
  return analisar(endereco)?.origin === origem
}

/** Páginas que podem abrir dentro de uma janela do VegaJus. */
function ehInterno(endereco, config) {
  const url = analisar(endereco)
  if (!url) return false
  // `blob:` herda a origem de quem o criou; `new URL('blob:https://x/…').origin` já a devolve.
  if (!['https:', 'http:', 'blob:'].includes(url.protocol)) return false
  return url.origin === config.origemApp || url.origin === config.origemApi
}

/** Página do site em si, sem a API nem conteúdo `blob:`: a única que pode pedir a digital à casca. */
function doApp(endereco, config) {
  return /^https?:/.test(endereco) && mesmaOrigem(endereco, config.origemApp)
}

/** Janela em branco que o próprio app preenche em seguida (relatório, pagamento, Google Docs). */
function ehJanelaEmBranco(endereco) {
  return endereco === '' || endereco === 'about:blank'
}

/**
 * Endereço a entregar ao navegador do sistema, ou `null` quando ele não pode sair daqui.
 * Só `https:` e `mailto:` saem; link `http:` de terceiros é promovido a `https:`.
 */
function enderecoExterno(endereco) {
  const url = analisar(endereco)
  if (!url) return null
  if (url.protocol === 'http:') url.protocol = 'https:'
  if (url.protocol === 'https:') return url.username || url.password ? null : url.href
  return url.protocol === 'mailto:' ? url.href : null
}

/**
 * Exceção à navegação travada (decisão de 18/12/2026): o login da Meta que conecta o WhatsApp e o Meta
 * Ads devolve o resultado à janela que o abriu, então precisa ficar no app. Vale só para a tela de autorização;
 * link comum do Facebook segue para o navegador.
 */
const ORIGENS_LOGIN_META = new Set(['https://www.facebook.com', 'https://web.facebook.com'])
const CAMINHO_LOGIN_META = /^\/(v\d+\.\d+\/)?dialog\/oauth\/?$/

function ehLoginDaMeta(endereco) {
  const url = analisar(endereco)
  return !!url && ORIGENS_LOGIN_META.has(url.origin) && CAMINHO_LOGIN_META.test(url.pathname)
}

/** Por onde a janela do login passa depois de aberta: cadastro do WhatsApp em `business` e retorno em `staticxx`. */
const ORIGENS_META = new Set([
  ...ORIGENS_LOGIN_META,
  'https://business.facebook.com',
  'https://m.facebook.com',
  'https://staticxx.facebook.com'
])
const ehDaMeta = (endereco) => ORIGENS_META.has(analisar(endereco)?.origin)

/**
 * Atualização do app: só as rotas públicas de apps da API da variante e os links assinados do armazenamento para onde
 * ela redireciona o download do Windows. Vale para a consulta de versão e para o download; as janelas continuam
 * travadas no VegaJus.
 */
const CAMINHO_APPS = '/api/public/apps/'
/**
 * O repositório é público e o nome do bucket fica fora dele: aceita qualquer bucket em São Paulo pelo endereço
 * virtual (`<bucket>.s3.sa-east-1.amazonaws.com`, o que o backend assina), mas só na pasta dos apps do usuário e só com
 * assinatura. Sem ela o bucket responde 403, e quem assina é a API, a única que o app consulta.
 */
const HOST_DO_ARMAZENAMENTO = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]\.s3\.sa-east-1\.amazonaws\.com$/
const PASTA_DO_ARMAZENAMENTO = '/user-app/'

function linkAssinado(url) {
  return (
    url.protocol === 'https:' &&
    url.port === '' &&
    HOST_DO_ARMAZENAMENTO.test(url.hostname) &&
    url.pathname.startsWith(PASTA_DO_ARMAZENAMENTO) &&
    url.searchParams.get('X-Amz-Algorithm') === 'AWS4-HMAC-SHA256' &&
    !!url.searchParams.get('X-Amz-Signature')
  )
}

function ehDaAtualizacao(endereco, config) {
  const url = analisar(endereco)
  if (!url || url.username || url.password) return false
  const origens = [config.versaoNova, config.atualizacaoWindows].map((rota) => analisar(rota)?.origin).filter(Boolean)
  // `URL` já resolveu `..` e `%2e%2e`: o caminho aqui é o que o servidor vai receber.
  if (origens.includes(url.origin)) return url.pathname.startsWith(CAMINHO_APPS)
  return !!config.atualizacaoWindows && linkAssinado(url)
}

/** Endereço de download que a API informa para o aparelho, montado sobre a origem dela; `null` se vier outra coisa. */
function enderecoDeDownload(caminho, config) {
  if (!/^\/api\/public\/apps\/[a-z0-9-]{1,32}\/download$/.test(caminho ?? '')) return null
  const origem = analisar(config.versaoNova)?.origin
  return origem ? new URL(caminho, origem).href : null
}

const PAGINA_DE_DOWNLOAD = 'https://vegajus.com.br/baixar'

const LIBERADAS = new Set([
  'media',
  'geolocation',
  'geolocation-approximate',
  'clipboard-read',
  'clipboard-sanitized-write',
  'notifications',
  'fullscreen'
])
/** O painel não grava, não localiza e não notifica: só copia e abre o vídeo da Academy em tela cheia. */
const LIBERADAS_NO_PAINEL = new Set(['clipboard-read', 'clipboard-sanitized-write', 'fullscreen'])
/** Player da Academy (`YoutubePlayer`, no web client): o pedido de tela cheia vem do iframe, não do app. */
const ORIGEM_PLAYER = 'https://www.youtube-nocookie.com'

/** Só a origem do app pede permissão; a exceção é a tela cheia do player dentro de uma página do app. */
function permitida(permissao, origem, pagina, config) {
  if (!(config.painel ? LIBERADAS_NO_PAINEL : LIBERADAS).has(permissao)) return false
  if (mesmaOrigem(origem, config.origemApp)) return true
  return (
    permissao === 'fullscreen' &&
    mesmaOrigem(origem, ORIGEM_PLAYER) &&
    mesmaOrigem(pagina, config.origemApp)
  )
}

module.exports = {
  permitida,
  PAGINA_DE_DOWNLOAD,
  ehDaAtualizacao,
  enderecoDeDownload,
  mesmaOrigem,
  doApp,
  ehInterno,
  ehJanelaEmBranco,
  enderecoExterno,
  ehLoginDaMeta,
  ehDaMeta
}
