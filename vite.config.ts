import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Nunca cachear respostas da API (dados sensíveis): só o shell do app.
      workbox: { globPatterns: ['**/*.{js,css,html,woff2}'], navigateFallbackDenylist: [/^\/rest/, /^\/auth/, /^\/api/, /^\/google-callback/] },
      manifest: {
        name: 'Yasmim Daina · Psicologia', short_name: 'Yasmim Daina', lang: 'pt-BR',
        theme_color: '#38241d', background_color: '#f8f2e8', display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' },
        ],
      },
    }),
  ],
})
