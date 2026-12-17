#!/bin/bash
# Builds HideoutReader.app. After a rebuild, switch HideoutReader off and on again in System Settings, Privacy & Security, Accessibility.
set -euo pipefail
cd "$(dirname "$0")"
app=HideoutReader.app/Contents
mkdir -p "$app/MacOS"
cp Info.plist "$app/Info.plist"
xcrun --sdk macosx swiftc -swift-version 5 -O -target "$(uname -m)-apple-macos14.0" main.swift -o "$app/MacOS/HideoutReader"
codesign --force ${SIGN:---sign -} HideoutReader.app
echo "Built $PWD/HideoutReader.app"
