'use strict'
// Gera os números de src/selos/, sobrepostos ao ícone na barra de tarefas do Windows. Precisa do rsvg-convert.
const { execFileSync } = require('node:child_process')
const path = require('node:path')

const VERDE = '#627d01' // musgo dos contadores da sidebar
for (const texto of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '9+']) {
  const tamanho = texto.length > 1 ? 18 : 23
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<circle cx="16" cy="16" r="16" fill="${VERDE}"/>
<text x="16" y="${16 + tamanho * 0.36}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${tamanho}" fill="#fff">${texto}</text></svg>`
  const arquivo = path.join(__dirname, '../src/selos', `${texto.replace('+', 'mais')}.png`)
  execFileSync('rsvg-convert', ['-w', '32', '-h', '32', '-o', arquivo], { input: svg })
}
