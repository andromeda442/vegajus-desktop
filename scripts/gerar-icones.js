'use strict'
// Gera os ícones de recursos/ a partir de icone.svg, icone-medio.svg e icone-pequeno.svg. Só roda no Mac: precisa do
// rsvg-convert (librsvg) e do iconutil. Os arquivos gerados vão para o Git, e a esteira só os usa.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { inflateSync } = require('node:zlib')

const recursos = path.join(__dirname, '../recursos')
const ler = nome => fs.readFileSync(path.join(recursos, nome), 'utf8')
const completo = ler('icone.svg')
const medio = ler('icone-medio.svg')
const pequeno = ler('icone-pequeno.svg')

/** App do painel: a mesma marca sobre fundo musgo. O V segue em prata; a estrela e os raios, em verde-limão. */
const doPainel = svg => svg.replaceAll('#2A2D33', '#627D01')

gerar(recursos, completo, medio, pequeno)
// O VegaJus Admin é a exceção à regra do ícone em grafite (decisão do Elias, 22/12/2026); a janela e a tela sem conexão
// dele seguem em grafite. Usa o traço mais forte também nos tamanhos grandes: os raios finos somem sobre o musgo.
gerar(path.join(recursos, 'painel'), doPainel(medio), doPainel(medio), doPainel(pequeno))

function gerar(pasta, completo, medio, pequeno) {
  fs.mkdirSync(pasta, { recursive: true })
  // Abaixo de 32 px o degradê do V vira um cinza sujo: prata chapado.
  const minimo = pequeno.replace('url(#vjp)', '#c3c9d1')

  // Os raios finos só aparecem de 512 px para cima; abaixo de 48 px fica o desenho do ícone da aba.
  const desenhoPara = lado => (lado < 32 ? minimo : lado < 48 ? pequeno : lado < 512 ? medio : completo)
  fs.writeFileSync(path.join(pasta, 'icone.png'), png(completo, 1024))
  fs.writeFileSync(path.join(pasta, 'icone-mac.png'), png(comMargem(completo), 1024))

  const conjunto = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'icone-')), 'icone.iconset')
  fs.mkdirSync(conjunto)
  // O menor arquivo do Mac tem 64 px: com um de 16 ou 32, o macOS 26 põe o ícone dentro de uma moldura clara. Os
  // tamanhos menores saem da redução desse (em tela Retina), por isso ele já é o simplificado.
  fs.writeFileSync(path.join(conjunto, 'icon_32x32@2x.png'), png(comMargem(pequeno), 64))
  // Cada arquivo do Mac recebe o desenho do seu tamanho real. O quadro ocupa 824/1024 do arquivo.
  for (const lado of [128, 256, 512]) {
    for (const [sufixo, real] of [['', lado], ['@2x', lado * 2]]) {
      const desenho = desenhoPara(Math.round((real * 824) / 1024))
      fs.writeFileSync(path.join(conjunto, `icon_${lado}x${lado}${sufixo}.png`), png(comMargem(desenho), real))
    }
  }
  execFileSync('iconutil', ['-c', 'icns', conjunto, '-o', path.join(pasta, 'icone.icns')])

  // O instalador do Windows (NSIS) só aceita PNG dentro do .ico no tamanho 256; os menores vão como bitmap.
  const tamanhos = [16, 20, 24, 32, 40, 48, 64, 128, 256]
  const imagens = tamanhos.map(lado => {
    const imagem = png(desenhoPara(lado), lado)
    return lado === 256 ? imagem : bitmap(imagem, lado)
  })
  const cabecalho = Buffer.alloc(6 + 16 * tamanhos.length)
  cabecalho.writeUInt16LE(1, 2)
  cabecalho.writeUInt16LE(tamanhos.length, 4)
  let posicao = cabecalho.length
  tamanhos.forEach((lado, i) => {
    const entrada = 6 + 16 * i
    cabecalho[entrada] = cabecalho[entrada + 1] = lado % 256
    cabecalho.writeUInt16LE(1, entrada + 4)
    cabecalho.writeUInt16LE(32, entrada + 6)
    cabecalho.writeUInt32LE(imagens[i].length, entrada + 8)
    cabecalho.writeUInt32LE(posicao, entrada + 12)
    posicao += imagens[i].length
  })
  fs.writeFileSync(path.join(pasta, 'icone.ico'), Buffer.concat([cabecalho, ...imagens]))
}

/** PNG do desenho no tamanho pedido. */
function png(svg, lado) {
  return execFileSync('rsvg-convert', ['-w', lado, '-h', lado], { input: svg, maxBuffer: 1 << 26 })
}

/** Grade do macOS: quadro de 824 px num arquivo de 1024 px, com margem transparente. */
function comMargem(svg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="none" stroke-linecap="round">
<g transform="translate(100 100) scale(${824 / 120}) translate(7.5 9)">${svg.replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '')}</g></svg>`
}

/** Bitmap de 32 bits no formato do .ico: BGRA de baixo para cima, seguido da máscara (vazia, vale o alfa). */
function bitmap(imagem, lado) {
  const rgba = pontos(imagem, lado)
  const info = Buffer.alloc(40)
  info.writeUInt32LE(40, 0)
  info.writeInt32LE(lado, 4)
  info.writeInt32LE(lado * 2, 8)
  info.writeUInt16LE(1, 12)
  info.writeUInt16LE(32, 14)
  const cores = Buffer.alloc(lado * lado * 4)
  for (let y = 0; y < lado; y++)
    for (let x = 0; x < lado; x++) {
      const de = (y * lado + x) * 4
      const para = ((lado - 1 - y) * lado + x) * 4
      cores.set([rgba[de + 2], rgba[de + 1], rgba[de], rgba[de + 3]], para)
    }
  return Buffer.concat([info, cores, Buffer.alloc(Math.ceil(lado / 32) * 4 * lado)])
}

/** Lê o PNG do rsvg-convert: RGBA de 8 bits, sem entrelaçamento. */
function pontos(imagem, lado) {
  if (imagem[24] !== 8 || imagem[25] !== 6 || imagem[28] !== 0) throw new Error('PNG fora do formato esperado.')
  const partes = []
  for (let i = 8; i < imagem.length; ) {
    const tamanho = imagem.readUInt32BE(i)
    if (imagem.toString('latin1', i + 4, i + 8) === 'IDAT') partes.push(imagem.subarray(i + 8, i + 8 + tamanho))
    i += tamanho + 12
  }
  const bruto = inflateSync(Buffer.concat(partes))
  const linha = lado * 4
  const saida = Buffer.alloc(linha * lado)
  for (let y = 0; y < lado; y++) {
    const filtro = bruto[y * (linha + 1)]
    for (let x = 0; x < linha; x++) {
      const a = x >= 4 ? saida[y * linha + x - 4] : 0
      const b = y ? saida[(y - 1) * linha + x] : 0
      const c = x >= 4 && y ? saida[(y - 1) * linha + x - 4] : 0
      const paeth = () => {
        const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)]
        return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      const previsto = [() => 0, () => a, () => b, () => (a + b) >> 1, paeth][filtro]()
      saida[y * linha + x] = bruto[y * (linha + 1) + 1 + x] + previsto
    }
  }
  return saida
}
