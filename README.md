# VegaJus Desktop

Casca em Electron que abre `https://app.vegajus.com.br` em janela própria, no Windows e no Mac. O site **não** vai dentro do instalador: todo deploy do web chega ao app na hora, e o cookie de sessão continua valendo sem mudança no backend.

Versões: Electron 45.8.2 (Chromium 156), electron-builder 26.18.0. Feito e testado com Node 26.13.0 e npm 11.20.0; precisa do Node 22.13 ou mais novo. Não há dependência de produção: o pacote leva só `src/`.

**Por que electron-builder e não Electron Forge:** gera o instalador NSIS do Windows a partir do Mac, sem Wine; faz a assinatura ad-hoc, o registro do protocolo e as travas do Electron (fuses) só por configuração; e o NSIS é o formato que permite atualização automática no Windows sem assinatura, na fase 3.

## Rodar

```bash
npm install
npx install-electron
npm start
```

`npm start` usa a variante de desenvolvimento, com o servidor de teste no ar (`../servidor-teste.sh status`). Fora do pacote, o `vegajus://` não é registrado; para testá-lo, gere o app com `npm run dist:dev`.

| Variante | Site | API | DevTools | Nome do app |
|---|---|---|---|---|
| `desenvolvimento` | `http://localhost:5175` | `http://localhost:8080` | sim | VegaJus Dev |
| `producao` | `https://app.vegajus.com.br` | `https://api.vegajus.com.br` | não | VegaJus |

Os endereços ficam em `src/variantes.js`. O empacotador grava a variante no `package.json` do app; valor desconhecido cai na produção. Cada variante tem seus próprios dados. As duas registram `vegajus://`: apague a de desenvolvimento depois do teste.

## Gerar

```bash
npm test
```

```bash
npm run dist:mac
```

```bash
npm run dist:win
```

Saída em `dist/producao/`: um `.dmg` para Apple Silicon (`arm64`), um para Intel (`x64`) e um `.exe` do Windows 64 bits. Versão nova: suba `version` no `package.json`. `npm run icones` refaz os ícones a partir de `../vegajus-android/icones/icon.svg` (precisa do `rsvg-convert`).

## Abrir um app sem assinatura

O app não tem certificado da Apple nem da Microsoft, por custo. Na primeira abertura o sistema avisa:

- **Mac:** arraste o VegaJus para Aplicativos e abra. O Mac diz que não pôde verificar o app; feche o aviso. Vá em Ajustes do Sistema › Privacidade e Segurança, role até Segurança, clique em **Abrir mesmo assim** e confirme com a senha do Mac. É uma vez por versão instalada.
- **Windows:** abra o instalador. Em "O Windows protegeu o computador", clique em **Mais informações** › **Executar assim mesmo**.

No Mac a assinatura é ad-hoc, sem a qual o Apple Silicon não abre o app. Como ela muda a cada versão, o Mac pode pedir de novo microfone, câmera e localização depois de uma atualização. Atualização automática no Mac exige app assinado.

## O que a casca faz

- `main.js`: instância única, janela, `vegajus://` (por enquanto só traz a janela), user agent com `VegaJusDesktop/<versão>`, pergunta "Sair sem salvar?" quando a página tem alteração pendente (o Electron, sozinho, ignoraria o fechar em silêncio).
- `navegacao.js` e `destinos.js`: só o app e a API abrem dentro; o resto vai ao navegador do sistema. Janelas que o site abre em branco (relatório, pagamento, Google Docs) abrem no app; se forem levadas a outro site, fecham e o endereço abre no navegador. Link `http:` de terceiros sai como `https:`. Única exceção, decidida pelo Elias em 18/12/2026: a tela de autorização da Meta (`/dialog/oauth`), quando o VegaJus a abre, fica no app, porque devolve o resultado à janela de origem. Nela o título mostra o endereço do site, já que não há barra.
- `downloads.js`: salva em Downloads sem sobrescrever e avisa no canto, com "Abrir" e "Mostrar na pasta".
- `conexao.js`: tela própria com "Tentar de novo" quando o site não abre, responde 5xx ou trava; volta sozinha quando a internet volta.
- `permissoes.js`: microfone, câmera, localização e área de transferência só para a origem do app.
- `estado-janela.js`, `menu.js`: tamanho e posição lembrados; menu em português e botão direito com corretor, copiar e colar.

## Segurança

Lista da [documentação do Electron](https://www.electronjs.org/docs/latest/tutorial/security):

| Item | Situação |
|---|---|
| Só conteúdo seguro (HTTPS) | Sim na produção |
| Sem Node no site, `contextIsolation`, `sandbox` | Sim, em toda janela, inclusive as que o site abre; `app.enableSandbox()` |
| Permissões restritas à origem | Sim, pedido e consulta; USB, HID e serial negados; iframe alheio negado |
| `webSecurity` ligado; sem conteúdo inseguro, recursos experimentais ou `enableBlinkFeatures` | Sim |
| CSP | Nas telas da casca. A do site é do web client, fora desta pasta |
| Sem `webview` | Desligado e bloqueado |
| Navegação e janelas limitadas | Sim, por `URL.origin` exata, em `will-navigate`, `will-redirect` e `setWindowOpenHandler` |
| `openExternal` restrito | Só `https:` e `mailto:`; recusa endereço com usuário e senha embutidos |
| Versão atual do Electron | Sim em 18/12/2026; precisa de versão nova de tempos em tempos |
| Remetente do IPC validado | Sim; só as telas `casca://` têm preload e falam com o processo principal. O site não tem preload nenhum |
| Sem `file://` | Telas da casca em `casca://`, numa sessão que o site não alcança |
| Fuses | `runAsNode`, `NODE_OPTIONS` e `--inspect` desligados; só abre do asar, com integridade conferida |
| DevTools | Fora da produção, que também recusa `--remote-debugging-port` |

**Cookies no disco não são cifrados** (`EnableCookieEncryption` desligado): com assinatura ad-hoc, o Mac pediria a senha das Chaves a cada versão. Rever junto com a assinatura, na fase 3. `npm audit` acusa avisos no empacotador, que não entram no app.

## Limites conhecidos

Ver [evidencias/RESULTADOS.md](evidencias/RESULTADOS.md).
