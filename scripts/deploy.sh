#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOY_DIR="${ROOT_DIR}/.deploy/dev.carlosamorim.o3r"
PID_FILE="${DEPLOY_DIR}/preview.pid"
PORT="${PORT:-4173}"
HOST="${HOST:-127.0.0.1}"

show_help() {
  cat <<'EOF'
Uso: ./scripts/deploy.sh [opções]

Compila e publica localmente o O3R - OutOfOffice Racers (dev.carlosamorim.o3r)
servindo o build de produção em segundo plano.

Opções:
  --port <porta>   Porta do servidor de preview (padrão: 4173)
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
"${ROOT_DIR}/scripts/build.sh"

mkdir -p "$DEPLOY_DIR"

if [[ -f "$PID_FILE" ]]; then
  OLD_PID="$(cat "$PID_FILE")"
  if kill -0 "$OLD_PID" >/dev/null 2>&1; then
    echo "[O3R] Encerrando instância anterior (PID ${OLD_PID})..."
    kill "$OLD_PID"
  fi
  rm -f "$PID_FILE"
fi

echo "[O3R] Publicando build de produção em http://${HOST}:${PORT} ..."
nohup npx vite preview --host "$HOST" --port "$PORT" >"${DEPLOY_DIR}/preview.log" 2>&1 &
NEW_PID=$!
echo "$NEW_PID" >"$PID_FILE"

echo "[O3R] Deploy local ativo (PID ${NEW_PID}) em http://${HOST}:${PORT}"
echo "[O3R] Logs em: ${DEPLOY_DIR}/preview.log"
