import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

function suggestApi(): Plugin {
  return {
    name: 'suggest-api',
    configureServer(server) {
      server.middlewares.use('/api/suggest', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end('POST only')
          return
        }
        const chunks: Buffer[] = []
        req.on('data', (chunk) => chunks.push(chunk as Buffer))
        req.on('end', () => {
          res.setHeader('content-type', 'application/json')
          res.end(
            JSON.stringify({
              note: 'Rule layout: keep walls inside the setback box, put living to the south, and leave a clear door path.',
            }),
          )
        })
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), suggestApi()],
})
