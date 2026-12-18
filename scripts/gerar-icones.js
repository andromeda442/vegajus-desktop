'use strict'
// Gera os PNG de recursos/ a partir do ícone já usado no Android. Precisa do rsvg-convert (librsvg).
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const origem = path.join(__dirname, '../../vegajus-android/icones/icon.svg')
const destino = path.join(__dirname, '../recursos')
const desenho = fs.readFileSync(origem, 'utf8').replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '')
// Grade do macOS: quadro de 824 px num arquivo de 1024 px, com margem transparente.
const mac = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="none" stroke-linecap="round">
<g transform="translate(100 100) scale(${824 / 120})">${desenho}</g></svg>`

const temporario = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'icone-')), 'mac.svg')
fs.writeFileSync(temporario, mac)
for (const [svg, png] of [
  [temporario, 'icone-mac.png'],
  [origem, 'icone.png']
])
  execFileSync('rsvg-convert', ['-w', '1024', '-h', '1024', svg, '-o', path.join(destino, png)])
