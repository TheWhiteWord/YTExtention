#!/bin/bash

# Workspace Cleanup Script - Remove Legacy TypeScript/React Files
echo "🧹 Cleaning up workspace from legacy TypeScript/React files..."

# Remove TypeScript/React source directories (already converted to vanilla JS)
echo "📁 Removing legacy source directories..."
rm -rf backend/
rm -rf frontend/

# Remove build configuration files
echo "⚙️ Removing build configuration files..."
rm -f tsconfig.json
rm -f vite.config.ts
rm -f vite.background.config.ts
rm -f vite.content.config.ts
rm -f vitest.config.ts
rm -f postcss.config.js
rm -f tailwind.config.js

# Remove build tools and dependencies
echo "📦 Removing build tools and legacy package files..."
rm -f build-simple.js
rm -f package-simple.json

# Remove dist directory (no longer needed - direct loading)
echo "🗂️ Removing dist directory..."
rm -rf dist/

# Remove node_modules and package-lock.json (minimal dependencies now)
echo "📚 Removing node_modules and package-lock.json..."
rm -rf node_modules/
rm -f package-lock.json

# List what remains
echo ""
echo "✅ Cleanup complete! Remaining structure:"
ls -la

echo ""
echo "🎯 Vanilla JavaScript workspace is now clean and organized!"
echo "📁 All converted services available in:"
echo "   • services/ - AI and business logic"
echo "   • models/ - Database repositories" 
echo "   • algorithms/ - Similarity matching"
echo "   • content-scripts/ - Data extraction"
echo "   • lib/ - Messaging and utilities"
echo ""
echo "🚀 Ready for pure vanilla JavaScript development!"