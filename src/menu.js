'use strict'
const { Menu, app } = require('electron')
const { PAGINA_DE_DOWNLOAD } = require('./destinos')
const { itemAbrirAoIniciar, acompanharSistema } = require('./abrir-ao-iniciar')

function montarMenu(config, abrirFora) {
  const mac = process.platform === 'darwin'
  const separador = { type: 'separator' }
  const conteudo = (janela) => janela?.webContents
  const menu = Menu.buildFromTemplate([
    ...(mac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about', label: `Sobre o ${config.nome}` },
              separador,
              ...(config.painel ? [] : [itemAbrirAoIniciar(), separador]),
              { role: 'hide', label: `Ocultar ${config.nome}` },
              { role: 'hideOthers', label: 'Ocultar outros' },
              { role: 'unhide', label: 'Mostrar tudo' },
              separador,
              { role: 'quit', label: `Encerrar ${config.nome}` }
            ]
          }
        ]
      : []),
    {
      label: 'Editar',
      submenu: [
        { role: 'undo', label: 'Desfazer' },
        { role: 'redo', label: 'Refazer' },
        separador,
        { role: 'cut', label: 'Recortar' },
        { role: 'copy', label: 'Copiar' },
        { role: 'paste', label: 'Colar' },
        { role: 'pasteAndMatchStyle', label: 'Colar sem formatação' },
        { role: 'selectAll', label: 'Selecionar tudo' }
      ]
    },
    {
      label: 'Exibir',
      submenu: [
        {
          label: 'Voltar',
          accelerator: mac ? 'Cmd+[' : 'Alt+Left',
          click: (_item, janela) => conteudo(janela)?.navigationHistory.goBack()
        },
        {
          label: 'Avançar',
          accelerator: mac ? 'Cmd+]' : 'Alt+Right',
          click: (_item, janela) => conteudo(janela)?.navigationHistory.goForward()
        },
        { role: 'reload', label: 'Recarregar' },
        separador,
        { role: 'zoomIn', label: 'Aumentar zoom' },
        // Cmd/Ctrl e "=" sem Shift, como nos navegadores.
        { role: 'zoomIn', accelerator: 'CmdOrCtrl+=', visible: false, acceleratorWorksWhenHidden: true },
        { role: 'zoomOut', label: 'Diminuir zoom' },
        { role: 'resetZoom', label: 'Tamanho original' },
        separador,
        { role: 'togglefullscreen', label: 'Tela cheia' },
        ...(config.ferramentasDev
          ? [separador, { role: 'toggleDevTools', label: 'Ferramentas de desenvolvimento' }]
          : [])
      ]
    },
    {
      label: 'Janela',
      role: 'window',
      submenu: [
        { role: 'minimize', label: 'Minimizar' },
        ...(mac ? [{ role: 'zoom', label: 'Zoom' }] : []),
        { role: 'close', label: 'Fechar janela' },
        ...(mac
          ? [separador, { role: 'front', label: 'Trazer tudo para a frente' }]
          : config.painel
            ? []
            : [separador, itemAbrirAoIniciar()])
      ]
    },
    {
      label: 'Ajuda',
      role: 'help',
      submenu: [
        { label: `${config.nome} ${app.getVersion()}`, enabled: false },
        // Os instaladores do painel só existem dentro dele, com o login feito.
        config.painel
          ? {
              label: 'Baixar a versão mais recente',
              click: (_item, janela) => conteudo(janela)?.loadURL(`${config.origemApp}/seguranca`).catch(() => {})
            }
          : { label: 'Baixar a versão mais recente', click: () => abrirFora(PAGINA_DE_DOWNLOAD) },
        { label: 'Site do VegaJus', click: () => abrirFora('https://vegajus.com.br/') }
      ]
    }
  ])
  if (!config.painel) acompanharSistema(menu)
  return menu
}

/** Botão direito: o Electron não traz menu de contexto, e sem ele não há corretor nem copiar/colar no mouse. */
function menuDeContexto(conteudo) {
  conteudo.on('context-menu', (_evento, dados) => {
    const { editFlags, isEditable, selectionText, misspelledWord, dictionarySuggestions } = dados
    const itens = []
    if (isEditable && misspelledWord) {
      for (const sugestao of dictionarySuggestions)
        itens.push({ label: sugestao, click: () => conteudo.replaceMisspelling(sugestao) })
      itens.push({
        label: 'Adicionar ao dicionário',
        click: () => conteudo.session.addWordToSpellCheckerDictionary(misspelledWord)
      })
      itens.push({ type: 'separator' })
    }
    if (isEditable) itens.push({ role: 'cut', label: 'Recortar', enabled: editFlags.canCut })
    if (isEditable || selectionText.trim())
      itens.push({ role: 'copy', label: 'Copiar', enabled: editFlags.canCopy })
    if (isEditable) {
      itens.push({ role: 'paste', label: 'Colar', enabled: editFlags.canPaste })
      itens.push({ role: 'selectAll', label: 'Selecionar tudo' })
    }
    if (itens.length) Menu.buildFromTemplate(itens).popup()
  })
}

module.exports = { montarMenu, menuDeContexto }
