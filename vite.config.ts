import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Linkmisr Safety — Inspections & PPE Store',
        short_name: 'Linkmisr',
        description: 'Periodic safety equipment inspections and PPE store management',
        lang: 'en',
        dir: 'ltr',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        background_color: '#f8fafc',
        theme_color: '#153d7a',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // network is always available (per spec) — cache only the app shell
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // the Excel writer is fetched the first time someone exports, not on install
        globIgnores: ['**/exceljs*.js'],
        navigateFallback: '/index.html',
        runtimeCaching: [],
      },
    }),
  ],
  server: {
    host: true,
  },
})
