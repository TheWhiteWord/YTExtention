import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

function devSidepanelAlias(): Plugin {
  return {
    name: 'dev-sidepanel-alias',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url?.split('?')[0] === '/sidepanel.html') {
          req.url = '/src/sidepanel.html';
        } else if (req.url?.split('?')[0] === '/library.html') {
          req.url = '/src/library.html';
        } else if (req.url?.split('?')[0] === '/video.html') {
          req.url = '/src/video.html';
        } else if (req.url?.split('?')[0] === '/video-preview.html') {
          req.url = '/src/video-preview.html';
        } else if (req.url?.split('?')[0] === '/preview-gallery.html') {
          req.url = '/src/preview-gallery.html';
        } else if (req.url?.split('?')[0] === '/studies.html') {
          req.url = '/src/studies.html';
        } else if (req.url?.split('?')[0] === '/study.html') {
          req.url = '/src/study.html';
        } else if (req.url?.split('?')[0] === '/settings.html') {
          req.url = '/src/settings.html';
        } else if (req.url?.split('?')[0] === '/chat-preview.html') {
          req.url = '/src/chat-preview.html';
        }
        next();
      });
    },
  };
}

function renameHtmlEntries() {
  return {
    name: 'rename-html-entries',
    apply: 'build',
    closeBundle() {
      const sourceDir = path.resolve('dist/src');
      if (!existsSync(sourceDir)) {
        return;
      }

      for (const entry of readdirSync(sourceDir)) {
        if (!entry.endsWith('.html')) {
          continue;
        }

        const html = readFileSync(path.resolve(sourceDir, entry), 'utf8').replace(
          /\.\.\/assets\//g,
          'assets/',
        );
        writeFileSync(path.resolve('dist', entry), html);
      }

      rmSync(sourceDir, { recursive: true, force: true });
    },
  };
}

export default defineConfig({
  plugins: [devSidepanelAlias(), svelte(), renameHtmlEntries()],
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        sidepanel: 'src/sidepanel.html',
        library: 'src/library.html',
        video: 'src/video.html',
        videoPreview: 'src/video-preview.html',
        studies: 'src/studies.html',
        study: 'src/study.html',
        settings: 'src/settings.html',
        chatPreview: 'src/chat-preview.html',
      },
    },
  },
});
