#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MANIFEST_FILE="${ROOT_DIR}/scripts/.optimized-assets.sha256"

CARS_MAX_W=1248
FACES_MAX_W=768
ASSETS_MAX_W=1024
JPEG_QUALITY=85
DRY_RUN=false
FORCE=false

show_help() {
  cat <<'EOF'
Uso: ./scripts/optimize-assets.sh [opções]

Otimiza spritesheets e imagens do O3R - OutOfOffice Racers em public/cars/,
public/faces/ e public/assets/ usando ImageMagick, reduzindo resolução excessiva
e aplicando compressão máxima sem perda de transparência.

Mantém um manifesto SHA-256 em scripts/.optimized-assets.sha256 para evitar
reprocessamento de imagens já tratadas. Se um arquivo for substituído por uma
imagem nova (hash diferente), apenas o novo arquivo será otimizado.

Opções:
  --dry-run              Lista o que seria otimizado/ignorado sem alterar arquivos
  --force                Reprocessa mesmo imagens já registradas no manifesto
  --cars-max-w <px>      Largura máxima para public/cars/ (padrão: 1248)
  --faces-max-w <px>     Largura máxima para public/faces/ (padrão: 768)
  --assets-max-w <px>    Largura máxima para public/assets/ (padrão: 1024)
  -h, --help             Exibe esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run)
      DRY_RUN=true
      shift
      ;;
    --force)
      FORCE=true
      shift
      ;;
    --cars-max-w)
      CARS_MAX_W="$2"
      shift 2
      ;;
    --faces-max-w)
      FACES_MAX_W="$2"
      shift 2
      ;;
    --assets-max-w)
      ASSETS_MAX_W="$2"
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

# Detecta ImageMagick (IMv7 'magick' preferencial, fallback IMv6 'convert'/'identify')
if command -v magick >/dev/null 2>&1; then
  IM_CONVERT=(magick)
  IM_IDENTIFY=(magick identify)
elif command -v convert >/dev/null 2>&1 && command -v identify >/dev/null 2>&1; then
  IM_CONVERT=(convert)
  IM_IDENTIFY=(identify)
else
  echo "Erro: ImageMagick ('magick' ou 'convert'/'identify') não encontrado no PATH." >&2
  echo "Instale com: sudo pacman -S imagemagick  (Arch) ou  sudo apt install imagemagick  (Debian/Ubuntu)" >&2
  exit 1
fi

if command -v sha256sum >/dev/null 2>&1; then
  SHA_CMD=(sha256sum)
elif command -v shasum >/dev/null 2>&1; then
  SHA_CMD=(shasum -a 256)
else
  echo "Erro: ferramenta 'sha256sum' ou 'shasum' não encontrada no PATH." >&2
  exit 1
fi

format_bytes() {
  local bytes="$1"
  if (( bytes >= 1048576 )); then
    awk -v b="$bytes" 'BEGIN { printf "%.2f MB", b / 1048576 }'
  elif (( bytes >= 1024 )); then
    awk -v b="$bytes" 'BEGIN { printf "%.1f KB", b / 1024 }'
  else
    printf "%d B" "$bytes"
  fi
}

file_sha256() {
  "${SHA_CMD[@]}" "$1" | awk '{ print $1 }'
}

declare -A MANIFEST_HASHES=()
if [[ -f "$MANIFEST_FILE" ]]; then
  while IFS=' ' read -r hash path; do
    [[ -n "$hash" && -n "$path" ]] && MANIFEST_HASHES["$path"]="$hash"
  done < "$MANIFEST_FILE"
fi

save_manifest() {
  local tmp="${MANIFEST_FILE}.tmp"
  : > "$tmp"
  for path in "${!MANIFEST_HASHES[@]}"; do
    printf "%s %s\n" "${MANIFEST_HASHES[$path]}" "$path" >> "$tmp"
  done
  LC_ALL=C sort -k2 "$tmp" -o "$tmp"
  mv -f "$tmp" "$MANIFEST_FILE"
}

TOTAL_PROCESSED=0
TOTAL_SKIPPED=0
TOTAL_BEFORE_BYTES=0
TOTAL_AFTER_BYTES=0

optimize_file() {
  local file="$1"
  local max_w="$2"
  local rel="${file#"${ROOT_DIR}/"}"
  local base
  base="$(basename "$file")"

  # Ignora arquivos de template usados apenas como referência de design
  if [[ "${base,,}" == template.* ]]; then
    echo "  [SKIP template] ${rel}"
    TOTAL_SKIPPED=$((TOTAL_SKIPPED + 1))
    return
  fi

  local current_hash
  current_hash="$(file_sha256 "$file")"

  if [[ "$FORCE" == false && "${MANIFEST_HASHES[$rel]:-}" == "$current_hash" ]]; then
    echo "  [SKIP já otimizada] ${rel}"
    TOTAL_SKIPPED=$((TOTAL_SKIPPED + 1))
    return
  fi

  local before_size dims
  before_size="$(stat -c%s "$file")"
  dims="$("${IM_IDENTIFY[@]}" -format "%wx%h" "$file")"

  if [[ "$DRY_RUN" == true ]]; then
    echo "  [DRY-RUN] ${rel} (${dims}, $(format_bytes "$before_size")) -> max-width ${max_w}px"
    TOTAL_PROCESSED=$((TOTAL_PROCESSED + 1))
    return
  fi

  local ext="${file##*.}"
  ext="${ext,,}"
  local tmp_file="${file}.opt.tmp.${ext}"

  if [[ "$ext" == "png" ]]; then
    "${IM_CONVERT[@]}" "$file" \
      -strip \
      -filter Lanczos \
      -resize "${max_w}x>" \
      -define png:compression-level=9 \
      -define png:compression-strategy=1 \
      -define png:exclude-chunk=date,time \
      "PNG32:${tmp_file}"
  else
    "${IM_CONVERT[@]}" "$file" \
      -strip \
      -filter Lanczos \
      -resize "${max_w}x>" \
      -interlace Plane \
      -quality "${JPEG_QUALITY}" \
      "${tmp_file}"
  fi

  if [[ ! -s "$tmp_file" ]]; then
    rm -f "$tmp_file"
    echo "  [ERRO] Falha ao gerar imagem otimizada para ${rel}" >&2
    exit 1
  fi

  mv -f "$tmp_file" "$file"

  local after_size new_dims saved_pct new_hash
  after_size="$(stat -c%s "$file")"
  new_dims="$("${IM_IDENTIFY[@]}" -format "%wx%h" "$file")"
  saved_pct="$(awk -v b="$before_size" -v a="$after_size" 'BEGIN { if (b > 0) printf "%.1f%%", ((b - a) * 100.0) / b; else print "0.0%" }')"
  new_hash="$(file_sha256 "$file")"
  MANIFEST_HASHES["$rel"]="$new_hash"

  echo "  [OK] ${rel}: ${dims} -> ${new_dims} | $(format_bytes "$before_size") -> $(format_bytes "$after_size") (-${saved_pct})"

  TOTAL_PROCESSED=$((TOTAL_PROCESSED + 1))
  TOTAL_BEFORE_BYTES=$((TOTAL_BEFORE_BYTES + before_size))
  TOTAL_AFTER_BYTES=$((TOTAL_AFTER_BYTES + after_size))
}

process_dir() {
  local dir="$1"
  local max_w="$2"

  if [[ ! -d "$dir" ]]; then
    return
  fi

  while IFS= read -r -d '' file; do
    optimize_file "$file" "$max_w"
  done < <(find "$dir" -type f \( -iname "*.png" -o -iname "*.jpg" -o -iname "*.jpeg" \) -print0 | sort -z)
}

echo "[O3R] Otimizando spritesheets e assets..."
process_dir "${ROOT_DIR}/public/cars" "$CARS_MAX_W"
process_dir "${ROOT_DIR}/public/faces" "$FACES_MAX_W"
process_dir "${ROOT_DIR}/public/assets" "$ASSETS_MAX_W"

if [[ "$DRY_RUN" == false && "$TOTAL_PROCESSED" -gt 0 ]]; then
  save_manifest
fi

echo "------------------------------------------"
if [[ "$DRY_RUN" == true ]]; then
  echo "[O3R] Dry-run concluído: ${TOTAL_PROCESSED} para otimizar, ${TOTAL_SKIPPED} ignoradas."
elif (( TOTAL_PROCESSED > 0 )); then
  SAVED_TOTAL=$((TOTAL_BEFORE_BYTES - TOTAL_AFTER_BYTES))
  PCT_TOTAL="$(awk -v b="$TOTAL_BEFORE_BYTES" -v a="$TOTAL_AFTER_BYTES" 'BEGIN { if (b > 0) printf "%.1f%%", ((b - a) * 100.0) / b; else print "0.0%" }')"
  echo "[O3R] Concluído: ${TOTAL_PROCESSED} otimizadas, ${TOTAL_SKIPPED} ignoradas."
  echo "[O3R] Total: $(format_bytes "$TOTAL_BEFORE_BYTES") -> $(format_bytes "$TOTAL_AFTER_BYTES") (economia de $(format_bytes "$SAVED_TOTAL") / ${PCT_TOTAL})"
else
  echo "[O3R] Nenhuma imagem nova para otimizar (${TOTAL_SKIPPED} já tratadas ou ignoradas)."
fi
