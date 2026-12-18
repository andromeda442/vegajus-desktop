'use strict'
const { systemPreferences } = require('electron')
const { mesmaOrigem } = require('./destinos')

const LIBERADAS = new Set([
  'media',
  'geolocation',
  'geolocation-approximate',
  'clipboard-read',
  'clipboard-sanitized-write'
])

/** Microfone, câmera, localização e área de transferência só para a origem do app; o resto é negado. */
function restringirPermissoes(sessao, config) {
  const permitida = (permissao, origem) =>
    LIBERADAS.has(permissao) && mesmaOrigem(origem, config.origemApp)

  sessao.setPermissionCheckHandler((_conteudo, permissao, origem) =>
    permitida(permissao, origem)
  )
  sessao.setPermissionRequestHandler(async (_conteudo, permissao, responder, detalhes) => {
    const origem = detalhes.securityOrigin || detalhes.requestingUrl
    if (!permitida(permissao, origem)) return responder(false)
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

module.exports = { restringirPermissoes }
