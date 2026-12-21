'use strict'
const { VARIANTES } = require('./src/variantes')
const { versaoPainel } = require('./package.json')
const { VARIANTE, VERSAO } = process.env
if (!Object.hasOwn(VARIANTES, VARIANTE ?? ''))
  throw new Error(`Defina VARIANTE com um destes: ${Object.keys(VARIANTES).join(', ')} (veja os scripts do package.json).`)
const { nome, appId, pacote, painel, esquema } = VARIANTES[VARIANTE]
const versao = VERSAO ?? (painel ? versaoPainel : undefined)
const icones = painel ? 'recursos/painel' : 'recursos'
// Sem espaço: o nome vira chave no S3 e endereço de download.
const arquivo = painel ? nome.replaceAll(' ', '-') : '${productName}'

module.exports = {
  appId,
  productName: nome,
  copyright: 'VegaJus',
  directories: { output: `dist/${VARIANTE}`, buildResources: 'recursos' },
  files: ['src/**/*', 'package.json'],
  // Na esteira a versão vem da tag (`1.1.0-rc.1`); fora dela, do package.json, que guarda à parte a do painel.
  extraMetadata: { variante: VARIANTE, name: pacote, productName: nome, ...(versao && { version: versao }) },
  asar: true,
  npmRebuild: false,
  // Quem publica o Release é a esteira (os scripts usam `--publish never`). Isto gera o `latest.yml` e diz ao app
  // do Windows onde procurar; `channel` fixo porque uma pré-versão geraria `rc.yml`.
  publish: VARIANTE !== 'producao' ? null : { provider: 'github', owner: 'andromeda442', repo: 'vegajus-desktop', channel: 'latest' },
  protocols: esquema ? [{ name: 'VegaJus', schemes: [esquema] }] : [],
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    grantFileProtocolExtraPrivileges: false
  },
  mac: {
    category: 'public.app-category.business',
    icon: `${icones}/icone.icns`,
    // Sem certificado: assinatura ad-hoc, sem a qual o Apple Silicon nem abre o app.
    identity: '-',
    hardenedRuntime: false,
    gatekeeperAssess: false,
    notarize: false,
    artifactName: `${arquivo}-\${version}-mac-\${arch}.\${ext}`,
    // O painel não usa microfone, câmera nem localização.
    extendInfo: painel ? {} : {
      NSMicrophoneUsageDescription: 'O VegaJus usa o microfone para gravar os áudios que você envia nas conversas.',
      NSCameraUsageDescription: 'O VegaJus usa a câmera para fotografar documentos e o rosto na assinatura.',
      NSLocationUsageDescription: 'O VegaJus usa a localização para sugerir endereços próximos.',
      NSLocationWhenInUseUsageDescription: 'O VegaJus usa a localização para sugerir endereços próximos.'
    }
  },
  dmg: { title: '${productName} ${version}', sign: false },
  win: {
    icon: `${icones}/icone.ico`,
    artifactName: `${arquivo}-\${version}-windows-\${arch}.\${ext}`
  },
  nsis: {
    oneClick: true,
    perMachine: false,
    language: '1046',
    shortcutName: nome,
    // A sessão fica sem cifra no disco: desinstalar tem de levá-la junto. Atualizar não apaga nada.
    deleteAppDataOnUninstall: true
  }
}
