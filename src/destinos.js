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
 * Atualização do app: só o repositório dele no GitHub e o endereço para onde o GitHub manda os arquivos do Release.
 * Vale para a consulta de versão e para o download no Windows; as janelas continuam travadas no VegaJus.
 */
const REPOSITORIO = 'andromeda442/vegajus-desktop'
const DESTINOS_ATUALIZACAO = {
  'https://api.github.com': `/repos/${REPOSITORIO}/releases`,
  'https://github.com': `/${REPOSITORIO}/releases`,
  'https://release-assets.githubusercontent.com': '/',
  'https://objects.githubusercontent.com': '/'
}

function ehDaAtualizacao(endereco) {
  const url = analisar(endereco)
  if (!url || !Object.hasOwn(DESTINOS_ATUALIZACAO, url.origin)) return false
  const caminho = DESTINOS_ATUALIZACAO[url.origin]
  // `/releases`, `/releases/…` e `/releases.atom`, mas não `/releases-outro`.
  return caminho === '/' || (url.pathname.startsWith(caminho) && /^($|[/.])/.test(url.pathname.slice(caminho.length)))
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
  mesmaOrigem,
  doApp,
  ehInterno,
  ehJanelaEmBranco,
  enderecoExterno,
  ehLoginDaMeta,
  ehDaMeta
}
