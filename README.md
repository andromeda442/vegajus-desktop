# VegaJus para computador

Aplicativo do [VegaJus](https://vegajus.com.br) para Windows e Mac. Baixe em **[vegajus.com.br/baixar](https://vegajus.com.br/baixar)**. Desde a 1.4.0 os instaladores saem do armazenamento privado do VegaJus, pela API; os Releases antigos deste repositório não recebem versão nova.

O código está aberto à leitura, com [todos os direitos reservados](LICENSE). Problema no aplicativo: contato@vegajus.com.br.

Casca em Electron que abre `https://app.vegajus.com.br` em janela própria, no Windows e no Mac. O site **não** vai dentro do instalador: todo deploy do web chega ao app na hora, e o cookie de sessão continua valendo sem mudança no backend.

Versão do app: **uma só para os quatro apps** (VegaJus e VegaJus Admin, no Windows e no Mac, e os dois apps Android), a `version` do `package.json`; `testes/versao.test.js` falha se alguma fonte divergir. Electron 45.8.2 (Chromium 156), electron-builder 26.18.0. Precisa do Node 22.13 ou mais novo. A única dependência de produção é o `electron-updater`, usado no Windows.

**Por que electron-builder e não Electron Forge:** gera o instalador NSIS do Windows a partir do Mac, sem Wine; faz a assinatura ad-hoc, o registro do protocolo e as travas do Electron (fuses) só por configuração; e o NSIS é o formato que permite atualização automática no Windows sem assinatura.

## Rodar

```bash
npm install
npx install-electron
npm start
```

`npm start` usa a variante de desenvolvimento, com o VegaJus rodando na máquina. Fora do pacote, o protocolo não é registrado; para testá-lo, gere o app com `npm run dist:dev`. `VEGAJUS_DEV_ORIGEM=http://localhost:<porta>` aponta a variante de desenvolvimento para outro servidor local; a de produção ignora.

| Variante | Site | API | Protocolo | DevTools | Nome do app |
|---|---|---|---|---|---|
| `desenvolvimento` | `http://localhost:5175` | `http://localhost:8080` | `vegajus-dev://` | sim | VegaJus Dev |
| `producao` | `https://app.vegajus.com.br` | `https://api.vegajus.com.br` | `vegajus://` | não | VegaJus |
| `adminDesenvolvimento` | `http://admin.localhost:5175` | não abre | não tem | sim | VegaJus Admin Dev |
| `admin` | `https://admin.vegajus.com.br` | não abre | não tem | não | VegaJus Admin |
| `ensaio` | a produção | a produção | `vegajus://` | não | VegaJus |

`ensaio` só existe para a esteira [ensaiar-atualizacao.yml](.github/workflows/ensaiar-atualizacao.yml): é a produção com a atualização do Windows apontada para um servidor de teste na máquina da esteira. Não distribua.

Os endereços ficam em `src/variantes.js`. O empacotador grava a variante no `package.json` do app; valor desconhecido cai na produção. Cada variante tem seus próprios dados e protocolo.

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

Saída em `dist/producao/`: `VegaJus-<versão>-mac-arm64.dmg` (Apple Silicon), `VegaJus-<versão>-mac-x64.dmg` (Intel), `VegaJus-<versão>-windows-x64.exe` e o `latest.yml` do Windows. Para instalar e testar, isso basta; para publicar, veja [Publicar uma versão](#publicar-uma-versão). `npm run icones` refaz os ícones a partir de `recursos/icone.svg` (marca "Estrela distante" com os raios finos, para 512 px ou mais), de `recursos/icone-medio.svg` (raios mais fortes, de 48 a 511 px) e de `recursos/icone-pequeno.svg` (desenho do ícone da aba, para menos de 48 px). Os três vêm dos mestres de `handoffs/logo-estrela/` do workspace, em fundo grafite `#2A2D33`. O VegaJus Admin é a exceção, em musgo `#627D01` (decisão de 22/12/2026): o script troca o fundo e usa o desenho médio também nos tamanhos grandes. Só no Mac; precisa do `rsvg-convert`.

## VegaJus Admin

O painel da plataforma, com nome, ícone, pasta de instalação e dados próprios: convive com o app do usuário. Usa o mesmo código e as mesmas travas, com menos recursos: só a origem do painel abre dentro, e não há protocolo próprio, janela da Meta, contador, "Abrir ao iniciar" nem atualização sozinha. O user agent leva `VegaJusAdminDesktop/<versão>`; por ele o painel libera a passkey a partir da 1.4.2 (veja [Entrar com a digital](#entrar-com-a-digital)) e avisa de versão nova.

```bash
npm run dist:admin:dev
```

```bash
npm run dist:admin:mac && npm run dist:admin:win
```

A versão é a mesma do app do usuário. Saída em `dist/admin/`, com `VegaJus-Admin-<versão>-…` no nome. O painel só é baixado dentro do próprio painel, com o login do administrador: as rotas públicas da API nunca o entregam, e ele não aparece na home. Vai ao armazenamento privado junto com os do usuário (veja abaixo), em `platform-app/`.

A esteira não testa o instalador do painel no Windows: abra-o num computador de verdade antes de confiar nele.

## Publicar uma versão

Desde a 1.4.0 (decisão de 22/12/2026) nada é publicado no GitHub: os arquivos dos quatro apps ficam no bucket privado do VegaJus, que não tem acesso público. A API os entrega sem login, só os do usuário, por um link assinado de 5 minutos (`GET /api/public/apps/releases`, `GET /api/public/apps/<aparelho>/download` e a pasta da atualização do Windows, `/api/public/apps/windows-x64/update/`). A versão que a home, o site e os apps mostram vem do `manifest.json` de cada aparelho: trocar o manifesto muda o número sem deploy.

1. Suba `version` no `package.json` (e no `package-lock.json`, com `npm install --package-lock-only`). É o mesmo número do `vegajus-app`: mudou um app, os quatro sobem juntos.
2. `npm test`, depois `npm run dist:mac && npm run dist:win && npm run dist:admin:mac && npm run dist:admin:win`. A esteira [release.yml](.github/workflows/release.yml), por tag `vX.Y.Z` ou disparo manual, faz o mesmo para o app do usuário e testa o instalador do Windows (instala, abre, confere que o site de produção respondeu na janela, confere o `vegajus://` e desinstala). Ela não publica: os instaladores ficam só como artefatos da execução, por 3 dias. A produção só atende o Brasil e a máquina da esteira fica fora, então a tela de login em si não é conferida ali.
3. Envie com [scripts/enviar-apps.js](scripts/enviar-apps.js). Os instaladores do Android (`VegaJus-<versão>.apk` e `VegaJus-Admin-<versão>.apk`) vêm do `vegajus-app` e podem ir no mesmo lote:

```bash
AWS_PROFILE=vegajus VEGAJUS_BUCKET=<bucket> node scripts/enviar-apps.js s3 \
  dist/producao/*.dmg dist/producao/*.exe dist/producao/latest.yml \
  dist/admin/*.dmg dist/admin/*.exe
```

O nome do arquivo diz o produto: `VegaJus-` vai para `user-app/<aparelho>/<versão>/`, `VegaJus-Admin-` para `platform-app/<aparelho>/<versão>/`. O `latest.yml` vai para `user-app/windows-x64/<versão>/`. O script confere o lote inteiro antes de enviar qualquer coisa: recusa versões diferentes entre os arquivos, nome de desenvolvimento ou de candidato (`-rc`), e `latest.yml` que não seja da mesma versão ou cujo SHA-512 não bata com o `.exe`. Grava todos os arquivos e só depois os manifestos. Nunca regrava uma versão: se a chave já existe com o mesmo conteúdo, fica como está; com outro, para (suba a versão). Para voltar atrás, envie de novo os arquivos da anterior: só os manifestos mudam (o Windows não volta sozinho, porque o atualizador não instala versão mais velha).

Com `local` no lugar de `s3`, vai para a pasta do servidor de teste, `~/.vegajus/armazenamento-local/` (`STORAGE_LOCAL_DIR` troca), que o backend local lê. O nome do bucket fica só na variável `VEGAJUS_BUCKET`: este repositório é público. `scripts/enviar-painel.js`, o nome antigo, continua funcionando com os mesmos argumentos.

Para ensaiar a atualização do Windows, dispare [ensaiar-atualizacao.yml](.github/workflows/ensaiar-atualizacao.yml): gera a versão `<versão>-rc.1` e a `<versão>` da variante `ensaio`, sobe [scripts/servidor-atualizacao.js](scripts/servidor-atualizacao.js) (que imita a rota da API, com o redirecionamento) e confere que a primeira se atualiza sozinha para a segunda.

## Atualização

- **Windows:** o app procura versão nova 15 segundos depois de abrir e a cada 6 horas, baixa em segundo plano e instala quando a pessoa fecha o app. É o `electron-updater` com o provider `generic` na pasta `https://api.vegajus.com.br/api/public/apps/windows-x64/update/` (`src/atualizador.js`): lê o `latest.yml` e pede o `.exe`, que a API redireciona para o link assinado do armazenamento. O download diferencial fica desligado, porque o link assinado não serve o `.blockmap`; o arquivo inteiro é sempre conferido pelo SHA-512 do `latest.yml`. `npm run testar:atualizacao` prova isso com o atualizador de verdade, dentro do Electron, contra um servidor local com redirecionamento: baixa, confere a soma, recusa soma errada e barra redirecionamento para outro endereço.
- **Mac:** sem assinatura não há atualização automática. Nos mesmos horários o app consulta `https://api.vegajus.com.br/api/public/apps/releases` e, havendo versão mais nova para o seu processador (`mac-arm64` ou `mac-x64`), mostra um aviso por 30 segundos com "Baixar", que abre a rota de download da API no navegador, e "Agora não", que silencia aquela versão por 3 dias.
- **VegaJus Admin:** não se atualiza nem consulta nada; quem avisa de versão nova é o próprio painel.
- **Quem tem a 1.3.1 ou anterior:** essas versões procuram o GitHub, que não recebe mais versão nova. O aviso de versão nova do site leva essas pessoas à 1.4.0.

A consulta usa uma sessão própria, sem os cookies do VegaJus, que só alcança as rotas `/api/public/apps/` da API e, no Windows, o link assinado do instalador (`ehDaAtualizacao`, em `src/destinos.js`). **Por que não o host exato do bucket:** este repositório é público e o nome do bucket fica fora dele. A trava aceita qualquer bucket de São Paulo pelo endereço virtual (`<bucket>.s3.sa-east-1.amazonaws.com`), mas só na pasta `user-app/` e só com assinatura (`X-Amz-Algorithm` e `X-Amz-Signature`); quem assina é a API, a única que o app consulta, e sem assinatura o bucket responde 403. A variante de desenvolvimento consulta o backend do servidor de teste (`http://localhost:8080`).

## Abrir um app sem assinatura

O app não tem certificado da Apple nem da Microsoft, por custo. Na primeira abertura o sistema avisa:

- **Mac:** arraste o VegaJus para Aplicativos e abra. O Mac diz que não pôde verificar o app; feche o aviso. Vá em Ajustes do Sistema › Privacidade e Segurança, role até Segurança, clique em **Abrir mesmo assim** e confirme com a senha do Mac. É uma vez por versão instalada.
- **Windows:** abra o instalador. Em "O Windows protegeu o computador", clique em **Mais informações** › **Executar assim mesmo**.

No Mac a assinatura é ad-hoc, sem a qual o Apple Silicon não abre o app. Como ela muda a cada versão, o Mac pode pedir de novo microfone, câmera e localização depois de uma atualização. Atualização automática no Mac exige app assinado.

## O que a casca faz

- `main.js`: instância única, janela, recebimento do `vegajus://`, user agent com `VegaJusDesktop/<versão>`, pergunta "Sair sem salvar?" quando a página tem alteração pendente (o Electron, sozinho, ignoraria o fechar em silêncio).
- `navegacao.js` e `destinos.js`: só o app e a API abrem dentro; o resto vai ao navegador do sistema. Janelas que o site abre em branco (relatório, pagamento, Google Docs) abrem no app; se forem levadas a outro site, fecham e o endereço abre no navegador. Link `http:` de terceiros sai como `https:`. Única exceção: a tela de autorização da Meta (`/dialog/oauth`), quando o VegaJus a abre, fica no app, porque devolve o resultado à janela de origem. Nela o título mostra o endereço do site, já que não há barra.
- `retorno.js`: volta do Google (entrar, cadastrar, Agenda/Meet e Ads). A tela do Google abre no navegador do sistema, que devolve a autorização por `vegajus://google/entrar` ou `vegajus://google/integracoes`. Só passam esses dois caminhos, com `state` e `code` ou `error`, em alfabeto e tamanho fixos; o destino é montado sobre a origem da variante. Qualquer outro endereço só traz a janela. Quem autoriza é o site, que confere o `state` guardado no app. Exige app 1.2.0 ou mais novo e o web com `desktop-google-return.ts`.
- `downloads.js`: salva em Downloads sem sobrescrever e avisa no canto, com "Abrir" e "Mostrar na pasta".
- `conexao.js`: tela própria com "Tentar de novo" quando o site não abre, responde 5xx ou trava; volta sozinha quando a internet volta.
- `permissoes.js`: microfone, câmera, localização, área de transferência, notificações e tela cheia só para a origem do app. Exceção: a tela cheia do player da Academy, pedida pelo iframe do `youtube-nocookie.com` dentro de uma página do app.
- `contador.js` e `nao-lidas.js`: leem o total de conversas não lidas do título do site, `(3) vegajus`, e o põem no ícone: selo no Dock do Mac, número sobreposto na barra de tarefas do Windows (`src/selos/`, refeitos com `npm run selos`; acima de 9 vira `9+`). Também impedem que a página escondida acorde só uma vez por minuto, o que atrasaria os avisos.
- `abrir-ao-iniciar.js`: item "Abrir ao iniciar o computador", desligado por padrão, no menu do app (Mac) ou em Janela (Windows). Vale o estado do sistema, relido quando a janela volta ao foco.
- `atualizacao.js`, `atualizador.js`, `versoes.js`: versão nova, como descrito acima.
- `estado-janela.js`, `menu.js`: tamanho e posição lembrados; menu em português e botão direito com corretor, copiar e colar.

## Notificações

Quem notifica é o site, pela API `Notification` da web, só quando o user agent tem `VegaJusDesktop` (`desktop-message-notifier.tsx`, no web client). A casca só concede a permissão; não há ponte nem preload. O formato do título e o marcador do user agent são o contrato entre os dois repositórios.

- O Mac só entrega notificação de app que esteja em Aplicativos: aberto de dentro do `.dmg` ou de pasta temporária, o sistema recusa em silêncio. A assinatura ad-hoc não impede.
- Na primeira mensagem o Mac pergunta se o VegaJus pode notificar. Para silenciar, Ajustes do Sistema › Notificações.
- Com a janela fechada no Mac (app ainda no Dock) não há página aberta: nem aviso nem selo. Minimizada ou coberta, os dois seguem funcionando.

## Entrar com a digital

Desde a 1.3.0 no app do usuário e desde a 1.4.2 no VegaJus Admin. O cadastro e o login são os do site (Configurações › Perfil › Autenticação; no painel, Segurança) e o servidor não muda. Cada app tem o próprio `digital.json` e só atende a própria origem e o próprio RP ID.

**Mac.** O Touch ID que o Electron oferece para passkey (`app.configureWebAuthn`) exige certificado pago da Apple. No lugar dele, a casca faz o papel do autenticador (`src/digital.js`): pede o Touch ID, cria uma chave ES256 por conta e assina o desafio do servidor. O site fala com ela por `window.vegajusDesktop.digital` (`src/digital-ipc.js`, `src/digital-preload.js`). A origem e o RP ID saem de `src/variantes.js`, nunca da página. Sem Touch ID disponível (Mac sem sensor ou com a tampa fechada), o site não mostra o botão. Com mais de uma conta no mesmo Mac, a casca pergunta qual.

**Limite.** A chave fica em `digital.json`, na pasta de dados do app, cifrada pelas Chaves do Mac (`safeStorage`). **Não fica no Secure Enclave:** o Touch ID é uma trava que o app pede, não uma amarra de hardware. Um programa rodando na conta da pessoa, com acesso às Chaves dela, não passaria pelo Touch ID. Por isso, **no painel o código por e-mail depois da passkey continua obrigatório**: a passkey assinada aqui leva a origem do site, e o servidor só dispensa o código para a do app Android (`app-origins`, onde este app não deve entrar).

**Senha das Chaves.** Medido em 21/12/2026 com a assinatura ad-hoc: na mesma versão o Mac não pede nada, mesmo reabrindo o app. Numa versão nova, o primeiro uso da digital abre "VegaJus deseja acessar a chave…", com a senha do Mac. **Permitir Sempre** deve valer até a versão seguinte (não medido); **Permitir** vale só para aquele acesso. O pedido vem no uso da digital, nunca ao abrir o app. Com certificado da Apple, isso acaba.

**Windows.** Sem ponte: vale o Windows Hello, que o Chromium da casca usa sozinho. O site só mostra o botão quando o sistema confirma que o Hello está configurado. **Sem teste em Windows real.**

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
| Remetente do IPC validado | Sim; só as telas `casca://` têm preload e falam com o processo principal. As janelas que o site abre não têm preload |
| Preload do site | Só no Mac, nos dois apps, e só na janela principal: `src/digital-preload.js` expõe a [digital](#entrar-com-a-digital) e mais nada. O pedido é recusado fora do quadro principal e da origem do app |
| Sem `file://` | Telas da casca em `casca://`, numa sessão que o site não alcança |
| Fuses | `runAsNode`, `NODE_OPTIONS` e `--inspect` desligados; só abre do asar, com integridade conferida |
| DevTools | Fora da produção, que também recusa `--remote-debugging-port` |

**Cookies no disco não são cifrados** (`EnableCookieEncryption` desligado): com assinatura ad-hoc, o Mac pediria a senha das Chaves a cada versão. Desinstalar no Windows apaga a sessão; atualizar a mantém. `npm audit` acusa avisos no empacotador, que não entram no app.

**Atualização sem assinatura:** o `electron-updater` confere a soma SHA-512 do `latest.yml`, mas não há certificado que prove a autoria. Quem grava em `user-app/` no bucket instala código nos computadores com Windows: a política do bucket nega ao próprio backend gravar e apagar em `platform-app/` e, com o change set da 1.4.0, em `user-app/`; o envio é feito à mão, com a credencial do administrador da conta.

## Limites conhecidos

- **Entrar com Google** abre no navegador do sistema e ainda não volta ao app. Use e-mail e senha ou o código por e-mail.
- **Google Agenda, Meet e Google Ads:** conecte pelo navegador.
- **Cartão:** o pagamento abre no navegador; o app acompanha a confirmação.
- O teste do Windows roda como administrador num servidor do GitHub: não passa pelo aviso do SmartScreen nem por microfone, câmera e impressora.
