#!/bin/bash
# Builds DarkHourCalendar.app. A rebuild changes the ad-hoc signature, so macOS may ask for calendar access again.
set -euo pipefail
cd "$(dirname "$0")"
app=DarkHourCalendar.app/Contents
mkdir -p "$app/MacOS"
cp Info.plist "$app/Info.plist"
xcrun --sdk macosx swiftc -swift-version 5 -O -target "$(uname -m)-apple-macos14.0" main.swift -o "$app/MacOS/DarkHourCalendar"
codesign --force --sign - DarkHourCalendar.app
echo "Built $PWD/DarkHourCalendar.app"
