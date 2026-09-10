import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
// Explicit .ts extensions everywhere, inside api/ and out: Vite's forthcoming native config loader
// requires them, and the esbuild pass Vercel uses to bundle functions resolves explicit paths
// correctly. Neither side warns.
import { API_BODY_ROUTES, API_ROUTES } from './api/_routes.ts'
import { jsonError, writeApiResult, type ServerEnv } from './api/_serverless.ts'

/**
 * The local /api/* middleware.
 * `vite dev` does not run Vercel serverless functions, so this mounts the very same handlers, which
 * is what makes `npm run dev` fully functional without installing or running `vercel dev`
 * (KISS - see the local development section of the README).
 *
 * The routes come from api/_routes.ts, so adding a server route later (the v2 /api/chat, say) means
 * one line in that table and no change to this file (OCP).
 *
 * The important part: the key is read in Node - the dev server process - and never enters the
 * client bundle, matching how the production serverless function behaves.
 */
function wearcastApiPlugin(mode: string): Plugin {
  // An empty third argument loads every variable, including the unprefixed server-side keys
  const env = loadEnv(mode, process.cwd(), '') as ServerEnv

  const serverEnv = () => ({ ...env, ...process.env }) as ServerEnv

  const fail = (res: Parameters<typeof writeApiResult>[0]) =>
    writeApiResult(res, jsonError(500, 'internal_error', 'The local API proxy hit an unexpected error'))

  /**
   * Read and parse a JSON request body.
   *
   * Vercel does this for us in production, so the dev middleware has to do the same or a POST route
   * would behave differently in the two environments - exactly the kind of gap that only shows up
   * after deployment.
   */
  const readJsonBody = (req: Connect.IncomingMessage): Promise<unknown> =>
    new Promise((resolve) => {
      let raw = ''
      req.on('data', (chunk) => {
        raw += chunk
        // Bound the read so a malformed or hostile request cannot exhaust memory
        if (raw.length > 100_000) raw = raw.slice(0, 100_000)
      })
      req.on('end', () => {
        try {
          resolve(raw ? JSON.parse(raw) : {})
        } catch {
          resolve({})
        }
      })
      req.on('error', () => resolve({}))
    })

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const path = req.url?.split('?')[0]
    if (!req.url || !path) {
      next()
      return
    }

    const urlHandler = API_ROUTES[path]
    if (urlHandler) {
      urlHandler(req.url, serverEnv())
        .then((result) => writeApiResult(res, { ...result, cacheControl: 'no-store' }))
        .catch(() => fail(res))
      return
    }

    const bodyHandler = API_BODY_ROUTES[path]
    if (bodyHandler) {
      if (req.method !== 'POST') {
        writeApiResult(res, jsonError(405, 'method_not_allowed', 'Only POST requests are accepted'))
        return
      }
      readJsonBody(req)
        .then((body) =>
          bodyHandler(
            { body, headers: req.headers as Record<string, string | string[] | undefined> },
            serverEnv(),
          ),
        )
        .then((result) => writeApiResult(res, { ...result, cacheControl: 'no-store' }))
        .catch(() => fail(res))
      return
    }

    next()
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
      // /api/* is dynamic data and must not be swallowed by the service worker's SPA fallback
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
