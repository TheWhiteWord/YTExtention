#!/bin/bash

# YouTube Collections Extension Build Script
# This script builds the extension and fixes the HTML file paths

echo "Building YouTube Collections Extension..."

# Build with Vite
npm run build:extension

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