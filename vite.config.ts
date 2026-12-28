import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Nunca cachear respostas da API (dados sensíveis): só o shell do app.
      workbox: { navigateFallbackDenylist: [/^\/rest/, /^\/auth/] },
      manifest: {
        name: 'Clínica', short_name: 'Clínica', lang: 'pt-BR',
        theme_color: '#7b4f2c', background_color: '#f6f0e8', display: 'standalone',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
    }),
  ],
})
