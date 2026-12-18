'use strict'
const por = (id) => document.getElementById(id)

window.casca.aoReceber(({ nome, concluido, podeAbrir }) => {
  por('nome').textContent = nome
  por('situacao').textContent = concluido
    ? 'Salvo na pasta Downloads'
    : 'O download não terminou. Tente baixar de novo.'
  por('abrir').hidden = !podeAbrir
  por('pasta').hidden = !concluido
})
por('abrir').addEventListener('click', () => window.casca.abrirArquivo())
por('pasta').addEventListener('click', () => window.casca.mostrarNaPasta())
por('fechar').addEventListener('click', () => window.casca.fecharAviso())
