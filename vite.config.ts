import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['fanplanner.svg', 'fanplanner-*.png'],
      manifest: {
        name: 'Fanplanner',
        short_name: 'Fanplanner',
        lang: 'id',
        description: 'Catat transaksi, kelola kantong, dan pantau target tabungan.',
        theme_color: '#f8f7f5',
        background_color: '#f8f7f5',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'fanplanner.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'fanplanner-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: 'fanplanner-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        importScripts: ["/notification-events.js"],
        // Precache the entry and its dependencies for the first offline restart.
        globPatterns: [
          'assets/**/*.{js,css,png,svg,woff2}',
          'index.html',
          'registerSW.js',
        ],
        cleanupOutdatedCaches: true,
        // Don't modify files during caching
        dontCacheBustURLsMatching: /\.\w{8}\./,
        runtimeCaching: [
          // Dedicated cache for local Tesseract engine files (runtime caching instead of precaching)
          {
            urlPattern: ({ sameOrigin, url }) =>
              sameOrigin && url.pathname.startsWith('/tesseract/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'tesseract-engine-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 90, // 90 days
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    open: true,
    strictPort: false,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    // Use esbuild with safer options to avoid "Not allowed nest placeholder" errors
    minify: 'esbuild',
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          const pkg = id.split('/node_modules/').pop()
          if (!pkg || pkg === id) return
          if (/^(vue|@vue|vue-router|pinia|vue-i18n|@intlify)\//.test(pkg)) return 'vue-vendor'
          if (pkg.startsWith('@fortawesome/')) return 'fontawesome'
        },
        // Use safer output format to avoid nested placeholder issues
        format: 'es',
        // Preserve original structure to avoid parsing errors
        compact: false,
      },
    },
  },
})
