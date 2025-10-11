#!/bin/bash

# YouTube Collections Extension - Vanilla JavaScript
# Quick Installation Guide

echo "🚀 YouTube Collections Extension - Vanilla JavaScript Installation"
echo "================================================================="
echo ""

# Check if we're in the right directory
if [ ! -f "manifest.json" ]; then
    echo "❌ Error: manifest.json not found. Please run this script from the extension directory."
    exit 1
fi

echo "✅ Extension files detected!"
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

echo "🧠 Optional - AI Features (Ollama):"
echo "1. Install Ollama: https://ollama.ai"
echo "2. Run: ollama serve"
echo "3. Install a model: ollama pull llama3.2:3b"
echo ""

echo "✨ Features Available:"
echo "• Save YouTube videos to collections"
echo "• AI-powered insights and summaries (with Ollama)"
echo "• Watch progress tracking"
echo "• Smart search and filtering"
echo "• Offline-first storage"
echo ""

echo "🎯 All TypeScript code successfully converted to vanilla JavaScript!"
echo "💡 Zero build tools required - edit and reload instantly"
echo ""
echo "Happy video collecting! 📺✨"