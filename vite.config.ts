import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { copyFileSync, mkdirSync } from 'fs';

export default defineConfig({
  plugins: [
    react(),
    // Copy icons and manifest after build
    {
      name: 'copy-assets',
      writeBundle() {
        // Create icons directory in dist
        mkdirSync('dist/icons', { recursive: true });
        
        // Copy icon files
        const icons = ['16', '32', '48', '128'];
        icons.forEach(size => {
          copyFileSync(`frontend/icons/icon-${size}.png`, `dist/icons/icon-${size}.png`);
        });
        
        // Copy manifest
        copyFileSync('manifest.json', 'dist/manifest.json');
        
        // Copy HTML files to root if they're in frontend subdirectory
        try {
          const fs = require('fs');
          if (fs.existsSync('dist/frontend/popup.html')) {
            copyFileSync('dist/frontend/popup.html', 'dist/popup.html');
          }
          if (fs.existsSync('dist/frontend/options.html')) {
            copyFileSync('dist/frontend/options.html', 'dist/options.html');
          }
        } catch (error) {
          console.log('HTML files copied or already in place');
        }
      }
    }
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'frontend/src'),
      '@backend': resolve(__dirname, 'backend/src'),
      '@contracts': resolve(__dirname, 'specs/001-working-youtube-chrome/contracts')
    }
  },
  base: './',
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'frontend/popup.html'),
        options: resolve(__dirname, 'frontend/options.html'),
        background: resolve(__dirname, 'backend/src/background/index.ts'),
        'content-youtube': resolve(__dirname, 'backend/src/content/youtube-extractor.ts')
      },
      output: {
        entryFileNames: (chunkInfo) => {
          const facadeModuleId = chunkInfo.facadeModuleId ? chunkInfo.facadeModuleId.split('/').pop() : 'unknown';
          return facadeModuleId === 'index.ts' ? 'background.js' : '[name].js';
        }
      }
    }
  },
  define: {
    __DEV__: JSON.stringify(process.env.NODE_ENV === 'development')
  }
});