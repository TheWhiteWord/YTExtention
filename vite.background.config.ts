import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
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
    emptyOutDir: false, // Don't clear the dist directory
    lib: {
      entry: resolve(__dirname, 'backend/src/background/index.ts'),
      name: 'ServiceWorker',
      fileName: () => 'background.js',
      formats: ['iife']
    },
    rollupOptions: {
      output: {
        extend: true
      }
    }
  },
  define: {
    __DEV__: JSON.stringify(process.env.NODE_ENV === 'development')
  }
});