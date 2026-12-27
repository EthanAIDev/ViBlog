import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import path from 'node:path';
import { site } from './site.config.mjs';
import { AVATAR_RELATIVE_PATH, syncAvatarFavicons } from './scripts/sync-favicon.mjs';

const avatarFaviconWatcher = {
  name: 'sync-avatar-favicon',
  configureServer(server) {
    const avatarFile = path.resolve(process.cwd(), AVATAR_RELATIVE_PATH);
    server.watcher.add(avatarFile);
    const onAvatarChange = (changedPath) => {
      if (path.resolve(changedPath) !== avatarFile) return;
      void syncAvatarFavicons(process.cwd()).then(() => {
        server.ws.send({ type: 'full-reload' });
      });
    };
    server.watcher.on('change', onAvatarChange);
    server.watcher.on('add', onAvatarChange);
  },
};

// Register design review routes only in development so their art, fonts and
// scripts don't become part of the published site.
const homeConcepts = {
  name: 'viblog-home-concepts',
  hooks: {
    'astro:config:setup'({ command, injectRoute }) {
      if (command === 'dev') {
        injectRoute({
          pattern: '/preview/[...design]',
          entrypoint: './src/components/home-concepts/Preview.astro',
        });
      }
    },
  },
};

export default defineConfig({
  output: 'static',
  site: site.siteUrl,
  integrations: [react(), homeConcepts],
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  server: { host: '127.0.0.1', port: 3000 },
  devToolbar: { enabled: false },
  vite: {
    plugins: [avatarFaviconWatcher],
    build: { chunkSizeWarningLimit: 1000 },
  },
});
