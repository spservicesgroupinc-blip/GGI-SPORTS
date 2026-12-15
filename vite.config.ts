import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
    plugins: [
      react(), 
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['penalty/*.webp', 'training/*.webp', 'training/*.woff2', 'club/*.webp', 'club/ggi-mark.svg', 'icons/*.png', 'pwa-icon.svg'],
        // privacy/terms/support are picked up by the default precache glob;
        // listing them here too produced duplicate precache entries.
        manifest: {
          id: '/',
          name: 'GGI Youth Sports',
          short_name: 'GGI Sports',
          description: 'Games, practices, town chat, and team mascots for the GGI club',
          lang: 'en',
          theme_color: '#101C31',
          background_color: '#FAFAF8',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
          ]
        },
        workbox: {
          // Offline reloads serve the app shell instead of a browser error page.
          navigateFallback: 'index.html',
          // Static legal pages are real files — don't send them to the SPA fallback.
          navigateFallbackDenylist: [/^\/(privacy|terms|support)\.html$/],
          runtimeCaching: [
            {
              // Backend calls MUST always hit the network, never the SW cache.
              // Explicit NetworkOnly (both GET and POST) so no service-worker
              // state can ever hang a login/register/data call.
              urlPattern: /^https:\/\/script\.google\.com\/.*/i,
              handler: 'NetworkOnly',
              method: 'POST',
              options: { cacheName: 'ggi-gas-post' }
            },
            {
              urlPattern: /^https:\/\/script\.google\.com\/.*/i,
              handler: 'NetworkOnly',
              options: { cacheName: 'ggi-gas-get' }
            },
            {
              // Google Fonts stylesheets (index.css @import)
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'ggi-fonts-css',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [200] }
              }
            },
            {
              // Google Fonts font files
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'ggi-fonts-files',
                expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [200] }
              }
            },
            {
              // Avatar thumbnails straight from Google Drive
              urlPattern: /^https:\/\/drive\.google\.com\/thumbnail.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'ggi-avatars',
                expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 14 },
                cacheableResponse: { statuses: [200] }
              }
            },
            {
              // Alternate avatar CDN form Drive sometimes serves
              urlPattern: /^https:\/\/lh3\.googleusercontent\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'ggi-avatars',
                expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 14 },
                cacheableResponse: { statuses: [200] }
              }
            }
          ]
        }
      })
    ],
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
});
