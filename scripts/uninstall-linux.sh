#!/usr/bin/env bash
set -euo pipefail

rm -f "${HOME}/.local/bin/o3r"
rm -f "${HOME}/.local/share/applications/o3r.desktop"
for size in 48 128 256 512; do
  rm -f "${HOME}/.local/share/icons/hicolor/${size}x${size}/apps/o3r.png"
done

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "${HOME}/.local/share/applications" 2>/dev/null || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "${HOME}/.local/share/icons/hicolor" 2>/dev/null || true
fi

echo "O3R — OutOfOffice Racers removido com sucesso."
