'use strict'

/**
 * Volta do Google pelo navegador do sistema: `vegajus://google/entrar?code=…&state=…`. Qualquer site pode chamar
 * este endereço, então aqui só passa o formato exato; quem autoriza é o site, que confere o `state` guardado no app.
 */
const ROTAS = {
  '/entrar': '/entrar/google/retorno',
  // Agenda/Meet e Google Ads dividem a página de retorno, como no navegador.
  '/integracoes': '/integracoes/google/retorno'
}
const PARAMETROS = {
  code: /^[\w\-./~+=]{1,512}$/,
  // O web marca com `desktop.` o pedido que nasceu no app (`desktop-google-return.ts`).
  state: /^desktop\.[\w\-.~=]{1,1500}$/,
  error: /^[a-z_]{1,64}$/
}
// O Windows corta endereços maiores que isso.
const LIMITE = 2048

/** Página do app que conclui o retorno, ou `null` quando o endereço não é um retorno válido. */
function destinoDoRetorno(endereco, config) {
  if (!config.esquema || typeof endereco !== 'string' || endereco.length > LIMITE) return null
  let url
  try {
    url = new URL(endereco)
  } catch {
    return null
  }
  if (url.protocol !== `${config.esquema}:` || url.username || url.password || url.port || url.hash) return null
  if (url.host !== 'google' || !Object.hasOwn(ROTAS, url.pathname)) return null

  const destino = new URL(ROTAS[url.pathname], config.origemApp)
  for (const [nome, valor] of url.searchParams) {
    if (!Object.hasOwn(PARAMETROS, nome) || destino.searchParams.has(nome)) return null
    if (!PARAMETROS[nome].test(valor)) return null
    destino.searchParams.set(nome, valor)
  }
  const { searchParams } = destino
  // Sempre o `state`, com a autorização ou com a recusa, nunca as duas.
  if (!searchParams.has('state') || searchParams.has('code') === searchParams.has('error')) return null
  return destino.href
}

/** No Windows o endereço chega como argumento da linha de comando. */
function enderecoNosArgumentos(argumentos, config) {
  if (!config.esquema) return null
  return argumentos.find((argumento) => argumento.toLowerCase().startsWith(`${config.esquema}:`)) ?? null
}

module.exports = { destinoDoRetorno, enderecoNosArgumentos }
