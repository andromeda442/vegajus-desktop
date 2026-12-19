'use strict'
const { systemPreferences } = require('electron')
const { permitida } = require('./destinos')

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

module.exports = { restringirPermissoes }
