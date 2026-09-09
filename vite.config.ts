import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
// api/ 內外一律使用明確的 .ts 副檔名：Vite 未來的 native config loader 要求如此，
// Vercel 打包 function 時用的 esbuild 也能正確解析明確路徑，兩邊都不會有警告。
import { API_ROUTES } from './api/_routes.ts'
import { jsonError, writeApiResult, type ServerEnv } from './api/_serverless.ts'

/**
 * 本機開發用的 /api/* 中介層。
 * `vite dev` 不會執行 Vercel 的 serverless function，因此這裡直接掛上同一份 handler 邏輯，
 * 讓 `npm run dev` 不需要另外安裝/啟動 `vercel dev` 就能完整運作（KISS，見 README「本機開發」段落）。
 *
 * 路由取自 api/_routes.ts，因此未來新增伺服器端路由（例如 v2 的 /api/chat）
 * 只要在那張表加一行，不需要修改這個檔案（OCP）。
 *
 * 重點：金鑰是在 Node 端（vite 的開發伺服器程序）讀取的，不會進入前端 bundle，
 * 行為與正式環境的 serverless function 一致。
 */
function wearcastApiPlugin(mode: string): Plugin {
  // 第三個參數傳空字串＝載入所有環境變數（含沒有 VITE_ 前綴的伺服器端金鑰）
  const env = loadEnv(mode, process.cwd(), '') as ServerEnv

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const path = req.url?.split('?')[0]
    const handler = path ? API_ROUTES[path] : undefined
    if (!req.url || !handler) {
      next()
      return
    }

    handler(req.url, { ...env, ...process.env })
      .then((result) => writeApiResult(res, { ...result, cacheControl: 'no-store' }))
      .catch(() => writeApiResult(res, jsonError(500, 'internal_error', '本機 API 代理發生未預期的錯誤')))
  }

  return {
    name: 'wearcast-api',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    wearcastApiPlugin(mode),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Deliberately OFF in development. With the dev service worker enabled, workbox precaches
      // index.html and keeps serving the stale copy after you edit it - changing the page title and
      // seeing the old one persist is the usual symptom, and it wastes a lot of debugging time.
      // To exercise real PWA behaviour (install prompt, add to home screen, offline), build and run
      // `npm run preview`, which registers the production service worker.
      devOptions: { enabled: false },
      // /api/* 是動態資料，不可被 service worker 的 SPA fallback 攔截成 index.html
      workbox: { navigateFallbackDenylist: [/^\/api\//] },
      includeAssets: ['favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: 'WearCast - Weather, translated into what to wear',
        short_name: 'WearCast',
        description: 'Forecasts for your saved cities, and outfit advice generated from the actual conditions.',
        theme_color: '#0b6fce',
        background_color: '#eef3fb',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
}))
