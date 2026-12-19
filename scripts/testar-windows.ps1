# Testa o instalador num Windows de verdade: instala em silêncio, abre, confere janela e `vegajus://`, desinstala.
# Com -AtualizarPara, também confere a atualização automática até aquela versão já publicada.
param(
  [Parameter(Mandatory)] [string] $Instalador,
  [Parameter(Mandatory)] [string] $Versao,
  [string] $AtualizarPara,
  [string] $Evidencias = 'evidencias-windows'
)
$ErrorActionPreference = 'Stop'
$Programas = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
$Protocolo = 'HKCU:\Software\Classes\vegajus'
$Dados = "$env:APPDATA\VegaJus"
$Inicio = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$Cache = "$env:LOCALAPPDATA\vegajus-desktop-updater"
New-Item -ItemType Directory -Force $Evidencias | Out-Null

function Esperar([string] $Que, [int] $Segundos, [scriptblock] $Condicao) {
  $fim = (Get-Date).AddSeconds($Segundos)
  do {
    $achado = & $Condicao
    if ($achado) { Write-Host "OK  $Que"; return $achado }
    Start-Sleep -Milliseconds 500
  } while ((Get-Date) -lt $fim)
  Fotografar 'falha'
  throw "FALHOU em ${Segundos}s: $Que"
}
function Registro { Get-ItemProperty $Programas -ErrorAction Ignore | Where-Object DisplayName -like 'VegaJus*' }
function Janela { Get-Process VegaJus -ErrorAction Ignore | Where-Object { $_.MainWindowHandle -ne 0 } }
function Fotografar([string] $Nome) {
  try {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $tela = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $imagem = [System.Drawing.Bitmap]::new($tela.Width, $tela.Height)
    [System.Drawing.Graphics]::FromImage($imagem).CopyFromScreen($tela.Location, [System.Drawing.Point]::Empty, $tela.Size)
    $imagem.Save("$Evidencias/$Nome.png")
  } catch { Write-Host "Sem captura de tela: $_" }
}
# Textos da página, pela acessibilidade do Windows: a produção não tem DevTools para consultar.
function Textos {
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
  $raiz = [System.Windows.Automation.AutomationElement]::FromHandle((Janela | Select-Object -First 1).MainWindowHandle)
  $raiz.FindAll('Descendants', [System.Windows.Automation.Condition]::TrueCondition) |
    ForEach-Object { $_.Current.Name } | Where-Object { $_ }
}

# A produção só atende o Brasil e o servidor do GitHub fica fora: ali, o esperado é o bloqueio do CloudFront.
# Os dois casos provam que o app abriu o endereço certo; a tela da casca ("sem internet") não passa.
function Pagina {
  $textos = Textos
  if ($textos -contains 'Acesse sua conta') { return 'login de produção' }
  if ($textos -like '*CloudFront distribution is configured to block access from your country*') { return 'bloqueio por país' }
}

# 1. Instalar
if (Registro) { throw 'Já há um VegaJus instalado nesta máquina.' }
$instalacao = Start-Process (Resolve-Path $Instalador) '/S' -Wait -PassThru
if ($instalacao.ExitCode -ne 0) { throw "O instalador saiu com $($instalacao.ExitCode)." }
$registro = Esperar 'aparece em Aplicativos instalados' 30 { Registro }
if ($registro.DisplayVersion -ne $Versao) { throw "Instalou $($registro.DisplayVersion), esperava $Versao." }
$desinstalador = [regex]::Match($registro.UninstallString, '^"([^"]+)"').Groups[1].Value
$pasta = Split-Path $desinstalador
$exe = Join-Path $pasta 'VegaJus.exe'
if (-not (Test-Path $exe)) { throw "Não achei $exe." }
Write-Host "OK  instalado em $pasta, versão $Versao"

if ($AtualizarPara -like '*-*') {
  # A pré-versão não entra no `releases/latest`. O ensaio aponta para ela, no mesmo GitHub, pelo mesmo caminho.
  # Uma versão final é encontrada pela configuração que saiu no instalador, sem tocar em nada.
  @"
provider: generic
url: https://github.com/andromeda442/vegajus-desktop/releases/download/v$AtualizarPara
channel: latest
updaterCacheDirName: vegajus-desktop-updater
"@ | Set-Content "$pasta\resources\app-update.yml"
}

# 2. Abrir
Start-Process $exe
$janela = Esperar 'processo e janela existem' 60 { Janela }
Esperar 'título da janela é VegaJus' 20 { (Janela).MainWindowTitle -eq 'VegaJus' } | Out-Null
$comando = Esperar 'vegajus:// registrado' 20 { (Get-ItemProperty "$Protocolo\shell\open\command" -ErrorAction Ignore).'(default)' }
if ($comando -notlike "*$exe*") { throw "vegajus:// aponta para outro programa: $comando" }

# 3. Site de produção
$pagina = Esperar 'o site de produção respondeu na janela' 60 { Pagina }
Write-Host "    página mostrada: $pagina"
if ($pagina -ne 'login de produção') { Write-Host '::notice::A tela de login não foi conferida: a produção recusa acessos de fora do Brasil.' }
Fotografar 'site'

# 4. `vegajus://` chega ao app já aberto, sem abrir outro
$antes = (Janela).Id
Start-Process 'vegajus://teste'
Start-Sleep 5
$depois = @(Janela)
if ($depois.Count -ne 1 -or $depois[0].Id -ne $antes) { throw 'vegajus:// abriu outra cópia do app.' }
Write-Host 'OK  vegajus:// chega à mesma janela'

# 5. Atualização automática: baixa com o app aberto e instala quando ele fecha
if ($AtualizarPara) {
  Esperar 'atualização baixada' 180 { Test-Path "$Cache\pending\update-info.json" } | Out-Null
  (Janela).CloseMainWindow() | Out-Null
  Esperar 'o app fechou' 30 { -not (Get-Process VegaJus -ErrorAction Ignore) } | Out-Null
  Esperar "instalada a $AtualizarPara ao fechar" 120 { (Registro).DisplayVersion -eq $AtualizarPara } | Out-Null
  Esperar 'o instalador da atualização terminou' 60 { (Test-Path $exe) -and -not (Get-Process 'VegaJus*' -ErrorAction Ignore) } | Out-Null
  if (-not (Test-Path $Dados)) { throw 'A atualização apagou os dados do app.' }
  if (-not (Test-Path $Protocolo)) { throw 'A atualização apagou o vegajus://.' }
  Start-Process $exe
  Esperar 'a versão nova abre' 60 { Janela } | Out-Null
  Esperar 'o site responde na versão nova' 60 { Pagina } | Out-Null
  Fotografar 'atualizado'
}

# 6. Desinstalar
(Janela).CloseMainWindow() | Out-Null
Esperar 'fecha pela janela' 30 { -not (Get-Process VegaJus -ErrorAction Ignore) } | Out-Null
# O registro que o item "Abrir ao iniciar o computador" deixa: sem isto o Windows tentaria abrir um app que saiu.
Set-ItemProperty $Inicio 'br.com.vegajus.desktop' $exe
Start-Process $desinstalador '/S' -Wait
Esperar 'pasta do programa removida' 60 { -not (Test-Path $exe) } | Out-Null
Esperar 'saiu de Aplicativos instalados' 30 { -not (Registro) } | Out-Null
Esperar 'vegajus:// removido' 30 { -not (Test-Path $Protocolo) } | Out-Null
Esperar 'abertura ao iniciar removida' 30 { -not (Get-ItemProperty $Inicio).'br.com.vegajus.desktop' } | Out-Null
Esperar 'dados e sessão removidos' 30 { -not (Test-Path $Dados) } | Out-Null
Esperar 'cache da atualização removido' 30 { -not (Test-Path $Cache) } | Out-Null
$atalhos = Get-ChildItem "$env:USERPROFILE\Desktop", "$env:APPDATA\Microsoft\Windows\Start Menu" -Recurse -Filter 'VegaJus*.lnk' -ErrorAction Ignore
if ($atalhos) { throw "Sobrou atalho: $($atalhos.FullName)" }
Write-Host 'OK  desinstalação limpa'
