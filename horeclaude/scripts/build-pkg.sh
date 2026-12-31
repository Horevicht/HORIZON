#!/bin/sh
set -eu

# Prevent macOS copyfile from serializing provenance metadata as AppleDouble
# entries inside the installer payload.
export COPYFILE_DISABLE=1

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
VERSION=${1:-$(tr -d '[:space:]' < "$ROOT/VERSION")}
OUT="$ROOT/dist"
PKG="$OUT/HoreRoute-$VERSION.pkg"
STAGE=$(mktemp -d "${TMPDIR:-/tmp}/horeroute-pkg.XXXXXX")
trap 'rm -rf "$STAGE"' EXIT

mkdir -p "$OUT"
rm -f "$PKG"

python3 -m py_compile "$ROOT/src/HoreRoute-Slots.py"
ditto --norsrc --noextattr --noqtn "$ROOT/installer/payload" "$STAGE/payload"
install -m 755 "$ROOT/src/HoreRoute-Slots.py" "$STAGE/payload/Library/Application Support/HoreRoute/HoreRoute-Slots.py"
find "$STAGE/payload" -name __pycache__ -type d -prune -exec rm -rf {} +
ditto --norsrc --noextattr --noqtn "$ROOT/installer/scripts" "$STAGE/scripts"
if command -v xattr >/dev/null 2>&1; then
  xattr -rc "$STAGE/payload" "$STAGE/scripts"
fi

pkgbuild \
  --root "$STAGE/payload" \
  --scripts "$STAGE/scripts" \
  --identifier com.horevicht.horeroute \
  --version "$VERSION" \
  --min-os-version 12.0 \
  --install-location / \
  "$STAGE/HoreRouteCore.pkg"

productbuild \
  --distribution "$ROOT/installer/Distribution.xml" \
  --resources "$ROOT/installer/resources" \
  --package-path "$STAGE" \
  "$PKG"

echo "$PKG"
