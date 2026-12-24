import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './', // funciona em qualquer endereço, inclusive usuario.github.io/sistema-oculos/
  define: { __VERSAO__: JSON.stringify(new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })) },
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // registrado em src/versao.tsx
      // O banco (Postgres embutido) também fica guardado, para abrir sem internet.
      workbox: { skipWaiting: true, clientsClaim: true, importScripts: ['atualizar.js'], globPatterns: ['**/*.{js,css,html,svg,png,wasm,data}'], maximumFileSizeToCacheInBytes: 30_000_000 },
      manifest: {
        name: 'Óculos: vendas e estoque',
        short_name: 'Óculos',
        lang: 'pt-BR',
        display: 'standalone',
        background_color: '#eaf6fb',
        theme_color: '#cdebfa',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
