#!/bin/bash
# Creates "Orca Personal.app" in /Applications: a double-clickable launcher for this checkout's dev build.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
APP="/Applications/Orca Personal.app"
FNM="$(command -v fnm || true)"

if [ -z "$FNM" ]; then
  echo "fnm was not found on your PATH. Install it (brew install fnm) and run this again." >&2
  exit 1
fi

mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$REPO/resources/build/icon.icns" "$APP/Contents/Resources/icon.icns"

cat > "$APP/Contents/MacOS/orca-personal" <<LAUNCHER
#!/bin/bash
# Starts the Orca dev build from $REPO on its own orca-dev profile.
# A second launch while it is running is handed to the running copy by Orca itself.
LOG="\$HOME/Library/Logs/orca-personal.log"
export PATH="$(dirname "$FNM"):/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

if ! cd "$REPO"; then
  osascript -e 'display alert "Orca Personal" message "The Orca checkout this launcher points at is missing."' >/dev/null 2>&1
  exit 1
fi
echo "=== \$(date) launching ===" >>"\$LOG"
exec "$FNM" exec --using=24 npx --yes pnpm@12.18.0 dev >>"\$LOG" 2>&1
LAUNCHER
chmod +x "$APP/Contents/MacOS/orca-personal"

cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Orca Personal</string>
  <key>CFBundleDisplayName</key><string>Orca Personal</string>
  <key>CFBundleIdentifier</key><string>local.orca-personal.launcher</string>
  <key>CFBundleExecutable</key><string>orca-personal</string>
  <key>CFBundleIconFile</key><string>icon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSUIElement</key><true/>
</dict>
</plist>
PLIST

echo "Created $APP"
echo "It starts the build in $REPO. If you move that folder, run this script again."
