#!/usr/bin/env bash
set -euo pipefail

APP_ID="dev.carlosamorim.o3r"

usage() {
  cat <<'EOF'
Uso: ./scripts/uninstall-android.sh

Remove o aplicativo O3R (dev.carlosamorim.o3r) do dispositivo/emulador Android conectado via adb.
EOF
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi

if ! command -v adb >/dev/null 2>&1; then
  echo "[uninstall-android] Erro: 'adb' não encontrado no PATH. Instale o Android Platform Tools." >&2
  exit 1
fi

echo "[uninstall-android] Removendo ${APP_ID} via adb..."
adb uninstall "${APP_ID}"
echo "[uninstall-android] Aplicativo removido com sucesso."
