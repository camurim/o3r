#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
BUILD_MODE="${O3R_BUILD_MODE:-release}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --debug|debug)
      BUILD_MODE="debug"
      shift
      ;;
    --release|release)
      BUILD_MODE="release"
      shift
      ;;
    *)
      echo "Uso: $0 [--release|--debug]" >&2
      exit 1
      ;;
  esac
done

cd "${ROOT_DIR}"

if [ ! -d "node_modules" ]; then
  echo "[build-web] Instalando dependências npm..."
  npm install
fi

echo "[build-web] Compilando bundle Vite em dist/ (modo: ${BUILD_MODE})..."
if [[ "${BUILD_MODE}" == "debug" ]]; then
  npm run build:debug
else
  npm run build:release
fi
echo "[build-web] Bundle web (${BUILD_MODE}) gerado em: ${ROOT_DIR}/dist"
