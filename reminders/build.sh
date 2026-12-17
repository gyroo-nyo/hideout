#!/bin/bash
# Builds HideoutReminders.app. A rebuild changes the ad-hoc signature, so macOS may ask for reminders access again.
set -euo pipefail
cd "$(dirname "$0")"
app=HideoutReminders.app/Contents
mkdir -p "$app/MacOS"
cp Info.plist "$app/Info.plist"
xcrun --sdk macosx swiftc -swift-version 5 -O -target "$(uname -m)-apple-macos14.0" main.swift -o "$app/MacOS/HideoutReminders"
codesign --force --sign - HideoutReminders.app
echo "Built $PWD/HideoutReminders.app"
