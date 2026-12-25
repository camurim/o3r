#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MODE="debug"
SKIP_SYNC=false

usage() {
  cat <<'EOF'
Uso: ./scripts/build-android.sh [opções]

Compila o bundle web, sincroniza o Capacitor Android e gera o APK de O3R (dev.carlosamorim.o3r).

Opções:
  --debug        Gera APK Debug instalável (padrão)
  --release      Gera APK Release (assinado se android/keystore.properties existir)
  --all          Gera ambos os APKs (Debug e Release)
  --skip-sync    Pula npm run android:sync e executa apenas o Gradle
  -h, --help     Exibe esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --debug) MODE="debug"; shift ;;
    --release) MODE="release"; shift ;;
    --all) MODE="all"; shift ;;
    --skip-sync) SKIP_SYNC=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "[build-android] Opção desconhecida: $1" >&2; usage; exit 1 ;;
  esac
done

for cmd in node npm java; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[build-android] Erro: ferramenta obrigatória não encontrada: $cmd" >&2
    exit 1
  fi
done

if [[ ! -d "${ROOT_DIR}/android" ]]; then
  echo "[build-android] Erro: diretório android/ não encontrado. Execute 'npx cap add android'." >&2
  exit 1
fi

# Se ANDROID_HOME não tem plataformas instaladas (ex.: /opt/android-sdk vazio), usa ~/Android/Sdk se disponível
if [[ ! -d "${ANDROID_HOME:-}/platforms" || -z "$(ls -A "${ANDROID_HOME:-}/platforms" 2>/dev/null || true)" ]]; then
  if [[ -d "${HOME}/Android/Sdk/platforms" && -n "$(ls -A "${HOME}/Android/Sdk/platforms" 2>/dev/null || true)" ]]; then
    export ANDROID_HOME="${HOME}/Android/Sdk"
    export ANDROID_SDK_ROOT="${HOME}/Android/Sdk"
    echo "[build-android] Usando Android SDK em: ${ANDROID_HOME}"
  fi
fi

cd "${ROOT_DIR}"

if [[ "${SKIP_SYNC}" == "false" ]]; then
  echo "[build-android] Sincronizando bundle web com Capacitor Android..."
  npm run android:sync
fi

mkdir -p "${ROOT_DIR}/dist-android"
chmod +x "${ROOT_DIR}/android/gradlew"

build_debug() {
  echo "[build-android] Compilando APK Debug..."
  (cd "${ROOT_DIR}/android" && ./gradlew assembleDebug)
  cp "${ROOT_DIR}/android/app/build/outputs/apk/debug/app-debug.apk" \
    "${ROOT_DIR}/dist-android/o3r-android-debug.apk"
  echo "[build-android] APK Debug pronto: dist-android/o3r-android-debug.apk"
}

build_release() {
  echo "[build-android] Compilando APK Release..."
  (cd "${ROOT_DIR}/android" && ./gradlew assembleRelease)
  if [[ -f "${ROOT_DIR}/android/app/build/outputs/apk/release/app-release.apk" ]]; then
    cp "${ROOT_DIR}/android/app/build/outputs/apk/release/app-release.apk" \
      "${ROOT_DIR}/dist-android/o3r-android.apk"
    echo "[build-android] APK Release pronto: dist-android/o3r-android.apk"
  elif [[ -f "${ROOT_DIR}/android/app/build/outputs/apk/release/app-release-unsigned.apk" ]]; then
    cp "${ROOT_DIR}/android/app/build/outputs/apk/release/app-release-unsigned.apk" \
      "${ROOT_DIR}/dist-android/o3r-android-unsigned.apk"
    echo "[build-android] APK Release não assinado pronto: dist-android/o3r-android-unsigned.apk"
  fi
}

case "${MODE}" in
  debug) build_debug ;;
  release) build_release ;;
  all) build_debug; build_release ;;
esac
