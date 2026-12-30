#!/usr/bin/env bash
set -euo pipefail

LABEL="com.octopus.energy-dashboard"
PLIST_PATH="$HOME/Library/LaunchAgents/${LABEL}.plist"
UID_NUM="$(id -u)"

if [ -f "$PLIST_PATH" ]; then
  launchctl bootout "gui/${UID_NUM}/${LABEL}" 2>/dev/null || launchctl unload "$PLIST_PATH" 2>/dev/null || true
  rm -f "$PLIST_PATH"
  echo "✓ My Octopus Energy Dashboard auto-start disabled and stopped."
else
  echo "Auto-start LaunchAgent was not installed."
fi
