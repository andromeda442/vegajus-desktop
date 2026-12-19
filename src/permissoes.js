'use strict'
const { systemPreferences } = require('electron')
const { mesmaOrigem } = require('./destinos')

const LIBERADAS = new Set([
  'media',
  'geolocation',
  'geolocation-approximate',
  'clipboard-read',
  'clipboard-sanitized-write',
  'notifications',
  'fullscreen'
])
/** Player da Academy (`YoutubePlayer`, no web client): o pedido de tela cheia vem do iframe, não do app. */
const ORIGEM_PLAYER = 'https://www.youtube-nocookie.com'

/** Só a origem do app pede permissão; a exceção é a tela cheia do player dentro de uma página do app. */
function permitida(permissao, origem, pagina, config) {
  if (!LIBERADAS.has(permissao)) return false
  if (mesmaOrigem(origem, config.origemApp)) return true
  return (
    permissao === 'fullscreen' &&
    mesmaOrigem(origem, ORIGEM_PLAYER) &&
    mesmaOrigem(pagina, config.origemApp)
  )
}

function restringirPermissoes(sessao, config) {
  sessao.setPermissionCheckHandler((conteudo, permissao, origem) =>
    permitida(permissao, origem, conteudo?.getURL(), config)
  )
  sessao.setPermissionRequestHandler(async (conteudo, permissao, responder, detalhes) => {
    const origem = detalhes.securityOrigin || detalhes.requestingUrl
    if (!permitida(permissao, origem, conteudo.getURL(), config)) return responder(false)
    if (permissao !== 'media' || process.platform !== 'darwin') return responder(true)
    // No Mac o sistema também pergunta; sem este pedido explícito a gravação sairia muda.
    for (const tipo of detalhes.mediaTypes ?? []) {
      const alvo = tipo === 'video' ? 'camera' : 'microphone'
      if (!(await systemPreferences.askForMediaAccess(alvo))) return responder(false)
    }
    responder(true)
  })
  sessao.setDevicePermissionHandler(() => false)
}

module.exports = { restringirPermissoes, permitida }
