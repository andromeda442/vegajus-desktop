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

/** Resposta da API do GitHub: um Release (`/latest`) ou a lista deles. Devolve a versão sem o `v`. */
function versaoPublicada(resposta) {
  const release = Array.isArray(resposta) ? resposta.find(({ draft }) => !draft) : resposta
  return partes(release?.tag_name) ? release.tag_name.replace(/^v/, '') : null
}

module.exports = { maisNova, versaoPublicada }
