'use strict'

/**
 * Endereços e identidade de cada variante. O empacotador lê daqui o nome e o `appId` e grava `variante` no package.json
 * do app; qualquer valor desconhecido cai na produção.
 */
const USUARIO = {
  nome: 'VegaJus',
  appId: 'br.com.vegajus.desktop',
  // Também é a pasta de instalação no Windows: dois apps com o mesmo pacote se sobrescreveriam.
  pacote: 'vegajus-desktop',
  // O site reconhece o app por este marcador no user agent.
  marcador: 'VegaJusDesktop',
  // Completam a frase do Touch ID: "VegaJus está tentando …".
  motivosDigital: { cadastrar: 'cadastrar a digital na sua conta', entrar: 'entrar na sua conta' },
  painel: false
}

/**
 * "VegaJus Admin", o painel da plataforma. Só a origem do painel abre dentro; sem protocolo próprio, login da Meta,
 * contador, abertura ao iniciar nem atualização sozinha: quem avisa de versão nova é o próprio painel.
 */
const PAINEL = {
  nome: 'VegaJus Admin',
  appId: 'br.com.vegajus.admin.desktop',
  pacote: 'vegajus-admin-desktop',
  marcador: 'VegaJusAdminDesktop',
  motivosDigital: { cadastrar: 'cadastrar a passkey do painel', entrar: 'entrar no painel' },
  painel: true,
  origemApi: null,
  versaoNova: null,
  atualizacaoWindows: null,
  esquema: null
}

/**
 * Os instaladores do usuário saem do armazenamento privado pela API (decisão de 22/12/2026): nada vem mais do GitHub.
 * `versaoNova` é a lista pública de versões, que o Mac consulta; `atualizacaoWindows`, a pasta que o `electron-updater`
 * lê (`latest.yml` e o `.exe`, este por um link assinado de 5 minutos).
 */
const APPS_PRODUCAO = 'https://api.vegajus.com.br/api/public/apps'

const VARIANTES = {
  producao: {
    ...USUARIO,
    inicio: 'https://app.vegajus.com.br/',
    origemApp: 'https://app.vegajus.com.br',
    origemApi: 'https://api.vegajus.com.br',
    versaoNova: `${APPS_PRODUCAO}/releases`,
    atualizacaoWindows: `${APPS_PRODUCAO}/windows-x64/update/`,
    esquema: 'vegajus',
    ferramentasDev: false
  },
  desenvolvimento: {
    ...USUARIO,
    nome: 'VegaJus Dev',
    appId: 'br.com.vegajus.desktop.dev',
    inicio: 'http://localhost:5175/',
    origemApp: 'http://localhost:5175',
    origemApi: 'http://localhost:8080',
    // O backend do servidor de teste, com os arquivos de `~/.vegajus/armazenamento-local/user-app/`.
    versaoNova: 'http://localhost:8080/api/public/apps/releases',
    // Fora do pacote, e sem ser produção, o Windows não se atualiza sozinho.
    atualizacaoWindows: null,
    // Próprio, para não disputar o `vegajus://` com o app instalado.
    esquema: 'vegajus-dev',
    ferramentasDev: true
  },
  admin: {
    ...PAINEL,
    inicio: 'https://admin.vegajus.com.br/',
    origemApp: 'https://admin.vegajus.com.br',
    ferramentasDev: false
  },
  /**
   * Só para a esteira `ensaiar-atualizacao.yml`: é a produção, com a mesma identidade (instala no mesmo lugar e o teste
   * do Windows a reconhece), mas a atualização vem de um servidor de teste na própria máquina da esteira.
   */
  ensaio: {
    ...USUARIO,
    inicio: 'https://app.vegajus.com.br/',
    origemApp: 'https://app.vegajus.com.br',
    origemApi: 'https://api.vegajus.com.br',
    versaoNova: null,
    atualizacaoWindows: 'http://localhost:47615/api/public/apps/windows-x64/update/',
    esquema: 'vegajus',
    ferramentasDev: false
  },
  adminDesenvolvimento: {
    ...PAINEL,
    nome: 'VegaJus Admin Dev',
    appId: 'br.com.vegajus.admin.desktop.dev',
    pacote: 'vegajus-admin-desktop-dev',
    inicio: 'http://admin.localhost:5175/',
    origemApp: 'http://admin.localhost:5175',
    ferramentasDev: true
  }
}

/** `VEGAJUS_DEV_ORIGEM=http://localhost:<porta>` (no painel, `http://admin.localhost:<porta>`) aponta a variante de desenvolvimento para outro servidor local. */
function variante(nome, ambiente = process.env) {
  const escolhida = Object.hasOwn(VARIANTES, nome ?? '') ? VARIANTES[nome] : VARIANTES.producao
  if (!escolhida.ferramentasDev) return escolhida
  const origem = ambiente.VEGAJUS_DEV_ORIGEM
  const formato = escolhida.painel ? /^http:\/\/admin\.localhost:\d{1,5}$/ : /^http:\/\/localhost:\d{1,5}$/
  if (!formato.test(origem ?? '')) return escolhida
  return { ...escolhida, inicio: `${origem}/`, origemApp: origem }
}

/**
 * User agent do app. O Electron já inclui o nome do app sem espaços: no painel seria `VegaJusAdmin/<versão>`, o marcador
 * do app Android dele, e o site o trataria como celular.
 */
function agente(padrao, config, versao) {
  const base = config.painel ? padrao.replace(/\bVegaJus\w*\/\S+\s*/g, '') : padrao
  return `${base} ${config.marcador}/${versao}`
}

module.exports = { variante, agente, VARIANTES }
