#!/usr/bin/env bash
# Instala (o reinstala) la publicación automática de Lost.drawio como servicio de usuario de systemd.
# Desinstalar:  systemctl --user disable --now lost-autopublish.path
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
UNITS="$HOME/.config/systemd/user"
mkdir -p "$UNITS"

cat > "$UNITS/lost-autopublish.service" <<UNIT
[Unit]
Description=Publica Lost.drawio en GitHub Pages

[Service]
Type=oneshot
ExecStart=$REPO/scripts/auto-publish.sh
UNIT

cat > "$UNITS/lost-autopublish.path" <<UNIT
[Unit]
Description=Vigila cambios en Lost.drawio

[Path]
PathChanged=$REPO/Lost.drawio
Unit=lost-autopublish.service

[Install]
WantedBy=default.target
UNIT

systemctl --user daemon-reload
systemctl --user enable --now lost-autopublish.path
echo "Publicación automática activada. Registro: journalctl --user -u lost-autopublish -f"
