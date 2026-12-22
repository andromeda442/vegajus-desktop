'use strict'

/** `v1.2.0` e `1.2.0-rc.1`, os dois formatos que publicamos. Qualquer outro texto não é versão. */
const FORMATO = /^v?(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?$/

function partes(versao) {
  const achado = FORMATO.exec(versao ?? '')
  // Sem `-rc`, a versão é final: vem depois de todos os candidatos dela.
  return achado && achado.slice(1).map((parte) => (parte === undefined ? Infinity : Number(parte)))
}

function maisNova(candidata, atual) {
  const a = partes(candidata)
  const b = partes(atual)
  if (!a || !b) return false
  const diferente = a.findIndex((parte, indice) => parte !== b[indice])
  return diferente >= 0 && a[diferente] > b[diferente]
}

/**
 * Resposta de `GET /api/public/apps/releases`: a lista de aparelhos com a versão vigente de cada um. Devolve a versão e
 * o caminho de download do aparelho pedido, ou `null` se ele não está na lista ou veio em formato estranho.
 */
function versaoDoAparelho(resposta, aparelho) {
  const item = Array.isArray(resposta) ? resposta.find((release) => release?.platform === aparelho) : null
  if (!partes(item?.version) || typeof item.downloadPath !== 'string') return null
  return { versao: item.version.replace(/^v/, ''), caminho: item.downloadPath }
}

module.exports = { maisNova, versaoDoAparelho }
