'use strict'
const { VARIANTE, VERSAO } = process.env
if (!['producao', 'desenvolvimento'].includes(VARIANTE))
  throw new Error('Defina VARIANTE=producao ou VARIANTE=desenvolvimento (veja os scripts do package.json).')
const dev = VARIANTE === 'desenvolvimento'
const nome = dev ? 'VegaJus Dev' : 'VegaJus'

module.exports = {
  appId: dev ? 'br.com.vegajus.desktop.dev' : 'br.com.vegajus.desktop',
  productName: nome,
  copyright: 'VegaJus',
  directories: { output: `dist/${VARIANTE}`, buildResources: 'recursos' },
  files: ['src/**/*', 'package.json'],
  // Na esteira a versão vem da tag (`1.1.0-rc.1`); fora dela, do package.json.
  extraMetadata: { variante: VARIANTE, productName: nome, ...(VERSAO && { version: VERSAO }) },
  asar: true,
  npmRebuild: false,
  // Quem publica o Release é a esteira (os scripts usam `--publish never`). Isto gera o `latest.yml` e diz ao app
  // do Windows onde procurar; `channel` fixo porque uma pré-versão geraria `rc.yml`.
  publish: dev ? null : { provider: 'github', owner: 'andromeda442', repo: 'vegajus-desktop', channel: 'latest' },
  protocols: [{ name: 'VegaJus', schemes: [dev ? 'vegajus-dev' : 'vegajus'] }],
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
    icon: 'recursos/icone-mac.png',
    // Sem certificado: assinatura ad-hoc, sem a qual o Apple Silicon nem abre o app.
    identity: '-',
    hardenedRuntime: false,
    gatekeeperAssess: false,
    notarize: false,
    artifactName: '${productName}-${version}-mac-${arch}.${ext}',
    extendInfo: {
      NSMicrophoneUsageDescription: 'O VegaJus usa o microfone para gravar os áudios que você envia nas conversas.',
      NSCameraUsageDescription: 'O VegaJus usa a câmera para fotografar documentos e o rosto na assinatura.',
      NSLocationUsageDescription: 'O VegaJus usa a localização para sugerir endereços próximos.',
      NSLocationWhenInUseUsageDescription: 'O VegaJus usa a localização para sugerir endereços próximos.'
    }
  },
  dmg: { title: '${productName} ${version}', sign: false },
  win: {
    icon: 'recursos/icone.png',
    artifactName: '${productName}-${version}-windows-${arch}.${ext}'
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
