'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { identificar } = require('../scripts/enviar-painel')

test('o nome do arquivo diz o aparelho e a versão', () => {
  assert.deepEqual(identificar('dist/admin/VegaJus-Admin-1.0.0-mac-arm64.dmg'), { aparelho: 'mac-arm64', versao: '1.0.0' })
  assert.deepEqual(identificar('VegaJus-Admin-1.0.0-mac-x64.dmg'), { aparelho: 'mac-x64', versao: '1.0.0' })
  assert.deepEqual(identificar('VegaJus-Admin-1.0.0-windows-x64.exe'), { aparelho: 'windows-x64', versao: '1.0.0' })
  assert.deepEqual(identificar('VegaJus-Admin-1.1.1.apk'), { aparelho: 'android', versao: '1.1.1' })
})

test('recusa app do usuário, de desenvolvimento e extensão trocada', () => {
  for (const nome of [
    'VegaJus-1.2.2-mac-arm64.dmg',
    'VegaJus-Admin-Dev-1.0.0-mac-arm64.dmg',
    'VegaJus-Admin-1.0.0-rc.1-mac-arm64.dmg',
    'VegaJus-Admin-1.0.0-mac-arm64.exe',
    'VegaJus-Admin-1.0.0-windows-x64.dmg',
    'VegaJus-Admin-1.0.0.dmg',
    'VegaJus-Admin-1.0.0-windows-x64.exe.blockmap'
  ])
    assert.equal(identificar(nome), null, nome)
})
