import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      // Dos apps: la de la dueña (raíz) y la de las clientas (club/).
      input: {
        main: resolve(__dirname, 'index.html'),
        club: resolve(__dirname, 'club/index.html'),
        portafolio: resolve(__dirname, 'portafolio/index.html'),
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      includeAssets: ['favicon.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: "Brava e' Bella Nail's Studio",
        short_name: "Brava e' Bella",
        description: 'Citas, portafolio y finanzas del estudio',
        lang: 'es',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#FBF3F1',
        theme_color: '#FBF3F1',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,webp,woff2}'],
        // El Club de las clientas tiene su propio service worker.
        globIgnores: ['club/**', 'portafolio/**'],
        navigateFallbackDenylist: [/\/club\//, /\/portafolio\//],
      },
    }),
  ],
})
