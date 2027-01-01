import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { thirdPartyNotices } from './scripts/vite/thirdPartyNotices.ts';
import { APP_DESCRIPTION, APP_NAME, APP_THEME_COLOR } from './src/app/config.ts';
import { MODEL_CACHE } from './src/platform/pwa/cacheNames.ts';

const packageJson = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};

/** Injects the product identity from src/app/config.ts into index.html. */
function appIdentity(): Plugin {
  return {
    name: 'app-identity',
    transformIndexHtml(html) {
      return html
        .replaceAll('__APP_NAME__', APP_NAME)
        .replaceAll('__APP_DESCRIPTION__', APP_DESCRIPTION)
        .replaceAll('__APP_THEME_COLOR__', APP_THEME_COLOR);
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    appIdentity(),
    thirdPartyNotices(APP_NAME),
    VitePWA({
      // The app registers the worker itself (src/platform/pwa) so that it can
      // tell the user when an update is ready instead of reloading under them.
      injectRegister: false,
      registerType: 'prompt',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: APP_NAME,
        short_name: APP_NAME,
        description: APP_DESCRIPTION,
        theme_color: APP_THEME_COLOR,
        background_color: APP_THEME_COLOR,
        display: 'standalone',
        start_url: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // App shell: code, styles, fonts, icons, the bundled hierarchy and content,
        // and the list of model files. All of it is replaced together by an update.
        globPatterns: [
          '**/*.{js,css,html,svg,png,woff2,webmanifest,txt}',
          'assets/manifest.json',
          'pictures/*.jpg',
        ],
        navigateFallback: 'index.html',
        // Addresses that name a file are files, not pages of the app.
        navigateFallbackDenylist: [/\/[^/?]+\.[^/]+$/],
        cleanupOutdatedCaches: true,
        // Only names that carry a stamp of their content stand for themselves. The default
        // takes everything in assets/ for such a file, the list of model files as well, and
        // whoever had been here before kept the old list after every update.
        dontCacheBustURLsMatching: /^assets\/.+-[\w-]{8}\.\w+$/,
        runtimeCaching: [
          {
            // Model files (docs/ASSET_SPEC.md) are large and are kept after the
            // first download. A file that changes must get a new name. The files
            // of the very first visit are stored by the app (offlineModel.ts).
            urlPattern: ({ url }) => /\/assets\/.+\.(?:glb|ktx2)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: MODEL_CACHE,
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 200 },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/sample-media/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'media',
              cacheableResponse: { statuses: [200] },
              rangeRequests: true,
              expiration: { maxEntries: 100 },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  define: { __APP_VERSION__: JSON.stringify(packageJson.version) },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        // The names and places of all structures are as large as the rest of the app. In a
        // file of their own neither outgrows what the service worker keeps for offline use
        // (2 MiB a file), and a change of the code leaves them as they are.
        codeSplitting: {
          groups: [{ name: 'anatomy', test: /[\\/]content[\\/](?:hierarchy|index)/ }],
        },
      },
    },
  },
  test: {
    restoreMocks: true,
    testTimeout: 30_000,
    // Two projects: pure logic runs in Node (fast); anything that touches the
    // DOM runs in jsdom. Convention: *.test.tsx and src/platform are DOM tests.
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: [
            'src/app/**/*.test.ts',
            'src/design-system/**/*.test.ts',
            'src/domain/**/*.test.ts',
            'src/stores/**/*.test.ts',
            'src/viewer/**/*.test.ts',
            'src/features/**/*.test.ts',
            'scripts/**/*.test.ts',
            'content-src/**/*.test.ts',
          ],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          setupFiles: ['src/test/setup.ts'],
          include: ['src/**/*.test.tsx', 'src/platform/**/*.test.ts'],
          css: { modules: { classNameStrategy: 'non-scoped' } },
        },
      },
    ],
  },
});
