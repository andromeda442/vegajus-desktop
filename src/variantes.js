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
    versaoNova: 'https://api.github.com/repos/andromeda442/vegajus-desktop/releases/latest',
    ferramentasDev: false
  },
  desenvolvimento: {
    inicio: 'http://localhost:5175/',
    origemApp: 'http://localhost:5175',
    origemApi: 'http://localhost:8080',
    // A lista inclui as pré-versões, que o `latest` ignora: é assim que se ensaia o aviso.
    versaoNova: 'https://api.github.com/repos/andromeda442/vegajus-desktop/releases',
    ferramentasDev: true
  }
}

function variante(nome) {
  return Object.hasOwn(VARIANTES, nome) ? VARIANTES[nome] : VARIANTES.producao
}

module.exports = { variante }
