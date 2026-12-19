; O app registra `vegajus://` na primeira abertura, e o desinstalador do electron-builder não conhece esse registro.
; Numa atualização o desinstalador antigo também roda: nesse caso nada disso pode sair.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    ReadRegStr $R0 HKCU "Software\Classes\vegajus\shell\open\command" ""
    ; Só se ainda for deste app: a pessoa pode ter outra variante instalada.
    StrLen $R1 '"$INSTDIR\'
    StrCpy $R2 $R0 $R1
    ${if} $R2 == '"$INSTDIR\'
      DeleteRegKey HKCU "Software\Classes\vegajus"
    ${endIf}
    ; "Abrir ao iniciar o computador": o Electron grava com o AppUserModelId.
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
    RMDir /r "$LOCALAPPDATA\${APP_PACKAGE_NAME}-updater"
  ${endIf}
!macroend
