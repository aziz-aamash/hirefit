import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite'

// In development, serve /api/* with the same code Vercel runs.
// REPLAY_FILE replays captured live answers (used for recording demos without network access).
function devApi(): Plugin {
  return {
    name: 'dev-api',
    configureServer(server: ViteDevServer) {
      Object.assign(process.env, loadEnv('development', process.cwd(), ''))
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/') || req.method !== 'POST') return next()
        const chunks: Buffer[] = []
        for await (const c of req) chunks.push(c as Buffer)
        const body = JSON.parse(Buffer.concat(chunks).toString() || '{}')
        const isMarket = req.url.startsWith('/api/market')
        res.setHeader('Content-Type', 'application/json')
        try {
          let result: unknown
          if (process.env.REPLAY_FILE) {
            const fs = await import('node:fs')
            const cap = JSON.parse(fs.readFileSync(process.env.REPLAY_FILE, 'utf8'))
            await new Promise((r) => setTimeout(r, isMarket ? 2500 : 6000))
            result = isMarket ? cap.market : cap.analysis
          } else if (isMarket) {
            result = await (await server.ssrLoadModule('/api/_lib/market.ts')).getMarket(body)
          } else {
            result = await (await server.ssrLoadModule('/api/_lib/analyze.ts')).analyzeCv(body)
          }
          res.end(JSON.stringify(result))
        } catch (e: any) {
          res.statusCode = e?.status || 500
          res.end(JSON.stringify({ error: e?.message || 'Something went wrong' }))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), devApi()],
})
