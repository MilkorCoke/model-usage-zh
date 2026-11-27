#!/usr/bin/env bash
set -euo pipefail

SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET_DIR="${HOME}/.gemini/config/plugins/model-usage-zh"

echo "[model-usage-zh] Installing to: ${TARGET_DIR}"

if ! command -v node >/dev/null 2>&1; then
  echo "[warn] Node.js not found in PATH. Please install Node.js 18+ so Antigravity can launch the sidecar."
fi

mkdir -p "${TARGET_DIR}"

for item in plugin.json README.md LICENSE assets data runtime skills sidecars; do
  if [ -e "${SOURCE_DIR}/${item}" ]; then
    cp -R "${SOURCE_DIR}/${item}" "${TARGET_DIR}/"
  fi
done

echo "[model-usage-zh] Installed! Open Antigravity -> Customizations -> Plugins -> Model & Usage ZH to configure."
