#!/usr/bin/env bash
# Publica Lost.drawio en GitHub (y por tanto en GitHub Pages) cuando cambia.
# Lo lanza el servicio systemd "lost-autopublish" (ver scripts/install-autopublish.sh).
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
FILE="Lost.drawio"
QUIET=20   # segundos sin cambios antes de publicar (draw.io guarda varias veces seguidas)

cd "$REPO"

mtime() { stat -c %Y "$FILE" 2>/dev/null || echo 0; }

# Repite mientras haya cambios sin publicar, por si se guarda otra vez durante el push
while ! git diff --quiet HEAD -- "$FILE"; do
  # Espera a que el archivo deje de cambiar
  last=$(mtime)
  while sleep "$QUIET"; do
    now=$(mtime)
    [ "$now" = "$last" ] && break
    last=$now
  done

  git diff --quiet HEAD -- "$FILE" && break
  git add -- "$FILE"
  git commit -m "Actualiza diagrama ($(date '+%Y-%m-%d %H:%M'))" -- "$FILE"
  if git push origin HEAD; then
    echo "Diagrama publicado."
  else
    echo "Fallo al hacer push; se reintentará en el próximo guardado." >&2
    exit 1
  fi
done
