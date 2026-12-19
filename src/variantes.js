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
    esquema: 'vegajus',
    ferramentasDev: false
  },
  desenvolvimento: {
    inicio: 'http://localhost:5175/',
    origemApp: 'http://localhost:5175',
    origemApi: 'http://localhost:8080',
    // A lista inclui as pré-versões, que o `latest` ignora: é assim que se ensaia o aviso.
    versaoNova: 'https://api.github.com/repos/andromeda442/vegajus-desktop/releases',
    // Próprio, para não disputar o `vegajus://` com o app instalado.
    esquema: 'vegajus-dev',
    ferramentasDev: true
  }
}

/** `VEGAJUS_DEV_ORIGEM=http://localhost:<porta>` aponta a variante de desenvolvimento para outro servidor local. */
function variante(nome, ambiente = process.env) {
  if (nome !== 'desenvolvimento') return VARIANTES.producao
  const origem = ambiente.VEGAJUS_DEV_ORIGEM
  if (!/^http:\/\/localhost:\d{1,5}$/.test(origem ?? '')) return VARIANTES.desenvolvimento
  return { ...VARIANTES.desenvolvimento, inicio: `${origem}/`, origemApp: origem }
}

module.exports = { variante }
