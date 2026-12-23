#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

cd "${ROOT_DIR}"

if [ ! -d "node_modules" ]; then
  echo "[build-web] Instalando dependências npm..."
  npm install
fi

echo "[build-web] Compilando bundle Vite em dist/..."
npm run build
echo "[build-web] Bundle web gerado em: ${ROOT_DIR}/dist"
