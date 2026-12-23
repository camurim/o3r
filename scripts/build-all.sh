#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="${1:-all}"

echo "[build-all] Iniciando build completo do O3R — OutOfOffice Racers (${TARGET})..."
"${SCRIPT_DIR}/build-web.sh"
"${SCRIPT_DIR}/build-go.sh" "${TARGET}"
echo "[build-all] Todos os builds foram concluídos com sucesso."
