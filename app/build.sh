#!/bin/bash
# Builds Hideout.app in the project folder. Run it again after moving this folder or updating Node.
set -euo pipefail
cd "$(dirname "$0")"
folder="$(cd .. && pwd)"; node="$(command -v node)"; app="$folder/Hideout.app/Contents"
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
<key>HideoutNode</key><string>$node</string>
<key>HideoutFolder</key><string>$folder</string>
</dict></plist>
P
xcrun --sdk macosx swiftc -parse-as-library -swift-version 5 -O -target "$(uname -m)-apple-macos26.0" Hideout.swift -o "$app/MacOS/Hideout"
codesign --force --sign - "$folder/Hideout.app"
echo "Built $folder/Hideout.app"
