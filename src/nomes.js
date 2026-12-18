'use strict'
const path = require('node:path')

/** Caminho livre na pasta: `peca.pdf`, `peca (1).pdf`, `peca (2).pdf`… */
function caminhoLivre(pasta, nome, ocupado) {
  const { name, ext } = path.parse(nome)
  for (let numero = 0; ; numero++) {
    const caminho = path.join(pasta, numero ? `${name} (${numero})${ext}` : nome)
    if (!ocupado(caminho)) return caminho
  }
}

/** Documentos que o aviso oferece abrir direto; o resto só mostra na pasta. */
const ABRIVEIS = new Set(
  '.pdf .docx .doc .odt .rtf .txt .xlsx .xls .csv .png .jpg .jpeg .webp .mp3 .ogg .m4a .mp4'.split(' ')
)
const podeAbrir = (caminho) => ABRIVEIS.has(path.extname(caminho).toLowerCase())

module.exports = { caminhoLivre, podeAbrir }
