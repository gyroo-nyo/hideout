#!/bin/bash
# Builds Hideout-Mac.dmg: the app with its own Node, server and page inside. Needs Node from nodejs.org (Homebrew's Node does not run alone) and Xcode's command line tools.
set -euo pipefail
cd "$(dirname "$0")"
node="$(command -v node)"; rm -rf dmg Hideout-Mac.dmg; mkdir dmg
PACK="$PWD/dmg" app/build.sh
in=dmg/Hideout.app/Contents/Resources/Hideout; mkdir -p "$in/apps"
cp "$node" "$in/node"; cp "$(dirname "$node")/../LICENSE" "$in/NODE-LICENSE.txt"
cp server.mjs wallpaper.mjs daily.mjs terminal.mjs system.mjs starter.mjs ics.mjs android.mjs LICENSE THIRD-PARTY.md "$in"; cp -R public native "$in"; cp apps/*.js "$in/apps"
for part in calendar reminders college; do "./$part/build.sh"; mkdir "$in/$part"; cp -R "$part"/*.app "$in/$part"; done
codesign --force --sign - dmg/Hideout.app; codesign --verify --strict dmg/Hideout.app
ln -s /Applications dmg/Applications
cat > "dmg/Read me first.txt" <<T
1. Drag Hideout into Applications, and open it there.
2. macOS says it cannot check the app, because it has no paid Apple signature. Press Done.
3. If you trust it: open System Settings, Privacy & Security, scroll down and press Open Anyway.

You do this once. macOS may ask the same for the small helpers for Calendar, Reminders and iCloudEMS when you connect them.
T
hdiutil create -quiet -volname Hideout -srcfolder dmg -format UDZO Hideout-Mac.dmg
du -h Hideout-Mac.dmg
