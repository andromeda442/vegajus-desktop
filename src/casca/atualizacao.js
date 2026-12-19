'use strict'
const por = (id) => document.getElementById(id)

window.casca.aoReceber(({ versao, instalada }) => {
  por('titulo').textContent = `O VegaJus ${versao} está disponível`
  por('instalada').textContent = `Você usa a versão ${instalada}`
})
por('baixar').addEventListener('click', () => window.casca.baixarVersao())
por('adiar').addEventListener('click', () => window.casca.adiarVersao())
