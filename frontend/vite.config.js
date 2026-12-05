import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

const apiTarget = process.env.VITE_API_TARGET || 'http://localhost:8000'

export default defineConfig({
  plugins: [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      // 아이콘 원본(logo.png 1.5MB, svg 0.8MB)까지 미리 받으면 첫 방문 때 수 MB를 함께 내려받으므로 코드만 캐시한다
      workbox: {
        globPatterns: ['**/*.{js,css,ico}'],
        // 화면 HTML은 미리 저장하지 않고 매번 서버에서 받는다(네트워크가 끊겼을 때만 마지막 화면을 쓴다).
        // 그래야 새 배포와 공지가 캐시와 상관없이 바로 보인다.
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: { cacheName: 'pages' },
          },
        ],
      },
      includeAssets: ['favicon.ico'],
      manifest: {
        name: '한입 모임',
        short_name: '한입 모임',
        description: '같은 관심사를 가진 사람들과의 오프라인 모임을 관리하세요.',
        theme_color: '#3b82f6',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  server: {
    port: 7173,
    // 채팅 첨부는 Django가 /media/로 서빙하므로 함께 넘긴다
    proxy: {
      '/api': { target: apiTarget, changeOrigin: true },
      '/media': { target: apiTarget, changeOrigin: true },
    },
  },
  build: {
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
      },
    },
  },
})
