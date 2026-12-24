import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the app works in a sub-folder such as /GroceryApp/
  base: './',
  build: {
    rolldownOptions: {
      output: {
        // The receipt reader looks for its language files by their own name.
        assetFileNames: ({ names }) =>
          names[0]?.endsWith('.gz') ? 'assets/[hash]/[name][extname]' : 'assets/[name]-[hash][extname]',
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      workbox: {
        cacheId: 'shopping-list',
        globPatterns: ['**/*.{js,css,html,png,svg}', '**/figtree-latin*-normal-*.woff2'],
        // The receipt reader is large, so it is kept from its first use instead of being part of every install.
        globIgnores: ['**/tesseract-core*', '**/worker.min*'],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/(?:.*\/)?(?:tesseract-core|worker\.min|\w+\.traineddata)/,
            handler: 'CacheFirst',
            options: { cacheName: 'receipt-reader', expiration: { maxEntries: 8 } },
          },
        ],
        cleanupOutdatedCaches: true,
      },
      manifest: {
        id: './',
        name: 'Shopping list',
        short_name: 'Shopping',
        description: 'Recipes, a week plan and one combined shopping list.',
        lang: 'en-GB',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f1f4f2',
        theme_color: '#f1f4f2',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
