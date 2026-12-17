#!/bin/bash
# Builds Hideout.app and its three small helpers. Needs Node 24 and Xcode's command line tools (xcode-select --install).
set -euo pipefail
cd "$(dirname "$0")"
for part in calendar reminders college app; do "./$part/build.sh"; done
echo "Done. Open Hideout.app in this folder."
