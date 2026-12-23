#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
OUT_DIR="${ROOT_DIR}/dist-release"
TARGET="${1:-all}" # all | linux | windows | macos

cd "${ROOT_DIR}"

GO_BIN="${GO_BIN:-$(command -v go || true)}"
if [ -z "${GO_BIN}" ] && [ -x "/usr/local/go/bin/go" ]; then
  GO_BIN="/usr/local/go/bin/go"
fi

if [ -z "${GO_BIN}" ]; then
  echo "[package] Erro: compilador Go não encontrado no PATH nem em /usr/local/go/bin/go." >&2
  exit 1
fi

echo "[package] Atualizando bundle front-end em dist/..."
"${SCRIPT_DIR}/build-web.sh"

mkdir -p "${OUT_DIR}"

package_linux() {
  local stage_root="${OUT_DIR}/_stage_linux"
  local pkg_dir="${stage_root}/o3r-linux"
  local archive="${OUT_DIR}/o3r-linux-amd64.tar.gz"

  rm -rf "${stage_root}" "${archive}"
  mkdir -p "${pkg_dir}"

  echo "[package-linux] Compilando binário Linux (amd64)..."
  CGO_ENABLED=0 GOOS=linux GOARCH=amd64 "${GO_BIN}" build -trimpath -ldflags="-s -w" -o "${pkg_dir}/o3r" .
  chmod 755 "${pkg_dir}/o3r"

  cp "${ROOT_DIR}/packaging/icons/o3r-512.png" "${pkg_dir}/icon-512.png"
  cp "${ROOT_DIR}/packaging/icons/o3r-256.png" "${pkg_dir}/icon-256.png"
  cp "${ROOT_DIR}/packaging/icons/o3r-128.png" "${pkg_dir}/icon-128.png"
  cp "${ROOT_DIR}/packaging/icons/o3r-48.png" "${pkg_dir}/icon-48.png"

  cat > "${pkg_dir}/install.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALL_BIN_DIR="${HOME}/.local/bin"
ICON_BASE="${HOME}/.local/share/icons/hicolor"
DESKTOP_DIR="${HOME}/.local/share/applications"

mkdir -p "${INSTALL_BIN_DIR}" "${DESKTOP_DIR}"
install -m 755 "${DIR}/o3r" "${INSTALL_BIN_DIR}/o3r"

for size in 48 128 256 512; do
  if [ -f "${DIR}/icon-${size}.png" ]; then
    mkdir -p "${ICON_BASE}/${size}x${size}/apps"
    install -m 644 "${DIR}/icon-${size}.png" "${ICON_BASE}/${size}x${size}/apps/o3r.png"
  fi
done

cat > "${DESKTOP_DIR}/o3r.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Version=1.0
Name=O3R — OutOfOffice Racers
GenericName=Arcade Racing Game
Comment=Jogo de corrida arcade pseudo-3D retrô inspirado em OutRun e Top Gear
Exec=${INSTALL_BIN_DIR}/o3r
Icon=o3r
Terminal=false
Categories=Game;ArcadeGame;SportsGame;
StartupNotify=true
StartupWMClass=o3r
DESKTOP
chmod 644 "${DESKTOP_DIR}/o3r.desktop"

command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "${DESKTOP_DIR}" 2>/dev/null || true
command -v gtk-update-icon-cache >/dev/null 2>&1 && gtk-update-icon-cache -f -t "${ICON_BASE}" 2>/dev/null || true

echo "O3R — OutOfOffice Racers instalado! Procure por 'O3R' no menu de aplicativos ou execute '${INSTALL_BIN_DIR}/o3r'."
EOF
  chmod 755 "${pkg_dir}/install.sh"

  cat > "${pkg_dir}/uninstall.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

rm -f "${HOME}/.local/bin/o3r"
rm -f "${HOME}/.local/share/applications/o3r.desktop"
for size in 48 128 256 512; do
  rm -f "${HOME}/.local/share/icons/hicolor/${size}x${size}/apps/o3r.png"
done

command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "${HOME}/.local/share/applications" 2>/dev/null || true
command -v gtk-update-icon-cache >/dev/null 2>&1 && gtk-update-icon-cache -f -t "${HOME}/.local/share/icons/hicolor" 2>/dev/null || true

echo "O3R — OutOfOffice Racers removido com sucesso."
EOF
  chmod 755 "${pkg_dir}/uninstall.sh"

  cat > "${pkg_dir}/LEIA-ME.txt" <<'EOF'
O3R — OutOfOffice Racers — Versão Linux (amd64)
================================================

Como jogar diretamente:
  ./o3r

Como instalar no menu de aplicativos (com ícone, sem precisar de sudo):
  ./install.sh

Como desinstalar:
  ./uninstall.sh

Flags opcionais:
  ./o3r -port 8090   (alterar porta HTTP local)
  ./o3r -server      (rodar apenas como servidor local sem abrir janela)
  ./o3r -debug       (habilitar logs detalhados e DevTools)
EOF

  echo "[package-linux] Empacotando ${archive}..."
  tar -czf "${archive}" -C "${stage_root}" "o3r-linux"
  rm -rf "${stage_root}"
  echo "[package-linux] Gerado: ${archive}"
}

package_windows() {
  local stage_root="${OUT_DIR}/_stage_windows"
  local pkg_dir="${stage_root}/o3r-windows"
  local archive="${OUT_DIR}/o3r-windows-amd64.zip"

  rm -rf "${stage_root}" "${archive}"
  mkdir -p "${pkg_dir}"

  echo "[package-windows] Compilando binário Windows (amd64) com ícone embutido..."
  OUTPUT_WINDOWS="${pkg_dir}/o3r.exe" "${SCRIPT_DIR}/build-go.sh" windows

  cp "${ROOT_DIR}/packaging/icons/o3r.ico" "${pkg_dir}/o3r.ico"

  cat > "${pkg_dir}/install.ps1" <<'EOF'
$ErrorActionPreference = "Stop"

$Dir = $PSScriptRoot
$InstallDir = Join-Path $env:LOCALAPPDATA "O3R"
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

$InstalledExe = Join-Path $InstallDir "o3r.exe"
$InstalledIcon = Join-Path $InstallDir "o3r.ico"

Copy-Item -Force (Join-Path $Dir "o3r.exe") $InstalledExe
if (Test-Path (Join-Path $Dir "o3r.ico")) {
  Copy-Item -Force (Join-Path $Dir "o3r.ico") $InstalledIcon
}

$WshShell = New-Object -ComObject WScript.Shell

$StartShortcutPath = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\O3R - OutOfOffice Racers.lnk"
$StartShortcut = $WshShell.CreateShortcut($StartShortcutPath)
$StartShortcut.TargetPath = $InstalledExe
$StartShortcut.WorkingDirectory = $InstallDir
$StartShortcut.Description = "O3R — OutOfOffice Racers"
if (Test-Path $InstalledIcon) { $StartShortcut.IconLocation = "$InstalledIcon,0" }
$StartShortcut.Save()

$DesktopDir = [Environment]::GetFolderPath("Desktop")
if ($DesktopDir -and (Test-Path $DesktopDir)) {
  $DesktopShortcut = $WshShell.CreateShortcut((Join-Path $DesktopDir "O3R - OutOfOffice Racers.lnk"))
  $DesktopShortcut.TargetPath = $InstalledExe
  $DesktopShortcut.WorkingDirectory = $InstallDir
  $DesktopShortcut.Description = "O3R — OutOfOffice Racers"
  if (Test-Path $InstalledIcon) { $DesktopShortcut.IconLocation = "$InstalledIcon,0" }
  $DesktopShortcut.Save()
}

Write-Host "O3R - OutOfOffice Racers instalado com sucesso! Atalhos criados no Menu Iniciar e na Area de Trabalho."
EOF

  cat > "${pkg_dir}/uninstall.ps1" <<'EOF'
$ErrorActionPreference = "Stop"

$InstallDir = Join-Path $env:LOCALAPPDATA "O3R"
$StartShortcut = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\O3R - OutOfOffice Racers.lnk"
$DesktopDir = [Environment]::GetFolderPath("Desktop")
$DesktopShortcut = if ($DesktopDir) { Join-Path $DesktopDir "O3R - OutOfOffice Racers.lnk" } else { "" }

if (Test-Path $StartShortcut) { Remove-Item -Force $StartShortcut }
if ($DesktopShortcut -and (Test-Path $DesktopShortcut)) { Remove-Item -Force $DesktopShortcut }
if (Test-Path $InstallDir) { Remove-Item -Recurse -Force $InstallDir }

Write-Host "O3R - OutOfOffice Racers removido com sucesso."
EOF

  printf '@echo off\r\npowershell -ExecutionPolicy Bypass -File "%%~dp0install.ps1"\r\npause\r\n' > "${pkg_dir}/Instalar.bat"

  cat > "${pkg_dir}/LEIA-ME.txt" <<'EOF'
O3R — OutOfOffice Racers — Versão Windows (64-bit)
==================================================

Como jogar diretamente:
  De um duplo clique em o3r.exe

Como instalar com icone no Menu Iniciar e na Area de Trabalho (sem Admin):
  De um duplo clique em Instalar.bat

Como desinstalar:
  Clique com o botao direito em uninstall.ps1 -> Executar com o PowerShell
EOF

  echo "[package-windows] Empacotando ${archive}..."
  if command -v zip >/dev/null 2>&1; then
    (cd "${stage_root}" && zip -qr "${archive}" "o3r-windows")
  else
    python3 -c "
import os, zipfile
stage = '${stage_root}'
out = '${archive}'
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(os.path.join(stage, 'o3r-windows')):
        for f in files:
            full = os.path.join(root, f)
            zf.write(full, os.path.relpath(full, stage))
"
  fi

  if command -v makensis >/dev/null 2>&1; then
    "${SCRIPT_DIR}/package-windows-installer.sh" \
      --skip-web \
      --from-exe "${pkg_dir}/o3r.exe" \
      --out "${OUT_DIR}"
  else
    echo "[package-windows] Nota: 'makensis' (NSIS) não encontrado; pulando geração do instalador .exe."
  fi

  rm -rf "${stage_root}"
  echo "[package-windows] Gerado: ${archive}"
}

package_macos() {
  local stage_root="${OUT_DIR}/_stage_macos"
  local pkg_dir="${stage_root}/o3r-macos-arm64"
  local archive="${OUT_DIR}/o3r-macos-arm64.tar.gz"

  rm -rf "${stage_root}" "${archive}"
  mkdir -p "${pkg_dir}"

  echo "[package-macos] Compilando binário macOS Apple Silicon (darwin/arm64)..."
  CGO_ENABLED=0 GOOS=darwin GOARCH=arm64 "${GO_BIN}" build -trimpath -ldflags="-s -w" -o "${pkg_dir}/o3r-macos-arm64" .
  chmod 755 "${pkg_dir}/o3r-macos-arm64"

  cat > "${pkg_dir}/jogar-macos.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BIN="${DIR}/o3r-macos-arm64"

xattr -d com.apple.quarantine "${BIN}" 2>/dev/null || true
chmod +x "${BIN}"
exec "${BIN}" "$@"
EOF
  chmod 755 "${pkg_dir}/jogar-macos.sh"

  cat > "${pkg_dir}/LEIA-ME-MACOS.txt" <<'EOF'
O3R — OutOfOffice Racers — macOS Apple Silicon (M1 / M2 / M3 / M4 - arm64)
==========================================================================

Na primeira execução, o macOS aplica quarentena do Gatekeeper a arquivos
baixados fora da App Store. Extraia o arquivo .tar.gz e execute no Terminal:

    bash jogar-macos.sh

Ou manualmente em uma única linha:

    xattr -d com.apple.quarantine ./o3r-macos-arm64 && chmod +x ./o3r-macos-arm64 && ./o3r-macos-arm64
EOF

  echo "[package-macos] Empacotando ${archive}..."
  tar -czf "${archive}" -C "${stage_root}" "o3r-macos-arm64"
  rm -rf "${stage_root}"
  echo "[package-macos] Gerado: ${archive}"
}

case "${TARGET}" in
  linux)
    package_linux
    ;;
  windows)
    package_windows
    ;;
  macos)
    package_macos
    ;;
  all)
    package_linux
    package_windows
    package_macos
    ;;
  *)
    echo "Uso: $0 [all|linux|windows|macos]" >&2
    exit 1
    ;;
esac

echo ""
echo "[package] Pacotes disponíveis em ${OUT_DIR}:"
ls -lh "${OUT_DIR}"
