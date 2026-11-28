#!/bin/sh
# SavAccount — freezes the current button (button/v1/savaccount.js + images) as a version that never changes: button/<version>/
#   sh tools/freeze-button.sh            uses the version written in button/v1/savaccount.js (SavAccount.version)
# Sites that want to pin the exact bytes link to https://www.savaccount.eu/button/<version>/savaccount.js with the
# integrity from button/<version>/integrity.json. button/v1/ stays the auto-updating copy (no SRI).
set -e
cd "$(dirname "$0")/.."
SRC="button/v1"
VERSION=$(sed -n "s/.*version: '\([0-9][0-9.]*\)'.*/\1/p" "$SRC/savaccount.js" | head -1)
[ -n "$VERSION" ] || { echo "version not found in $SRC/savaccount.js"; exit 1; }
DEST="button/$VERSION"
if [ -d "$DEST" ] && [ "$1" != "--force" ]; then
  echo "$DEST already exists: a published version must not change. Bump SavAccount.version (or pass --force before publishing)."
  exit 1
fi
rm -rf "$DEST"
mkdir -p "$DEST"
cp "$SRC/savaccount.js" "$DEST/savaccount.js"
cp -R "$SRC/images" "$DEST/images"
# integrity.json: the sha384 SRI of every file a page pins with <script integrity> (the images are plain <img>, no SRI)
HASH=$(openssl dgst -sha384 -binary "$DEST/savaccount.js" | openssl base64 -A)
printf '{\n  "savaccount.js": "sha384-%s"\n}\n' "$HASH" > "$DEST/integrity.json"
echo "froze $DEST (sha384-$HASH)"
