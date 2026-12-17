#!/bin/bash
# Builds Hideout.app in the project folder. Run it again after moving this folder or updating Node.
# build-dmg.sh sets PACK to another folder: that app gets its Node and server inside, so it has no paths.
set -euo pipefail
cd "$(dirname "$0")"
folder="$(cd .. && pwd)"; node="$(command -v node)"; out="${PACK:-$folder}"; app="$out/Hideout.app/Contents"
[ -n "${PACK:-}" ] && paths="" || paths="<key>HideoutNode</key><string>$node</string><key>HideoutFolder</key><string>$folder</string>"
mkdir -p "$app/MacOS" "$app/Resources"
cp Hideout.icns "$app/Resources/"
cat > "$app/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>local.hideout</string>
<key>CFBundleName</key><string>Hideout</string>
<key>CFBundleExecutable</key><string>Hideout</string>
<key>CFBundleIconFile</key><string>Hideout</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundleVersion</key><string>1</string>
<key>LSMinimumSystemVersion</key><string>26.0</string>
<key>LSApplicationCategoryType</key><string>public.app-category.productivity</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
<key>NSAppleEventsUsageDescription</key><string>Hideout shows unread mail and the song playing, and can play, pause and skip. Nothing leaves this Mac.</string>
$paths
</dict></plist>
P
xcrun --sdk macosx swiftc -parse-as-library -swift-version 5 -O -target "$(uname -m)-apple-macos26.0" Hideout.swift -o "$app/MacOS/Hideout"
codesign --force --sign - "$out/Hideout.app"
echo "Built $out/Hideout.app"
