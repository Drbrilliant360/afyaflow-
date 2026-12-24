/** Express glue: async handlers, security headers, CSRF check, rate limiting, error shape. */
import type { NextFunction, Request, RequestHandler, Response } from 'express'
import type { Config, RateRule } from '../config.ts'
import { ApiError, forbidden, tooMany } from './errors.ts'
import { RateLimiter } from './rateLimit.ts'

export type Handler = (req: Request, res: Response) => Promise<void>
export const h = (fn: Handler): RequestHandler => (req, res, next) => { fn(req, res).catch(next) }

/** Route params are strings in practice; this keeps the type honest. */
export const param = (req: Request, name: string): unknown => req.params[name]

export const clientIp = (req: Request) => req.ip ?? req.socket.remoteAddress ?? 'unknown'

export function securityHeaders(config: Config): RequestHandler {
  // Receipt photos go from the browser straight to object storage, so its origin is the one extra place the app may connect to.
  let storageOrigin = ''
  try { if (config.storage) storageOrigin = ` ${new URL(config.storage.endpoint).origin}` } catch { /* not a URL: nothing to allow */ }
  const appCsp = `default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self'${storageOrigin}; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`
  return (req, res, next) => {
    const isApi = req.path.startsWith('/api')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    // The microphone is for voice notes in Ask, on this site's own pages only.
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(), payment=()')
    res.setHeader('Content-Security-Policy', isApi ? "default-src 'none'; frame-ancestors 'none'" : appCsp)
    if (config.env === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    if (isApi) res.setHeader('Cache-Control', 'no-store')
    next()
  }
}

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * CSRF defence for cookie sessions: a state-changing request must be JSON
 * (which a cross-site form cannot send) and, when the browser says where it
 * came from, must come from this site.
 */
export function csrfGuard(config: Config): RequestHandler {
  return (req, _res, next) => {
    if (SAFE.has(req.method)) { next(); return }
    const type = req.headers['content-type'] ?? ''
    const hasBody = Number(req.headers['content-length'] ?? 0) > 0 || req.headers['transfer-encoding'] !== undefined
    if ((hasBody || req.method !== 'DELETE') && !/^application\/json\b/i.test(type)) {
      next(new ApiError(415, 'unsupported_media_type', 'Send JSON with Content-Type: application/json.')); return
    }
    const origin = req.headers.origin
    if (origin) {
      const own = `${req.protocol}://${req.headers.host ?? ''}`
      const hostOnly = origin.replace(/^https?:\/\//, '')
      // The Vite dev proxy rewrites Host, so loopback origins are accepted outside production.
      const devLoopback = config.env !== 'production' && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(hostOnly)
      if (origin !== own && hostOnly !== req.headers.host && !devLoopback && !config.allowedOrigins.includes(origin)) { next(forbidden('bad_origin', 'This request came from another site.')); return }
    } else {
      const site = req.headers['sec-fetch-site']
      if (typeof site === 'string' && site !== 'same-origin' && site !== 'none') { next(forbidden('bad_origin', 'This request came from another site.')); return }
    }
    next()
  }
}

export function limiter(rule: RateRule) {
  const l = new RateLimiter(rule)
  return (key: string, code = 'rate_limited', message?: string) => {
    const r = l.take(key)
    if (!r.ok) throw tooMany(r.retryAfterSeconds, code, message)
  }
}

export function rateLimitAll(rule: RateRule): RequestHandler {
  const take = limiter(rule)
  return (req, _res, next) => { try { take(clientIp(req)); next() } catch (e) { next(e) } }
}

interface BodyParserError { type?: string; status?: number }

/** Last middleware: every failure leaves as `{ error, code }`, never a stack trace. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ApiError) {
    for (const [k, v] of Object.entries(err.headers)) res.setHeader(k, v)
    res.status(err.status).json({ error: err.message, code: err.code })
    return
  }
  const e = err as BodyParserError
  if (e?.type === 'entity.too.large') { res.status(413).json({ error: 'Request is too large.', code: 'payload_too_large' }); return }
  if (e?.type === 'entity.parse.failed' || e?.type === 'charset.unsupported' || e?.type === 'encoding.unsupported') { res.status(400).json({ error: 'Request body is not valid JSON.', code: 'invalid_json' }); return }
  console.error(err instanceof Error ? err.stack ?? err.message : err)
  res.status(500).json({ error: 'Something went wrong on our side.', code: 'server_error' })
}
