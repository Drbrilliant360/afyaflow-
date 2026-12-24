/** Passwordless sign-in: one-time code to a phone or email, then a cookie session. */
import { Router } from 'express'
import type { Config } from '../config.ts'
import { one, tx, type Db } from '../db/pool.ts'
import { ApiError, notFound, tooMany } from '../lib/errors.ts'
import { clearSessionCookie, codeHash, contactHash, newAccountId, newCode, normaliseContact, readCookie, revokeSession, sameHash, startSession, user, type Role } from '../services/auth.ts'
import { clientIp, h, limiter } from '../lib/http.ts'
import { maskContact, type Notifier } from '../services/notify.ts'
import { object, oneOf, optional, parse, str } from '../lib/validate.ts'

const contactBody = { method: oneOf(['phone', 'email']), contact: str({ min: 3, max: 254 }) }
const requestSchema = object({ ...contactBody, lang: optional(oneOf(['en', 'sw'])) })
const verifySchema = object({ ...contactBody, code: str({ max: 6, pattern: /^\d{6}$/ }), lang: optional(oneOf(['en', 'sw'])) })
const demoSchema = object({ as: oneOf(['asha', 'neema', 'clinician']) })
const DEMO_ACCOUNTS = { asha: 'asha', neema: 'neema', clinician: 'demo-physio' } as const

type Verdict =
  | { ok: true; account: { id: string; role: Role }; created: boolean }
  | { ok: false; error: ApiError }

const incorrect = () => new ApiError(401, 'code_incorrect', 'That code is not correct.')

export function authRoutes(db: Db, config: Config, notifier: Notifier): Router {
  const r = Router()
  const perContact = limiter(config.rate.codeRequestPerContact)
  const perIp = limiter(config.rate.codeRequestPerIp)
  const verifyPerContact = limiter(config.rate.verifyPerContact)
  const verifyPerIp = limiter(config.rate.verifyPerIp)
  const demoPerIp = limiter(config.rate.demoPerIp)

  r.post('/request-code', h(async (req, res) => {
    const body = parse(requestSchema, req.body)
    const contact = normaliseContact(body.method, body.contact)
    const hashed = contactHash(config, contact)
    perIp(clientIp(req))
    perContact(hashed, 'rate_limited', 'Too many codes requested for this contact. Try again later.')
    // Without a provider nothing would reach the person: say so instead of pretending.
    if (!notifier.delivers && config.env === 'production') throw new ApiError(503, 'delivery_not_configured', 'Sign-in codes cannot be sent yet.')

    const code = newCode()
    await tx(db, async (c) => {
      // A new code retires every earlier one for this contact.
      await c.query('update auth_codes set consumed_at = now() where contact_hash = $1 and consumed_at is null', [hashed])
      await c.query(`insert into auth_codes (contact_hash, code_hash, expires_at) values ($1, $2, now() + ($3 || ' milliseconds')::interval)`, [hashed, codeHash(config, hashed, code), String(config.codeTtlMs)])
      await c.query(`delete from auth_codes where created_at < now() - interval '1 day'`)
      await c.query(`delete from sessions where expires_at < now() - interval '7 days'`)
    })
    try {
      await notifier.send({ channel: contact.kind === 'phone' ? 'sms' : 'email', to: contact.value, code, lang: body.lang ?? 'en', expiresInMinutes: Math.round(config.codeTtlMs / 60_000) })
    } catch (e) {
      await db.query('update auth_codes set consumed_at = now() where contact_hash = $1 and consumed_at is null', [hashed])
      console.error('Code delivery failed:', e instanceof Error ? e.message : 'unknown error')
      throw new ApiError(502, 'delivery_failed', 'We could not send the code. Try again.')
    }
    // The same answer whether or not an account exists for this contact.
    res.json({ ok: true, sentTo: maskContact(contact.value), expiresInSeconds: Math.round(config.codeTtlMs / 1000), ...(config.devCodes ? { devCode: code } : {}) })
  }))

  r.post('/verify-code', h(async (req, res) => {
    const body = parse(verifySchema, req.body)
    const contact = normaliseContact(body.method, body.contact)
    const hashed = contactHash(config, contact)
    verifyPerIp(clientIp(req))
    verifyPerContact(hashed)

    // The attempt counter must be saved even when the code is wrong, so the
    // transaction returns a verdict and the error is thrown after commit.
    const verdict = await tx<Verdict>(db, async (c) => {
      const row = await one<{ id: string; code_hash: string; attempts: number; expired: boolean }>(c,
        `select id::text, code_hash, attempts, expires_at <= now() as expired from auth_codes
         where contact_hash = $1 and consumed_at is null order by created_at desc, id desc limit 1 for update`, [hashed])
      if (!row) return { ok: false, error: incorrect() }
      if (row.attempts >= config.maxCodeAttempts) return { ok: false, error: tooMany(60, 'too_many_attempts', 'Too many incorrect attempts. Send a new code.') }
      if (row.expired) return { ok: false, error: new ApiError(410, 'code_expired', 'That code has expired. Send a new code.') }
      if (!sameHash(row.code_hash, codeHash(config, hashed, body.code))) {
        await c.query('update auth_codes set attempts = attempts + 1 where id = $1', [row.id])
        return { ok: false, error: incorrect() }
      }
      await c.query('update auth_codes set consumed_at = now() where id = $1', [row.id])

      const existing = await one<{ id: string; role: Role }>(c, 'select a.id, a.role from account_contacts k join accounts a on a.id = k.account_id where k.contact = $1', [contact.value])
      if (existing) {
        await c.query('update account_contacts set verified_at = now() where account_id = $1', [existing.id])
        await startSession(c, config, req, res, existing)
        return { ok: true, account: existing, created: false }
      }
      // New accounts are always members. Clinician access is granted by an administrator in the database.
      const account = { id: newAccountId(), role: 'member' as const }
      await c.query(`insert into accounts (id, display_name, lang, role) values ($1, '', $2, 'member')`, [account.id, body.lang ?? 'en'])
      await c.query('insert into account_contacts (account_id, kind, contact) values ($1, $2, $3)', [account.id, contact.kind, contact.value])
      await c.query('insert into consents (account_id) values ($1)', [account.id])
      await c.query('insert into onboarding (account_id) values ($1)', [account.id])
      await startSession(c, config, req, res, account)
      return { ok: true, account, created: true }
    })
    if (!verdict.ok) { res.removeHeader('Set-Cookie'); throw verdict.error }
    const ob = await one<{ onboarded: boolean; step: number }>(db, 'select onboarded, step from onboarding where account_id = $1', [verdict.account.id])
    res.json({ ok: true, created: verdict.created, user: { id: verdict.account.id, role: verdict.account.role }, onboarded: ob?.onboarded ?? false, onboardingStep: ob?.step ?? 1, contact: maskContact(contact.value) })
  }))

  r.post('/logout', h(async (req, res) => {
    await revokeSession(db, readCookie(req, config.cookieName))
    clearSessionCookie(res, config)
    res.status(204).end()
  }))

  /** Opens one of the fictional seed accounts. Exists only when DEMO_MODE=true. */
  r.post('/demo', h(async (req, res) => {
    if (!config.demoMode) throw notFound()
    demoPerIp(clientIp(req))
    const body = parse(demoSchema, req.body)
    const account = await one<{ id: string; role: Role; display_name: string }>(db, 'select id, role, display_name from accounts where id = $1 and is_demo', [DEMO_ACCOUNTS[body.as]])
    if (!account) throw new ApiError(503, 'demo_not_seeded', 'Demo records are not seeded. Run npm run db:seed.')
    await startSession(db, config, req, res, account)
    res.json({ ok: true, user: { id: account.id, role: account.role, displayName: account.display_name, demo: true } })
  }))

  r.get('/config', h(async (_req, res) => { res.json({ demoMode: config.demoMode, devCodes: config.devCodes }) }))

  return r
}

/** GET /api/me */
export function meRoute(db: Db): Router {
  const r = Router()
  r.get('/me', h(async (_req, res) => {
    const u = user(res)
    const k = await one<{ contact: string }>(db, 'select contact from account_contacts where account_id = $1', [u.id])
    res.json({ user: { id: u.id, role: u.role, displayName: u.displayName, lang: u.lang, demo: u.demo }, contact: k ? maskContact(k.contact) : '' })
  }))
  return r
}

