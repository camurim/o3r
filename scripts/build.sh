#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUILD_MODE="${O3R_BUILD_MODE:-release}"

show_help() {
  cat <<'EOF'
Uso: ./scripts/build.sh [opções]

Compila o bundle do O3R - OutOfOffice Racers (dev.carlosamorim.o3r) em dist/.

Opções:
  --release         Gera build de release (padrão; remove atalhos de debug)
  --debug           Gera build de debug (habilita atalhos de teste: C e 1-6)
  --mode <modo>     Define explicitamente o modo: release ou debug
  -h, --help        Exibe esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --release)
      BUILD_MODE="release"
      shift
      ;;
    --debug)
      BUILD_MODE="debug"
      shift
      ;;
    --mode)
      BUILD_MODE="${2:-}"
      shift 2
      ;;
    -h|--help)
      show_help
      exit 0
      ;;
    *)
      echo "Erro: opção desconhecida '$1'. Use --help para ver as opções." >&2
      exit 1
      ;;
  esac
done

if [[ "$BUILD_MODE" != "release" && "$BUILD_MODE" != "debug" ]]; then
  echo "Erro: modo inválido '$BUILD_MODE'. Use 'release' ou 'debug'." >&2
  exit 1
fi

for cmd in node npm; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Erro: ferramenta obrigatória '$cmd' não encontrada no PATH." >&2
    exit 1
  fi
done

cd "$ROOT_DIR"

if [[ ! -d node_modules ]]; then
  echo "[O3R] Instalando dependências..."
  npm install
fi

echo "[O3R] Gerando build (${BUILD_MODE})..."
if [[ "$BUILD_MODE" == "debug" ]]; then
  npm run build:debug
else
  npm run build:release
fi
echo "[O3R] Build (${BUILD_MODE}) concluído em ${ROOT_DIR}/dist"
