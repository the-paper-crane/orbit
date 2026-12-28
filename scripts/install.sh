#!/bin/sh
# Build Orbit and copy it into a vault. Orbit's settings in that vault are kept.
# Usage: scripts/install.sh <path to vault>
set -eu
vault=${1:?"Usage: scripts/install.sh <path to vault>"}
[ -d "$vault/.obsidian" ] || { echo "No Obsidian vault at $vault" >&2; exit 1; }
target=$(cd "$vault" && pwd)/.obsidian/plugins/base-orbit

cd "$(dirname "$0")/.."
npm run -s build
mkdir -p "$target"
cp main.js manifest.json styles.css "$target/"
echo "Installed Orbit in $target"
