'use strict'
// Nome antigo, mantido para os comandos já registrados nos handoffs: o envio dos dois produtos agora é
// `scripts/enviar-apps.js`, que aceita os mesmos argumentos (`local|s3 <arquivos>`).
const enviarApps = require('./enviar-apps')

if (require.main === module) {
  try {
    enviarApps.principal(process.argv.slice(2))
  } catch (erro) {
    console.error(erro.message)
    process.exitCode = 1
  }
}

module.exports = enviarApps
