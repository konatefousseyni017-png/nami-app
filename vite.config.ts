import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Chemins relatifs : la même version fonctionne à la racine ou dans un sous-dossier (GitHub Pages).
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*'],
      manifest: {
        name: 'NAMI', short_name: 'NAMI', lang: 'fr-CA',
        description: 'Animés, films et séries gratuits et autorisés',
        start_url: './', scope: './', display: 'standalone', orientation: 'any',
        background_color: '#070b0e', theme_color: '#070b0e',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        runtimeCaching: [
          { // Le catalogue quotidien : réseau d'abord, copie locale hors connexion.
            urlPattern: /\/data\/.*\.json$/, handler: 'NetworkFirst',
            options: { cacheName: 'nami-sources', networkTimeoutSeconds: 5 },
          },
          {
            urlPattern: ({ request }) => request.destination === 'image', handler: 'CacheFirst',
            options: { cacheName: 'nami-affiches', expiration: { maxEntries: 400, maxAgeSeconds: 14 * 86400, purgeOnQuotaError: true }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
});
