/**
 * Sign-in primitives: phone normalisation, session tokens and the cookie that
 * carries them. Password hashing is in password.ts. No route logic here.
 */
import { createHash, randomBytes } from 'node:crypto'
import type { Request, Response } from 'express'
import type { Config } from '../config.ts'
import { one, type Queryable } from '../db/pool.ts'
import { badRequest, forbidden, unauthenticated } from '../lib/errors.ts'

export type Role = 'member' | 'clinician'
export interface SessionUser {
  id: string
  role: Role
  displayName: string
  lang: 'en' | 'sw'
  demo: boolean
  sessionId: string
}

/**
 * Tanzanian mobile numbers in any common spelling become +255XXXXXXXXX;
 * other countries need the full +country form. Returns E.164.
 */
export function normalisePhone(raw: string): string {
  const invalid = () => badRequest('Enter a valid mobile number.', 'invalid_phone')
  const compact = raw.trim().replace(/[\s().-]/g, '')
  if (!/^\+?\d{7,15}$/.test(compact)) throw invalid()
  let e164: string
  if (compact.startsWith('+')) e164 = compact
  else if (compact.startsWith('255') && compact.length === 12) e164 = `+${compact}`
  else if (compact.startsWith('0') && compact.length === 10) e164 = `+255${compact.slice(1)}`
  else if (compact.length === 9) e164 = `+255${compact}`
  else throw invalid()
  const ok = e164.startsWith('+255') ? /^\+255[67]\d{8}$/.test(e164) : /^\+[1-9]\d{7,14}$/.test(e164)
  if (!ok) throw invalid()
  return e164
}

/** Shows enough of a number to recognise it, never all of it. */
export const maskPhone = (e164: string) => `${e164.slice(0, 4)} ••• ••• •${e164.slice(-2)}`

/** Rate-limit key for a number, so the limiter's memory holds no phone numbers. */
export const phoneKey = (e164: string) => createHash('sha256').update(`phone:${e164}`).digest('hex')

/** 256 random bits. Only the SHA-256 is stored, so a database leak yields no usable token. */
export const newSessionToken = () => randomBytes(32).toString('base64url')
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')
export const newAccountId = () => `u_${randomBytes(10).toString('hex')}`

// ---- cookie ---------------------------------------------------------------
export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie
  if (!header) return undefined
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim()
  }
  return undefined
}

function cookie(config: Config, value: string, maxAgeSeconds: number): string {
  return `${config.cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${config.secureCookies ? '; Secure' : ''}`
}
export const setSessionCookie = (res: Response, config: Config, token: string, ttlMs: number) => { res.setHeader('Set-Cookie', cookie(config, token, Math.floor(ttlMs / 1000))) }
export const clearSessionCookie = (res: Response, config: Config) => { res.setHeader('Set-Cookie', cookie(config, '', 0)) }

// ---- sessions -------------------------------------------------------------
interface SessionRow { session_id: string; id: string; role: Role; display_name: string; lang: 'en' | 'sw'; is_demo: boolean }

const TOKEN = /^[A-Za-z0-9_-]{43}$/

export async function findSession(db: Queryable, token: string | undefined): Promise<SessionUser | null> {
  if (!token || !TOKEN.test(token)) return null
  const row = await one<SessionRow>(db,
    `select s.id::text as session_id, a.id, a.role, a.display_name, a.lang, a.is_demo
     from sessions s join accounts a on a.id = s.account_id
     where s.token_hash = $1 and s.revoked_at is null and s.expires_at > now()`, [tokenHash(token)])
  return row ? { id: row.id, role: row.role, displayName: row.display_name, lang: row.lang, demo: row.is_demo, sessionId: row.session_id } : null
}

/** Starts a session and revokes the one the browser presented, if any (rotation on sign-in). */
export async function startSession(db: Queryable, config: Config, req: Request, res: Response, account: { id: string; role: Role }): Promise<void> {
  const old = readCookie(req, config.cookieName)
  if (old && TOKEN.test(old)) await db.query('update sessions set revoked_at = now() where token_hash = $1 and revoked_at is null', [tokenHash(old)])
  const token = newSessionToken()
  const ttl = account.role === 'clinician' ? config.clinicianSessionTtlMs : config.sessionTtlMs
  await db.query(`insert into sessions (token_hash, account_id, expires_at) values ($1, $2, now() + ($3 || ' milliseconds')::interval)`, [tokenHash(token), account.id, String(ttl)])
  setSessionCookie(res, config, token, ttl)
}

export async function revokeSession(db: Queryable, token: string | undefined): Promise<void> {
  if (token && TOKEN.test(token)) await db.query('update sessions set revoked_at = now() where token_hash = $1 and revoked_at is null', [tokenHash(token)])
}

// ---- per-request ----------------------------------------------------------
/** The signed-in account. Every route takes identity from here, never from the request body. */
export function user(res: Response): SessionUser {
  const u = (res.locals as { user?: SessionUser }).user
  if (!u) throw unauthenticated()
  return u
}

export function requireRole(res: Response, role: Role): SessionUser {
  const u = user(res)
  if (u.role !== role) throw forbidden('wrong_role', role === 'clinician' ? 'This area is for clinic staff.' : 'This area is for members.')
  return u
}
