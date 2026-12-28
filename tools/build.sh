#!/usr/bin/env bash
# Build the game's simulation. `tools/build.sh check` also tests and lints it.
set -euo pipefail
cd "$(dirname "$0")/.."
source tools/env.sh
if [[ "${1:-}" == check ]]; then
  "$BLOOD" test
  "$BLOOD" check
  "$BLOOD" lint
fi
"$BLOOD" build sim --emit cdylib --target wasm32-unknown-unknown --release -o "$OVERBOARD_CACHE/game.wasm"
node tools/bindings.mjs "$OVERBOARD_CACHE/game.wasm"
install -m 644 "$OVERBOARD_CACHE/game.wasm" docs/play/game.wasm
