/** Builds the Express app. No listening and no globals, so tests can make their own. */
import express, { type Express } from 'express'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Config } from './config.ts'
import type { Db } from './db/pool.ts'
import { ApiError, notFound } from './lib/errors.ts'
import { findSession, readCookie, user, type SessionUser } from './services/auth.ts'
import { csrfGuard, errorHandler, h, rateLimitAll, securityHeaders } from './lib/http.ts'
import type { Notifier } from './services/notify.ts'
import { authRoutes, meRoute } from './routes/auth.ts'
import { memberRoutes } from './routes/member.ts'
import { foodRoutes } from './routes/food.ts'
import { scheduleRoutes } from './routes/schedule.ts'
import { careRoutes } from './routes/care.ts'
import { privacyRoutes } from './routes/privacy.ts'
import { clinicRoutes } from './routes/clinic.ts'
import { uploadRoutes } from './routes/uploads.ts'
import { createObjectStore, type ObjectStore } from './services/storage.ts'

export interface AppDeps {
  db: Db | null; config: Config; notifier: Notifier; serveStatic?: boolean
  /** Defaults to Neon Object Storage from `config.storage`. Null: the upload routes answer 503. Tests pass a fake. */
  store?: ObjectStore | null
}

export function createApp({ db, config, notifier, serveStatic = true, ...deps }: AppDeps): Express {
  const store = deps.store === undefined ? createObjectStore(config.storage) : deps.store
  const app = express()
  app.disable('x-powered-by')
  if (config.trustProxy !== false) app.set('trust proxy', config.trustProxy)
  app.use(securityHeaders(config))

  const api = express.Router()
  api.use(rateLimitAll(config.rate.api))
  api.use(csrfGuard(config))
  api.use(express.json({ limit: config.bodyLimit, strict: true }))

  if (!db) {
    // No database: the web app runs on the data saved in the browser.
    api.use((_req, _res, next) => { next(new ApiError(503, 'database_not_configured', 'Database not configured.')) })
  } else {
    api.get('/health', h(async (_req, res) => { await db.query('select 1'); res.json({ ok: true }) }))
    api.use('/auth', authRoutes(db, config, notifier))

    // Everything below needs a session. The account comes from the cookie and nowhere else.
    api.use((req, res, next) => {
      findSession(db, readCookie(req, config.cookieName)).then((session) => {
        if (session) (res.locals as { user?: SessionUser }).user = session
        user(res) // throws 401 when there is no valid session
        next()
      }).catch(next)
    })
    api.use(meRoute(db))
    api.use(memberRoutes(db))
    api.use(foodRoutes(db))
    api.use(scheduleRoutes(db))
    api.use(careRoutes(db))
    api.use(privacyRoutes(db, config, store))
    api.use(uploadRoutes(db, config, store))
    api.use('/clinic', clinicRoutes(db))
  }
  api.use((_req, _res, next) => { next(notFound()) })
  app.use('/api', api)

  // In production the same process serves the built web app.
  const dist = fileURLToPath(new URL('../../dist', import.meta.url))
  if (serveStatic && existsSync(dist)) {
    app.use(express.static(dist))
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(`${dist}/index.html`))
  }

  app.use(errorHandler)
  return app
}
