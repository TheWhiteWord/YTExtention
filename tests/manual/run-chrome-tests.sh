#!/bin/bash

# Script to run manual validation tests using Chrome DevTools MCP
# This script launches Chrome with remote debugging and runs automated tests

set -e

echo "=== YouTube Metadata Extraction - Automated Manual Tests ==="
echo ""

# Check if Chrome is already running with remote debugging
if curl -s http://127.0.0.1:9222/json/version > /dev/null 2>&1; then
    echo "✓ Chrome is already running with remote debugging on port 9222"
else
    echo "Starting Chrome with remote debugging..."
    
    # Close any existing Chrome instances
    pkill -f chrome || true
    sleep 2
    
    # Start Chrome with remote debugging
    # Note: Adjust the Chrome path for your system
    if [ -f "/usr/bin/google-chrome" ]; then
        CHROME_BIN="/usr/bin/google-chrome"
    elif [ -f "/usr/bin/chromium-browser" ]; then
        CHROME_BIN="/usr/bin/chromium-browser"
    elif [ -f "/opt/google/chrome/chrome" ]; then
        CHROME_BIN="/opt/google/chrome/chrome"
    else
        echo "❌ Error: Chrome/Chromium not found"
        echo "Please install Chrome or update the CHROME_BIN path in this script"
        exit 1
    fi
    
    # Launch Chrome with required flags
    $CHROME_BIN \
        --remote-debugging-port=9222 \
        --user-data-dir=/tmp/chrome-debug-profile \
        --no-first-run \
        --no-default-browser-check \
        --disable-background-networking \
        --disable-sync \
        "about:blank" > /tmp/chrome-debug.log 2>&1 &
    
    echo "Waiting for Chrome to start..."
    sleep 3
    
    # Verify Chrome is running
    if curl -s http://127.0.0.1:9222/json/version > /dev/null 2>&1; then
        echo "✓ Chrome started successfully"
    else
        echo "❌ Error: Chrome failed to start with remote debugging"
        echo "Check /tmp/chrome-debug.log for details"
        exit 1
    fi
fi

echo ""
echo "=== Setup Instructions ==="
echo "1. Load your extension in Chrome:"
echo "   - Navigate to chrome://extensions/"
echo "   - Enable 'Developer mode' (top right)"
echo "   - Click 'Load unpacked'"
echo "   - Select: /media/theww/AI/Code/AI/YTExtention"
echo ""
echo "2. Press Enter when ready to start automated tests..."
read -r

echo ""
echo "=== Starting Automated Test Execution ==="
echo ""
echo "Chrome is ready at http://127.0.0.1:9222"
echo "You can now run tests through the Chrome DevTools MCP"
echo ""
echo "Manual next steps:"
echo "  - Ask Copilot to run specific test scenarios"
echo "  - Example: 'Run Scenario 1: First-Time Extraction'"
echo ""
