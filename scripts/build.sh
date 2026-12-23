#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

show_help() {
  cat <<'EOF'
Uso: ./scripts/build.sh [opções]

Compila o bundle de produção do O3R - OutOfOffice Racers (dev.carlosamorim.o3r) em dist/.

Opções:
  -h, --help   Exibe esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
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

echo "[O3R] Gerando build de produção..."
npm run build
echo "[O3R] Build concluído em ${ROOT_DIR}/dist"
