import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  plugins: [
    react()
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'frontend/src'),
      '@backend': resolve(__dirname, 'backend/src'),
      '@contracts': resolve(__dirname, 'specs/001-working-youtube-chrome/contracts')
    }
  },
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