#!/usr/bin/env bash
# DevDoctor — GitHub'dan kurulum (macOS / Linux)
# Kullanım: curl -fsSL https://raw.githubusercontent.com/ysf-bkr/devDoctor/main/install.sh | bash
set -euo pipefail

REPO_URL="${DEVDOCTOR_REPO:-https://github.com/ysf-bkr/devDoctor.git}"
INSTALL_DIR="${DEVDOCTOR_DIR:-$HOME/.DevDoctor}"
BIN_DIR="${DEVDOCTOR_BIN_DIR:-$HOME/.local/bin}"
PNPM_VERSION="9.15.9"

fail() {
  echo "DevDoctor: $*" >&2
  exit 1
}

command -v node >/dev/null 2>&1 || fail "Node 20+ gerekli: https://nodejs.org"
NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
[[ "$NODE_MAJOR" -ge 20 ]] || fail "Node 20+ gerekli (bulunan: $(node -v))"

if ! command -v pnpm >/dev/null 2>&1; then
  command -v corepack >/dev/null 2>&1 || fail "corepack bulunamadı; Node 20+ kurun"
  corepack enable
  corepack prepare "pnpm@${PNPM_VERSION}" --activate
fi

if [[ -d "$INSTALL_DIR/.git" ]]; then
  echo "Mevcut kurulum güncelleniyor..."
  git -C "$INSTALL_DIR" pull --ff-only
else
  [[ ! -e "$INSTALL_DIR" ]] || fail "$INSTALL_DIR zaten var; DEVDOCTOR_DIR ile başka bir yol seçin"
  git clone --depth 1 "$REPO_URL" "$INSTALL_DIR"
fi

cd "$INSTALL_DIR"
pnpm install --frozen-lockfile
pnpm build
chmod +x "$INSTALL_DIR/dist/index.js"

mkdir -p "$BIN_DIR"
ln -sfn "$INSTALL_DIR/dist/index.js" "$BIN_DIR/DevDoctor"

echo "DevDoctor kuruldu: $BIN_DIR/DevDoctor"
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) echo "PATH'e ekleyin: export PATH=\"$BIN_DIR:\$PATH\"" ;;
esac

"$BIN_DIR/DevDoctor" --version
