import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // どのフォルダに置いても動くよう、相対パスで読み込む。
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // 登録と更新の知らせは src/update.ts で行う。
      workbox: { globPatterns: ['**/*.{js,css,html,png}'], skipWaiting: true, clientsClaim: true },
      manifest: {
        name: 'はなこよみ',
        short_name: 'はなこよみ',
        description: '花粉とつらさ、その日のコーデを残す日記',
        lang: 'ja',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        background_color: '#eef3f7',
        theme_color: '#eef3f7',
        icons: [
          { src: 'icons/Icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/Icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/Icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/Icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['test/setup.ts'],
  },
});
