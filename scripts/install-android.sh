#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MODE="debug"
SKIP_BUILD=false

usage() {
  cat <<'EOF'
Uso: ./scripts/install-android.sh [opções]

Compila (opcional) e instala o APK de O3R (dev.carlosamorim.o3r) no dispositivo/emulador Android via adb.

Opções:
  --debug        Instala o APK Debug (padrão)
  --release      Instala o APK Release
  --skip-build   Instala o APK já existente sem recompilar
  -h, --help     Exibe esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --debug) MODE="debug"; shift ;;
    --release) MODE="release"; shift ;;
    --skip-build) SKIP_BUILD=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "[install-android] Opção desconhecida: $1" >&2; usage; exit 1 ;;
  esac
done

if ! command -v adb >/dev/null 2>&1; then
  echo "[install-android] Erro: 'adb' não encontrado no PATH. Instale o Android Platform Tools." >&2
  exit 1
fi

if [[ "${SKIP_BUILD}" == "false" ]]; then
  "${ROOT_DIR}/scripts/build-android.sh" "--${MODE}"
fi

if [[ "${MODE}" == "release" ]]; then
  APK_PATH="${ROOT_DIR}/android/app/build/outputs/apk/release/app-release.apk"
else
  APK_PATH="${ROOT_DIR}/android/app/build/outputs/apk/debug/app-debug.apk"
fi

if [[ ! -f "${APK_PATH}" ]]; then
  echo "[install-android] Erro: APK não encontrado em ${APK_PATH}" >&2
  exit 1
fi

echo "[install-android] Instalando ${APK_PATH} via adb..."
adb install -r "${APK_PATH}"
echo "[install-android] Instalação concluída (dev.carlosamorim.o3r)."
