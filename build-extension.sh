#!/usr/bin/env bash

# Builds the new side panel and explains how to load the unpacked extension.

set -euo pipefail

echo "YouTube Knowledge Shelf - build"
echo ""

if ! command -v npm >/dev/null 2>&1; then
  echo "❌ npm not found. Install Node.js 22+ and try again."
  exit 1
fi

npm run build

echo ""
echo "✅ Built dist/sidepanel.html, dist/library.html, and dist/video.html plus hashed assets."
echo ""
echo "To load in Chrome:"
echo "1. Open chrome://extensions/."
echo "2. Enable Developer Mode."
echo "3. Click 'Load unpacked'."
echo "4. Select the repository root (the folder containing manifest.json), not dist/."
echo "5. The manifest points to dist/sidepanel.html."
echo ""
echo "The root sidepanel.html is the legacy reference UI and is not the default."