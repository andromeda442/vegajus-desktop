'use strict'
const TEXTOS = {
  rede: ['Você está sem internet', 'Confira sua conexão. O VegaJus volta assim que ela voltar.'],
  servidor: ['O VegaJus não respondeu', 'Pode ser algo passageiro. Espere um instante e tente de novo.'],
  travou: ['O VegaJus parou de responder', 'Abra de novo para continuar de onde estava.']
}
const botao = document.getElementById('tentar')

function tentar() {
  botao.disabled = true
  botao.textContent = 'Tentando…'
  window.casca.tentarDeNovo()
}

window.casca.aoReceber((motivo) => {
  const [titulo, texto] = TEXTOS[motivo] ?? TEXTOS.servidor
  document.getElementById('titulo').textContent = titulo
  document.getElementById('texto').textContent = texto
  botao.disabled = false
  botao.textContent = 'Tentar de novo'
  botao.focus()
})
botao.addEventListener('click', tentar)
window.addEventListener('online', tentar)
