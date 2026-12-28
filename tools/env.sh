# Shared by the build scripts. Pins Blood and keeps its caches outside the checkout.
BLOOD="${BLOOD:-$HOME/.blood/toolchains/v0.0.24/blood}"
if [[ ! -x "$BLOOD" ]]; then BLOOD=$(command -v blood); fi
"$BLOOD" --version | grep -qF "blood 0.0.24 " || { echo "Blood 0.0.24 is required" >&2; exit 1; }
if [[ "$(uname)" == Darwin ]]; then
  # Apple's clang has no wasm backend.
  for llvm in /opt/homebrew/opt/llvm /opt/homebrew/opt/llvm@22 /usr/local/opt/llvm; do
    [[ -x "$llvm/bin/clang" ]] && export BLOOD_CC="${BLOOD_CC:-$llvm/bin/clang}"
  done
  for lld in /opt/homebrew/opt/lld /opt/homebrew/opt/lld@22 /usr/local/opt/lld; do
    [[ -x "$lld/bin/wasm-ld" ]] && export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$lld/bin/wasm-ld}"
  done
fi
if [[ -z "${OVERBOARD_CACHE:-}" ]]; then
  OVERBOARD_CACHE=$(mktemp -d "${TMPDIR:-/tmp}/overboard.XXXXXXXX")
  trap 'rm -rf -- "$OVERBOARD_CACHE"' EXIT
fi
mkdir -p "$OVERBOARD_CACHE/tmp"
export XDG_CACHE_HOME="$OVERBOARD_CACHE/cache" BLOOD_DB="$OVERBOARD_CACHE/db" TMPDIR="$OVERBOARD_CACHE/tmp"
