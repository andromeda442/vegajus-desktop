'use strict'

/**
 * Endereços de cada variante. O empacotador grava `variante` no package.json do app;
 * qualquer valor desconhecido cai na produção.
 */
const VARIANTES = {
  producao: {
    inicio: 'https://app.vegajus.com.br/',
    origemApp: 'https://app.vegajus.com.br',
    origemApi: 'https://api.vegajus.com.br',
    ferramentasDev: false
  },
  desenvolvimento: {
    inicio: 'http://localhost:5175/',
    origemApp: 'http://localhost:5175',
    origemApi: 'http://localhost:8080',
    ferramentasDev: true
  }
}

function variante(nome) {
  return Object.hasOwn(VARIANTES, nome) ? VARIANTES[nome] : VARIANTES.producao
}

module.exports = { variante }
