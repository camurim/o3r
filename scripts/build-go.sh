#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

cd "${ROOT_DIR}"

GO_BIN="${GO_BIN:-$(command -v go || true)}"
if [ -z "${GO_BIN}" ] && [ -x "/usr/local/go/bin/go" ]; then
  GO_BIN="/usr/local/go/bin/go"
fi

if [ -z "${GO_BIN}" ]; then
  echo "[build-go] Erro: compilador Go não encontrado no PATH nem em /usr/local/go/bin/go." >&2
  exit 1
fi

if [ ! -f "dist/index.html" ]; then
  echo "[build-go] dist/ não encontrado. Execute ./scripts/build-web.sh primeiro." >&2
  exit 1
fi

TARGET="${1:-linux}"

build_linux() {
  local out="${OUTPUT_LINUX:-o3r}"
  echo "[build-go] Compilando executável nativo Linux (${out}) com dist/ embutido..."
  CGO_ENABLED=0 GOOS=linux GOARCH=amd64 "${GO_BIN}" build -trimpath -ldflags="-s -w" -o "${out}" .
  chmod 755 "${out}"
  echo "[build-go] Binário Linux gerado: ${ROOT_DIR}/${out}"
}

build_windows() {
  local out="${OUTPUT_WINDOWS:-o3r.exe}"
  local windres_bin
  windres_bin="$(command -v x86_64-w64-mingw32-windres || command -v windres || true)"
  if [ -n "${windres_bin}" ] && [ -f "packaging/windows/o3r.rc" ]; then
    echo "[build-go] Gerando recurso Windows com ícone (rsrc_windows_amd64.syso)..."
    (cd packaging/windows && "${windres_bin}" -O coff -i o3r.rc -o "${ROOT_DIR}/rsrc_windows_amd64.syso")
  fi
  echo "[build-go] Compilando executável nativo Windows (${out}) com dist/ embutido..."
  CGO_ENABLED=0 GOOS=windows GOARCH=amd64 "${GO_BIN}" build -trimpath -ldflags="-s -w -H=windowsgui" -o "${out}" .
  echo "[build-go] Binário Windows gerado: ${ROOT_DIR}/${out}"
}

case "${TARGET}" in
  linux)
    build_linux
    ;;
  windows)
    build_windows
    ;;
  all)
    build_linux
    build_windows
    ;;
  *)
    echo "Uso: $0 [linux|windows|all]" >&2
    exit 1
    ;;
esac
