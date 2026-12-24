/**
 * AfyaFlow API · Express on Neon Postgres.
 * Routes live in server/src/routes; server/src/app.ts wires them together.
 */
import { createApp } from './app.ts'
import { loadConfig } from './config.ts'
import { pool } from './db/pool.ts'
import { createNotifier } from './services/notify.ts'

const config = loadConfig()
const app = createApp({ db: pool, config, notifier: createNotifier(config) })

const server = app.listen(config.port, () => {
  console.log(`AfyaFlow API on http://localhost:${config.port}${pool ? '' : ' (no DATABASE_URL: answering 503, web app uses local data)'}`)
  if (pool && config.demoMode) console.log('DEMO_MODE is on: POST /api/auth/demo opens the fictional accounts.')
})
// Slow or stalled clients must not hold connections open for ever.
server.requestTimeout = 30_000
server.headersTimeout = 15_000

let closing = false
function shutdown(signal: string) {
  if (closing) return
  closing = true
  console.log(`${signal} received: finishing open requests.`)
  const force = setTimeout(() => { console.error('Shutdown timed out.'); process.exit(1) }, 10_000)
  force.unref()
  server.close(() => {
    void (pool ? pool.end() : Promise.resolve()).finally(() => process.exit(0))
  })
  server.closeIdleConnections()
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
