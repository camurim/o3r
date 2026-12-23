#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="all"
BUILD_MODE="${O3R_BUILD_MODE:-release}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --debug)
      BUILD_MODE="debug"
      shift
      ;;
    --release)
      BUILD_MODE="release"
      shift
      ;;
    *)
      TARGET="$1"
      shift
      ;;
  esac
done

echo "[build-all] Iniciando build completo do O3R — OutOfOffice Racers (${TARGET} | modo: ${BUILD_MODE})..."
O3R_BUILD_MODE="${BUILD_MODE}" "${SCRIPT_DIR}/build-web.sh" "${BUILD_MODE}"
"${SCRIPT_DIR}/build-go.sh" "${TARGET}"
echo "[build-all] Todos os builds foram concluídos com sucesso (${BUILD_MODE})."
