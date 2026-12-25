#!/usr/bin/env bash

# YouTube Collections Extension - quick installation

echo "🚀 YouTube Knowledge Shelf - Installation"
echo "================================================================="
echo ""

# Check if we're in the right directory
if [ ! -f "manifest.json" ]; then
    echo "❌ Error: manifest.json not found. Please run this script from the extension directory."
    exit 1
fi

if [ ! -f "dist/sidepanel.html" ] || [ ! -f "dist/library.html" ]; then
    echo "❌ Error: dist/sidepanel.html or dist/library.html not found."
    echo "   Run 'npm install' and 'npm run build' first, then try again."
    exit 1
fi

echo "✅ Extension files, built side panel, and full-page Library detected!"
echo ""

# Check Chrome installation
if command -v google-chrome &> /dev/null; then
    echo "✅ Google Chrome found"
elif command -v chromium-browser &> /dev/null; then
    echo "✅ Chromium found"
else
    echo "⚠️  Chrome/Chromium not found in PATH. Please install Chrome browser."
fi

echo ""
echo "📋 Installation Steps:"
echo "1. Open Chrome browser"
echo "2. Go to: chrome://extensions/"
echo "3. Enable 'Developer mode' (toggle in top-right)"
echo "4. Click 'Load unpacked'"
echo "5. Select this directory: $(pwd)"
echo ""
echo "ℹ️  The manifest points to dist/sidepanel.html; the Library and video detail are separate full-page extension pages at dist/library.html and dist/video.html."
echo "ℹ️  The root sidepanel.html is the legacy reference UI. The new side panel is chat-only."
echo "ℹ️  The new side panel is a UI shell; use tasks/ui-preview.md for the development preview."
echo ""

echo "🧠 Optional - AI Features (Ollama):"
echo "1. Install Ollama: https://ollama.ai"
echo "2. Run: ollama serve"
echo "3. Install a model: ollama pull llama3.2:3b"
echo ""

echo "🛠️  The extension backend remains the existing vanilla JavaScript implementation."
echo "   The new side panel uses TypeScript + Vite + Svelte."
echo ""
echo "Happy video collecting! 📺✨"