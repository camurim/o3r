#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

cd "${ROOT_DIR}"

if [ ! -x "o3r" ]; then
  echo "[install-linux] Binário o3r não encontrado. Compilando..."
  ./scripts/build-all.sh linux
fi

BIN_DIR="${HOME}/.local/bin"
APP_DIR="${HOME}/.local/share/applications"
ICON_BASE="${HOME}/.local/share/icons/hicolor"

mkdir -p "${BIN_DIR}" "${APP_DIR}"
install -m 755 o3r "${BIN_DIR}/o3r"

for size in 48 128 256 512; do
  mkdir -p "${ICON_BASE}/${size}x${size}/apps"
  install -m 644 "packaging/icons/o3r-${size}.png" "${ICON_BASE}/${size}x${size}/apps/o3r.png"
done

sed "s|^Exec=.*|Exec=${BIN_DIR}/o3r|" packaging/linux/o3r.desktop > "${APP_DIR}/o3r.desktop"
chmod 644 "${APP_DIR}/o3r.desktop"

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "${ICON_BASE}" >/dev/null 2>&1 || true
fi
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "${APP_DIR}" >/dev/null 2>&1 || true
fi

echo "[install-linux] O3R instalado com ícone oficial em ${BIN_DIR}/o3r e ${APP_DIR}/o3r.desktop."
