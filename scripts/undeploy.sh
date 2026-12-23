#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOY_DIR="${ROOT_DIR}/.deploy/dev.carlosamorim.o3r"
PID_FILE="${DEPLOY_DIR}/preview.pid"
CLEAN_DIST=false

show_help() {
  cat <<'EOF'
Uso: ./scripts/undeploy.sh [opções]

Encerra o servidor local publicado do O3R - OutOfOffice Racers (dev.carlosamorim.o3r)
e remove artefatos temporários de deploy.

Opções:
  --clean-dist   Também remove a pasta dist/
  -h, --help     Exibe esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --clean-dist)
      CLEAN_DIST=true
      shift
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

if [[ -f "$PID_FILE" ]]; then
  PID="$(cat "$PID_FILE")"
  if kill -0 "$PID" >/dev/null 2>&1; then
    echo "[O3R] Encerrando processo publicado (PID ${PID})..."
    kill "$PID"
  else
    echo "[O3R] Processo ${PID} já não estava em execução."
  fi
  rm -f "$PID_FILE"
else
  echo "[O3R] Nenhuma instância publicada encontrada."
fi

if [[ -d "${ROOT_DIR}/.deploy" ]]; then
  rm -rf "${ROOT_DIR}/.deploy"
  echo "[O3R] Diretório .deploy removido."
fi

if [[ "$CLEAN_DIST" == true && -d "${ROOT_DIR}/dist" ]]; then
  rm -rf "${ROOT_DIR}/dist"
  echo "[O3R] Diretório dist/ removido."
fi

echo "[O3R] Undeploy concluído."
