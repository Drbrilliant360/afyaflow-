/**
 * Sign-in with a phone number and a password, then a cookie session.
 * Nothing here proves that a person owns the number they type: there is no SMS
 * or email channel. For the same reason there is no self-service password reset.
 */
import { Router } from 'express'
import type { Config } from '../config.ts'
import { one, tx, type Db } from '../db/pool.ts'
import { ApiError, badRequest, conflict, forbidden, notFound, tooMany, unauthenticated } from '../lib/errors.ts'
import { clearSessionCookie, findSession, maskPhone, newAccountId, normalisePhone, phoneKey, readCookie, revokeSession, startSession, user, type Role } from '../services/auth.ts'
import { burnPasswordCheck, hashPassword, needsRehash, PASSWORD_MAX, PASSWORD_MIN, passwordProblem, verifyPassword, type PasswordProblem } from '../services/password.ts'
import { clientIp, h, limiter } from '../lib/http.ts'
import { object, oneOf, optional, parse, str } from '../lib/validate.ts'

// Passwords are taken exactly as typed: no trimming. The length rule proper (counted in characters) is in passwordProblem.
const password = () => str({ min: 1, max: 1024, trim: false })
const phone = () => str({ min: 3, max: 32 })
const registerSchema = object({ phone: phone(), password: password(), name: optional(str({ max: 80 })), lang: optional(oneOf(['en', 'sw'])) })
const loginSchema = object({ phone: phone(), password: password() })
const changeSchema = object({ currentPassword: optional(password()), newPassword: password() })
const demoSchema = object({ as: oneOf(['asha', 'neema', 'clinician']) })
const DEMO_ACCOUNTS = { asha: 'asha', neema: 'neema', clinician: 'demo-physio' } as const

const WEAK: Record<PasswordProblem, string> = {
  too_short: `Use at least ${PASSWORD_MIN} characters.`,
  too_long: `Use at most ${PASSWORD_MAX} characters.`,
  is_phone: 'Do not use your phone number as your password.',
  too_common: 'That password is too common. Choose another.',
}
function checkPolicy(pw: string, phoneE164: string): void {
  const problem = passwordProblem(pw, phoneE164)
  if (problem) throw badRequest(WEAK[problem], 'weak_password')
}

/** One answer for a wrong password, an unknown number and an account with no password. */
const invalidCredentials = () => new ApiError(401, 'invalid_credentials', 'The number or password is not correct.')
const locked = (seconds: number) => tooMany(seconds, 'too_many_attempts', 'Too many incorrect attempts. Try again later.')
const phoneTaken = () => conflict('phone_taken', 'An account already uses this number. Sign in instead.')

type Account = { id: string; role: Role }
type Verdict =
  | { ok: true; account: Account }
  /** `burn`: there was no hash to check, so the time of one check is still to be spent, after the transaction has let go of its connection. */
  | { ok: false; error: ApiError; burn?: true }

const sessionBody = async (db: Db, account: Account, created: boolean, phoneE164: string) => {
  const ob = await one<{ onboarded: boolean; step: number }>(db, 'select onboarded, step from onboarding where account_id = $1', [account.id])
  return { ok: true, created, user: { id: account.id, role: account.role }, onboarded: ob?.onboarded ?? false, onboardingStep: ob?.step ?? 1, contact: maskPhone(phoneE164) }
}

export function authRoutes(db: Db, config: Config, now: () => number = Date.now): Router {
  const r = Router()
  const loginPerIp = limiter(config.rate.loginPerIp)
  const loginPerPhone = limiter(config.rate.loginPerPhone)
  const registerPerIp = limiter(config.rate.registerPerIp)
  const registerPerPhone = limiter(config.rate.registerPerPhone)
  const changePerAccount = limiter(config.rate.changePasswordPerAccount)
  const demoPerIp = limiter(config.rate.demoPerIp)

  /**
   * Creates a member account. A number that already has an account answers 409:
   * with no way to message the number that cannot be hidden, so it is rate-limited per IP instead.
   * A taken number is never handed over, even when its account has no password yet.
   */
  r.post('/register', h(async (req, res) => {
    const body = parse(registerSchema, req.body)
    const e164 = normalisePhone(body.phone)
    // A refused number or password reveals nothing and costs nothing, so it does not use up attempts.
    checkPolicy(body.password, e164)
    registerPerIp(clientIp(req))
    registerPerPhone(phoneKey(e164))
    if (await one(db, 'select 1 from account_contacts where contact = $1', [e164])) throw phoneTaken()
    const hash = await hashPassword(body.password)

    // New accounts are always members. Clinician access is granted by an administrator in the database.
    const account: Account = { id: newAccountId(), role: 'member' }
    try {
      await tx(db, async (c) => {
        await c.query(`insert into accounts (id, display_name, lang, role) values ($1, $2, $3, 'member')`, [account.id, body.name ?? '', body.lang ?? 'en'])
        // verified_at stays empty: nobody has shown that they hold this number.
        await c.query('insert into account_contacts (account_id, contact, verified_at, password_hash, password_changed_at) values ($1, $2, null, $3, $4)', [account.id, e164, hash, new Date(now())])
        await c.query('insert into consents (account_id) values ($1)', [account.id])
        await c.query('insert into onboarding (account_id) values ($1)', [account.id])
        await startSession(c, config, req, res, account)
      })
    } catch (e) {
      res.removeHeader('Set-Cookie')
      // Two registrations for one number at the same moment: the unique index lets one through.
      if ((e as { code?: string }).code === '23505') throw phoneTaken()
      throw e
    }
    res.status(201).json(await sessionBody(db, account, true, e164))
  }))

  r.post('/login', h(async (req, res) => {
    const body = parse(loginSchema, req.body)
    const e164 = normalisePhone(body.phone)
    loginPerIp(clientIp(req))
    loginPerPhone(phoneKey(e164))

    // The failure counter must be saved even when the password is wrong, so the
    // transaction returns a verdict and the error is thrown after commit. The row
    // lock makes parallel guesses for one number take turns.
    const verdict = await tx<Verdict>(db, async (c) => {
      const row = await one<{ id: string; role: Role; password_hash: string | null; failed_attempts: number; locked_until: Date | null }>(c,
        `select a.id, a.role, k.password_hash, k.failed_attempts, k.locked_until
         from account_contacts k join accounts a on a.id = k.account_id where k.contact = $1 for update of k`, [e164])
      const t = now()
      if (row?.locked_until && row.locked_until.getTime() > t) return { ok: false, error: locked((row.locked_until.getTime() - t) / 1000) }
      if (!row || !row.password_hash) return { ok: false, error: invalidCredentials(), burn: true }
      if (!(await verifyPassword(body.password, row.password_hash))) {
        // A lock that has run out starts a fresh count.
        const failures = (row.locked_until ? 0 : row.failed_attempts) + 1
        const lockedUntil = failures >= config.maxLoginFailures ? new Date(t + config.lockoutMs) : null
        await c.query('update account_contacts set failed_attempts = $2, locked_until = $3 where account_id = $1', [row.id, failures, lockedUntil])
        return { ok: false, error: lockedUntil ? locked(config.lockoutMs / 1000) : invalidCredentials() }
      }
      // Hashes made with weaker settings are upgraded while the password is in hand.
      const upgraded = needsRehash(row.password_hash) ? await hashPassword(body.password) : row.password_hash
      await c.query('update account_contacts set failed_attempts = 0, locked_until = null, password_hash = $2 where account_id = $1', [row.id, upgraded])
      await c.query(`delete from sessions where expires_at < now() - interval '7 days'`)
      await startSession(c, config, req, res, row)
      return { ok: true, account: { id: row.id, role: row.role } }
    }).catch((e: unknown) => { res.removeHeader('Set-Cookie'); throw e })
    if (!verdict.ok) {
      if (verdict.burn) await burnPasswordCheck(body.password)
      throw verdict.error
    }
    res.json(await sessionBody(db, verdict.account, false, e164))
  }))

  r.post('/logout', h(async (req, res) => {
    await revokeSession(db, readCookie(req, config.cookieName))
    clearSessionCookie(res, config)
    res.status(204).end()
  }))

  /**
   * Changes the password of the signed-in account and ends its other sessions.
   * Needs the current password. An account from before passwords existed has none:
   * its open session is the only proof there is, so it may set a first one.
   */
  r.post('/change-password', h(async (req, res) => {
    const u = await findSession(db, readCookie(req, config.cookieName))
    if (!u) throw unauthenticated()
    const body = parse(changeSchema, req.body)
    const row = await one<{ contact: string; password_hash: string | null }>(db, 'select contact, password_hash from account_contacts where account_id = $1', [u.id])
    if (u.demo || !row) throw forbidden('no_password', 'This account does not sign in with a password.')
    changePerAccount(u.id)
    if (row.password_hash) {
      if (body.currentPassword === undefined) throw badRequest('currentPassword is required')
      if (!(await verifyPassword(body.currentPassword, row.password_hash))) throw forbidden('wrong_password', 'The current password is not correct.')
      if (body.currentPassword.normalize('NFKC') === body.newPassword.normalize('NFKC')) throw badRequest('Choose a password different from the current one.', 'weak_password')
    }
    checkPolicy(body.newPassword, row.contact)
    const hash = await hashPassword(body.newPassword)
    const ended = await tx(db, async (c) => {
      await c.query('update account_contacts set password_hash = $2, password_changed_at = $3, failed_attempts = 0, locked_until = null where account_id = $1', [u.id, hash, new Date(now())])
      return (await c.query('update sessions set revoked_at = now() where account_id = $1 and id <> $2 and revoked_at is null', [u.id, u.sessionId])).rowCount ?? 0
    })
    res.json({ ok: true, otherSessionsEnded: ended })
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

  r.get('/config', h(async (_req, res) => { res.json({ demoMode: config.demoMode, signIn: 'phone_password', passwordMin: PASSWORD_MIN, passwordMax: PASSWORD_MAX }) }))

  // Anything else under /auth does not exist (the retired one-time-code routes included).
  r.use((_req, _res, next) => { next(notFound()) })

  return r
}

/** GET /api/me */
export function meRoute(db: Db): Router {
  const r = Router()
  r.get('/me', h(async (_req, res) => {
    const u = user(res)
    const k = await one<{ contact: string; has_password: boolean }>(db, 'select contact, password_hash is not null as has_password from account_contacts where account_id = $1', [u.id])
    res.json({ user: { id: u.id, role: u.role, displayName: u.displayName, lang: u.lang, demo: u.demo }, contact: k ? maskPhone(k.contact) : '', hasPassword: k?.has_password ?? false })
  }))
  return r
}
