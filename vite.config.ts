import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { resolve } from 'path';

export default defineConfig({
  base: '/TTCompanion/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'D&D Companion',
        short_name: 'DnD',
        description: 'D&D 5e companion for players and DMs',
        theme_color: '#16181d',
        background_color: '#16181d',
        display: 'standalone',
        orientation: 'portrait',
        // Must match `base` above — the app is served from the /TTCompanion/ subpath on GitHub
        // Pages, so the installed icon has to launch there, not at the domain root.
        start_url: '/TTCompanion/',
        scope: '/TTCompanion/',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache app shell — JS/CSS/HTML only; data files are too large
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // The PDF library and its fonts (~1.7 MB) load only when a sheet is exported: cached on
        // first use (runtimeCaching below) instead of downloaded with the app.
        globIgnores: ['**/pdfmake-*.js', '**/vfs_fonts-*.js'],
        // Raise the limit so large JS chunks aren't silently excluded
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        // SPA: serve index.html for any navigation miss when offline
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/data\//],
        runtimeCaching: [
          {
            // PDF export chunks (hashed names, so never stale) — cached the first time a sheet is exported.
            urlPattern: /\/assets\/(pdfmake|vfs_fonts)-[\w-]+\.js$/,
            handler: 'CacheFirst',
            options: { cacheName: 'pdf-export', cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 4 } },
          },
          {
            // Reference JSON data — cache on first access, serve from cache thereafter
            urlPattern: /\/data\/.*\.json$/,
            handler: 'CacheFirst',
            options: {
              // Bump the version whenever public/data is replaced (CacheFirst would keep serving the old files).
              cacheName: 'reference-data-v2',
              cacheableResponse: { statuses: [0, 200] },
              expiration: {
                maxEntries: 400,
                maxAgeSeconds: 60 * 60 * 24 * 90, // 90 days
              },
            },
          },
        ],
      },
      devOptions: {
        // Enable SW in dev so you can verify offline behaviour without a build
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: { '@': resolve(__dirname, 'src') },
  },
  build: {
    rolldownOptions: {
      onwarn(warning, warn) {
        // pdfmake's prebuilt bundle has /*#__PURE__*/ comments Rolldown can't place: harmless noise.
        if (warning.code === 'INVALID_ANNOTATION' && warning.id?.includes('pdfmake')) return;
        warn(warning);
      },
    },
  },
});
