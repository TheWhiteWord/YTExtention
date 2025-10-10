#!/bin/bash

# YouTube Collections Extension Build Script
# This script builds the extension and fixes the HTML file paths

echo "Building YouTube Collections Extension..."

# Clean dist directory first
rm -rf dist
mkdir -p dist

# Build frontend and content scripts first
echo "Building frontend and content scripts..."
npm run build:extension

# Build service worker separately with IIFE format
echo "Building service worker..."
npx vite build --config vite.background.config.ts

# Copy HTML files from frontend subdirectory to root
echo "Fixing HTML file locations..."
cd dist
if [ -d "frontend" ]; then
    cp frontend/popup.html popup.html.tmp
    cp frontend/options.html options.html.tmp
    
    # Fix paths by removing ../ prefix
    sed 's|src="../|src="|g; s|href="../|href="|g' popup.html.tmp > popup.html
    sed 's|src="../|src="|g; s|href="../|href="|g' options.html.tmp > options.html
    
    # Clean up temp files
    rm popup.html.tmp options.html.tmp
    
    echo "HTML files fixed with correct paths"
else
    echo "Frontend directory not found - files may already be in correct location"
fi

cd ..
echo "Extension build complete! Ready to load in Chrome."
echo "Load unpacked extension from: $(pwd)/dist"