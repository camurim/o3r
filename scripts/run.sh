#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PORT:-5173}"
HOST="${HOST:-127.0.0.1}"

show_help() {
  cat <<'EOF'
Uso: ./scripts/run.sh [opções]

Inicia o servidor de desenvolvimento do O3R - OutOfOffice Racers (dev.carlosamorim.o3r).

Opções:
  --port <porta>   Porta do servidor local (padrão: 5173)
  --host <host>    Host de escuta (padrão: 127.0.0.1)
  -h, --help       Exibe esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --port)
      PORT="$2"
      shift 2
      ;;
    --host)
      HOST="$2"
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

echo "[O3R] Iniciando servidor de desenvolvimento em http://${HOST}:${PORT} ..."
exec npx vite --host "$HOST" --port "$PORT"
