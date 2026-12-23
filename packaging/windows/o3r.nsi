; NSIS Modern UI 2 Installer Script for O3R — OutOfOffice Racers
; Cross-compilável no Linux via `makensis` (pacote `nsis`)
;
; Defines esperados via `makensis -D...`:
;   APP_VERSION  (ex.: 0.1.0)
;   BUNDLE_DIR   (diretório contendo o3r.exe e o3r.ico)
;   ICON_FILE    (caminho para packaging/icons/o3r.ico)
;   OUT_FILE     (caminho de saída do instalador .exe)

!include "MUI2.nsh"
!include "x64.nsh"

!ifndef APP_VERSION
  !define APP_VERSION "0.1.0"
!endif
!ifndef BUNDLE_DIR
  !define BUNDLE_DIR "..\..\dist-release\_stage_windows\o3r-windows"
!endif
!ifndef ICON_FILE
  !define ICON_FILE "..\icons\o3r.ico"
!endif
!ifndef OUT_FILE
  !define OUT_FILE "..\..\dist-release\o3r-windows-amd64-setup.exe"
!endif

!define APP_NAME "O3R"
!define APP_DISPLAY_NAME "O3R - OutOfOffice Racers"
!define APP_PUBLISHER "Carlos Amorim"
!define APP_URL "https://github.com/camurim/o3r"
!define APP_EXE "o3r.exe"
!define APP_ICO "o3r.ico"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}"
!define APP_PATHS_KEY "Software\Microsoft\Windows\CurrentVersion\App Paths\${APP_EXE}"

Name "${APP_DISPLAY_NAME} ${APP_VERSION}"
OutFile "${OUT_FILE}"
Unicode True
InstallDir "$PROGRAMFILES64\${APP_DISPLAY_NAME}"
InstallDirRegKey HKLM "${UNINSTALL_KEY}" "InstallLocation"
RequestExecutionLevel admin
SetCompressor /SOLID lzma

; Configuração Modern UI 2
!define MUI_ABORTWARNING
!define MUI_ICON "${ICON_FILE}"
!define MUI_UNICON "${ICON_FILE}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Iniciar ${APP_DISPLAY_NAME} agora"

; Páginas do instalador
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

; Páginas do desinstalador
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH

; Idiomas (Português do Brasil como padrão + Inglês)
!insertmacro MUI_LANGUAGE "PortugueseBR"
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "Este instalador requer uma versão 64-bit (x64) do Windows."
    Abort
  ${EndIf}
  SetRegView 64
FunctionEnd

Function un.onInit
  SetRegView 64
FunctionEnd

Section "O3R - OutOfOffice Racers (Jogo Completo)" SecCore
  SectionIn RO

  SetOutPath "$INSTDIR"
  File "${BUNDLE_DIR}\${APP_EXE}"
  File "${BUNDLE_DIR}\${APP_ICO}"

  ; Cria o desinstalador oficial
  WriteUninstaller "$INSTDIR\uninstall.exe"

  ; Atalhos no Menu Iniciar
  CreateDirectory "$SMPROGRAMS\${APP_DISPLAY_NAME}"
  CreateShortcut "$SMPROGRAMS\${APP_DISPLAY_NAME}\${APP_DISPLAY_NAME}.lnk" \
    "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_ICO}" 0
  CreateShortcut "$SMPROGRAMS\${APP_DISPLAY_NAME}\Desinstalar ${APP_DISPLAY_NAME}.lnk" \
    "$INSTDIR\uninstall.exe" "" "$INSTDIR\${APP_ICO}" 0

  ; Registra App Paths (permite abrir via Win+R -> o3r)
  WriteRegStr HKLM "${APP_PATHS_KEY}" "" "$INSTDIR\${APP_EXE}"
  WriteRegStr HKLM "${APP_PATHS_KEY}" "Path" "$INSTDIR"

  ; Registra em Aplicativos Instalados / Adicionar ou Remover Programas
  WriteRegStr HKLM "${UNINSTALL_KEY}" "DisplayName" "${APP_DISPLAY_NAME}"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\${APP_ICO},0"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "URLInfoAbout" "${APP_URL}"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKLM "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKLM "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINSTALL_KEY}" "NoRepair" 1
SectionEnd

Section "Atalho na Área de Trabalho" SecDesktop
  CreateShortcut "$DESKTOP\${APP_DISPLAY_NAME}.lnk" \
    "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_ICO}" 0
SectionEnd

; Descrições dos componentes
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecCore} "Instala o executável do O3R - OutOfOffice Racers, ícone oficial, desinstalador e atalhos no Menu Iniciar."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} "Cria um atalho para o O3R - OutOfOffice Racers na Área de Trabalho."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  ; Remove atalhos
  Delete "$DESKTOP\${APP_DISPLAY_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_DISPLAY_NAME}\${APP_DISPLAY_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_DISPLAY_NAME}\Desinstalar ${APP_DISPLAY_NAME}.lnk"
  RMDir "$SMPROGRAMS\${APP_DISPLAY_NAME}"

  ; Remove arquivos instalados
  Delete "$INSTDIR\${APP_EXE}"
  Delete "$INSTDIR\${APP_ICO}"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"

  ; Remove chaves do registro
  DeleteRegKey HKLM "${UNINSTALL_KEY}"
  DeleteRegKey HKLM "${APP_PATHS_KEY}"
SectionEnd
