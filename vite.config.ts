import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/** Seuls ces services peuvent être joints, et seul le lecteur de l'ONF peut s'afficher dans une page. */
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https://archive.org https://*.archive.org",
  "connect-src 'self' blob: https://archive.org https://*.archive.org https://graphql.anilist.co https://api.jikan.moe https://api.tvmaze.com https://fr.wikipedia.org https://api.aniskip.com https://api.themoviedb.org https://api.github.com https://gist.githubusercontent.com",
  'frame-src https://www.onf.ca', "worker-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
].join('; ');

// Chemins relatifs : la même version fonctionne à la racine ou dans un sous-dossier (GitHub Pages).
export default defineConfig({
  base: './',
  plugins: [
    react(),
    { name: 'nami-csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] },
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*'],
      manifest: {
        name: 'NAMI', short_name: 'NAMI', lang: 'fr-CA',
        description: 'Animés, films et séries à regarder gratuitement',
        start_url: './', scope: './', display: 'standalone', orientation: 'any',
        background_color: '#15191c', theme_color: '#22dcfb',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'], globIgnores: ['**/splash-*', 'notif.js'], importScripts: ['notif.js'],
        runtimeCaching: [
          { // Le catalogue quotidien : réseau d'abord, copie locale hors connexion.
            urlPattern: /\/data\/.*\.json$/, handler: 'NetworkFirst',
            options: { cacheName: 'nami-sources', networkTimeoutSeconds: 6, expiration: { maxEntries: 12 } },
          },
          {
            urlPattern: ({ request }) => request.destination === 'image', handler: 'CacheFirst',
            options: { cacheName: 'nami-affiches', expiration: { maxEntries: 300, maxAgeSeconds: 14 * 86400, purgeOnQuotaError: true }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
});
