#!/bin/sh
# Renders the pictures of a shared link (tools/og.php) with Chrome: assets/og-it.png and assets/og-en.png.
cd "$(dirname "$0")/.." || exit 1
C="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
T=$(mktemp -d)
for l in it en; do
  php tools/og.php "$l" > "$T/og-$l.html" || exit 1
  "$C" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --allow-file-access-from-files --user-data-dir="$T/c" \
    --window-size=1200,630 --virtual-time-budget=3000 --screenshot="$PWD/assets/og-$l.png" "file://$T/og-$l.html" 2>/dev/null
done
rm -rf "$T"
