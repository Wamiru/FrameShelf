#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
data=${XDG_DATA_HOME:-"$HOME/.local/share"}
bin="$HOME/.local/bin"
install -Dm755 "$root/dist/frameshelf-linux-amd64" "$bin/frameshelf"
install -Dm644 "$root/assets/icon-512.png" "$data/icons/hicolor/512x512/apps/frameshelf.png"
install -Dm644 "$root/assets/icon.svg" "$data/icons/hicolor/scalable/apps/frameshelf.svg"
install -Dm644 "$root/packaging/linux/frameshelf.desktop" "$data/applications/frameshelf.desktop"
printf 'Installed FrameShelf. Ensure %s is on your desktop session PATH.\n' "$bin"
