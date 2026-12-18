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

module.exports = { mesmaOrigem, ehInterno, ehJanelaEmBranco, enderecoExterno }
