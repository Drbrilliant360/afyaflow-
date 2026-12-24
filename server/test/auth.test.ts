import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import type { AddressInfo } from 'node:net'
import { createApp } from '../src/app.ts'
import { CURRENT, hashPassword, needsRehash, passwordProblem, verifyPassword } from '../src/services/password.ts'
import { Client, count, PASSWORD, start, type Harness } from './helpers.ts'

describe('authentication', () => {
  let t: Harness
  before(async () => { t = await start() })
  after(async () => { await t.close() })

  const phone = (n: number) => `+2557120000${String(n).padStart(2, '0')}`
  const stored = async (p: string) => (await t.db.query<{ password_hash: string | null; failed_attempts: number; locked_until: Date | null; verified_at: Date | null }>('select password_hash, failed_attempts, locked_until, verified_at from account_contacts where contact = $1', [p])).rows[0]

  it('registers a member, sets an httpOnly session cookie and stores only a scrypt hash', async () => {
    const c = t.client()
    const r = await c.call('POST', '/auth/register', { phone: '0712 000 001', password: PASSWORD, name: 'Amina' })
    assert.equal(r.status, 201)
    assert.equal(r.body.created, true)
    assert.equal(r.body.onboarded, false)
    assert.equal(r.body.onboardingStep, 1)
    assert.equal(r.body.contact, '+255 ••• ••• •01')
    assert.ok(!JSON.stringify(r.body).includes('712000001'), 'the full number is not echoed')
    const cookie = r.headers.get('set-cookie') ?? ''
    assert.match(cookie, /^afya_session=[A-Za-z0-9_-]{43};/)
    assert.match(cookie, /HttpOnly/)
    assert.match(cookie, /SameSite=Lax/)

    const me = await c.get<{ user: { id: string; role: string; displayName: string }; contact: string; hasPassword: boolean }>('/me')
    assert.equal(me.status, 200)
    assert.equal(me.body.user.role, 'member')
    assert.equal(me.body.user.displayName, 'Amina')
    assert.equal(me.body.contact, '+255 ••• ••• •01')
    assert.equal(me.body.hasPassword, true)

    // Only the hash of the token is stored.
    assert.equal(await count(t.db, 'sessions where token_hash = $1', [c.cookie.split('=')[1]]), 0)
    // Identity sits in its own table: normalised number, self-describing hash, nothing verified.
    const row = await stored(phone(1))
    assert.match(row.password_hash ?? '', /^scrypt\$32768\$8\$1\$[A-Za-z0-9+/]{22}==\$[A-Za-z0-9+/]{86}==$/)
    assert.equal(row.verified_at, null)
    assert.ok(!JSON.stringify((await t.db.query('select * from account_contacts')).rows).includes(PASSWORD))
  })

  it('logs in, answers /me, and logout revokes the session on the server', async () => {
    await t.signIn(phone(2))
    const c = t.client()
    const r = await c.post('/auth/login', { phone: '0712000002', password: PASSWORD })
    assert.equal(r.status, 200)
    assert.equal(r.body.created, false)
    assert.match(c.cookie, /^afya_session=/)
    assert.equal((await c.get('/me')).status, 200)
    const stolen = c.cookie
    const out = await c.post('/auth/logout')
    assert.equal(out.status, 204)
    assert.match(out.headers.get('set-cookie') ?? '', /Max-Age=0/)
    // The old token is dead even if someone kept a copy.
    const thief = t.client(); thief.cookie = stolen
    assert.equal((await thief.get('/me')).status, 401)
    assert.equal((await thief.get('/bootstrap')).status, 401)
  })

  it('the same number signs in to the same account each time', async () => {
    const a = await t.signIn(phone(3))
    const b = await t.signIn(phone(3))
    const ida = (await a.get<{ user: { id: string } }>('/me')).body.user.id
    const idb = (await b.get<{ user: { id: string } }>('/me')).body.user.id
    assert.equal(ida, idb)
  })

  it('a wrong password and an unknown number get the same 401, and take about as long', async () => {
    await t.signIn(phone(4))
    const c = t.client()
    await c.post('/auth/login', { phone: phone(40), password: 'warm-up-the-dummy-hash' })
    const timed = async (p: string) => { const s = performance.now(); const r = await c.post('/auth/login', { phone: p, password: 'not-the-password' }); return { r, ms: performance.now() - s } }
    const wrong = await timed(phone(4))
    const unknown = await timed(phone(41))
    assert.equal(wrong.r.status, 401)
    assert.equal(unknown.r.status, 401)
    assert.deepEqual(wrong.r.body, { error: 'The number or password is not correct.', code: 'invalid_credentials' })
    assert.deepEqual(unknown.r.body, wrong.r.body)
    assert.equal(c.cookie, '')
    // Both paths run one scrypt. A lookup alone would be a small fraction of the other.
    assert.ok(unknown.ms > wrong.ms * 0.4 && wrong.ms > unknown.ms * 0.4, `unknown ${unknown.ms.toFixed(0)} ms, wrong ${wrong.ms.toFixed(0)} ms`)
    assert.equal(await count(t.db, 'account_contacts where contact = $1', [phone(41)]), 0)
  })

  it('refuses a number that already has an account with 409 phone_taken, without touching it', async () => {
    const owner = await t.signIn(phone(5))
    const before = await stored(phone(5))
    const c = t.client()
    const r = await c.post('/auth/register', { phone: '+255 712 000 005', password: 'another-password' })
    assert.equal(r.status, 409)
    assert.equal(r.body.code, 'phone_taken')
    assert.equal(c.cookie, '')
    assert.equal((await stored(phone(5))).password_hash, before.password_hash)
    assert.equal((await owner.get('/me')).status, 200)
    assert.equal((await t.client().post('/auth/login', { phone: phone(5), password: 'another-password' })).status, 401)
  })

  it('rejects weak, over-long and phone-number passwords, and malformed input', async () => {
    const c = t.client()
    const p = phone(6)
    for (const password of ['short7!', '', 'password123', 'PASSWORD', '12345678', 'x'.repeat(129), p, '255712000006', '0712000006', '0712 000 006', '712000006']) {
      const r = await c.post('/auth/register', { phone: p, password })
      assert.equal(r.status, 400, password)
      assert.ok(r.body.code === 'weak_password' || (password === '' && r.body.code === 'validation_failed'), `${password}: ${String(r.body.code)}`)
    }
    assert.equal(await count(t.db, 'account_contacts where contact = $1', [p]), 0)
    for (const body of [{ phone: '12345', password: PASSWORD }, { phone: '+255112345678', password: PASSWORD }, { phone: 'someone@example.org', password: PASSWORD }, { password: PASSWORD }, { phone: p }, { phone: p, password: 12345678 }, { phone: p, password: 'abc\u0000defgh' }]) {
      for (const path of ['/auth/register', '/auth/login']) {
        const r = await c.post(path, body)
        assert.equal(r.status, 400, `${path} ${JSON.stringify(body)}`)
        assert.ok(typeof r.body.error === 'string' && typeof r.body.code === 'string')
      }
    }
    // No composition rules: length is enough, spaces and other scripts are fine, 128 characters fit.
    assert.equal(passwordProblem('correct horse battery', p), null)
    assert.equal(passwordProblem('nywila yangu ndefu', p), null)
    assert.equal(passwordProblem('🙂'.repeat(8), p), null)
    assert.equal(passwordProblem('x'.repeat(128), p), null)
    assert.equal(passwordProblem('x'.repeat(129), p), 'too_long')
    assert.equal(passwordProblem('1234567', p), 'too_short')
    assert.equal(passwordProblem('Tanzania', p), 'too_common')
    assert.equal(passwordProblem('+255 712 000 006', p), 'is_phone')
    assert.equal((await c.post('/auth/register', { phone: p, password: 'x'.repeat(128) })).status, 201)
    // Passwords are not trimmed: the spaces are part of it.
    const spaced = await t.signIn(phone(60), '  spaced out  ')
    assert.equal((await spaced.get('/me')).status, 200)
    assert.equal((await t.client().post('/auth/login', { phone: phone(60), password: 'spaced out' })).status, 401)
  })

  it('locks a number after five wrong passwords, survives a restart, and unlocks after 15 minutes', async () => {
    const p = phone(7)
    await t.signIn(p)
    const c = t.client()
    for (let i = 1; i <= 4; i++) {
      const r = await c.post('/auth/login', { phone: p, password: 'wrong-guess' })
      assert.deepEqual([r.status, r.body.code], [401, 'invalid_credentials'], `attempt ${i}`)
    }
    assert.equal((await stored(p)).failed_attempts, 4)
    const fifth = await c.post('/auth/login', { phone: p, password: 'wrong-guess' })
    assert.deepEqual([fifth.status, fifth.body.code], [429, 'too_many_attempts'])
    assert.equal(fifth.headers.get('retry-after'), '900')
    // The lock is a row in the database, not memory: a second server on the same database
    // (a restart, or another instance) has never seen this number and refuses it all the same.
    assert.ok((await stored(p)).locked_until)
    const second = createApp({ db: t.db, config: t.config, serveStatic: false }).listen(0, '127.0.0.1')
    await new Promise((r) => second.once('listening', r))
    try {
      const elsewhere = await new Client(`http://127.0.0.1:${(second.address() as AddressInfo).port}/api`).post('/auth/login', { phone: p, password: PASSWORD })
      assert.deepEqual([elsewhere.status, elsewhere.body.code], [429, 'too_many_attempts'])
    } finally { second.close(); second.closeAllConnections() }

    // Even the right password is refused while locked, and it does not sign in.
    const right = await c.post('/auth/login', { phone: p, password: PASSWORD })
    assert.deepEqual([right.status, right.body.code], [429, 'too_many_attempts'])
    assert.equal(c.cookie, '')
    t.advance(14 * 60_000)
    const still = await c.post('/auth/login', { phone: p, password: PASSWORD })
    assert.equal(still.status, 429)
    assert.ok(Number(still.headers.get('retry-after')) <= 60 && Number(still.headers.get('retry-after')) > 0)

    t.advance(61_000)
    const open = await c.post('/auth/login', { phone: p, password: PASSWORD })
    assert.equal(open.status, 200)
    const row = await stored(p)
    assert.deepEqual([row.failed_attempts, row.locked_until], [0, null])
  })

  it('a success resets the failure count, and an expired lock starts a fresh count', async () => {
    const p = phone(8)
    await t.signIn(p)
    const c = t.client()
    for (let i = 0; i < 2; i++) assert.equal((await c.post('/auth/login', { phone: p, password: 'wrong-guess' })).status, 401)
    assert.equal((await c.post('/auth/login', { phone: p, password: PASSWORD })).status, 200)
    assert.equal((await stored(p)).failed_attempts, 0)
    // Four more misses do not lock: the count started again.
    for (let i = 0; i < 4; i++) assert.equal((await c.post('/auth/login', { phone: p, password: 'wrong-guess' })).status, 401)
    assert.equal((await c.post('/auth/login', { phone: p, password: 'wrong-guess' })).status, 429)
    t.advance(15 * 60_000 + 1000)
    // One miss after the lock ran out is miss number one, not number six.
    const miss = await c.post('/auth/login', { phone: p, password: 'wrong-guess' })
    assert.equal(miss.status, 401)
    assert.deepEqual([(await stored(p)).failed_attempts, (await stored(p)).locked_until], [1, null])
  })

  it('rate-limits sign-in per number and per IP, and registration per IP', async () => {
    const tight = await start({ rate: { ...t.config.rate, loginPerPhone: { max: 3, windowMs: 60_000 } } })
    try {
      const c = tight.client()
      for (let i = 0; i < 3; i++) assert.equal((await c.post('/auth/login', { phone: phone(9), password: 'wrong-guess' })).status, 401)
      const r = await c.post('/auth/login', { phone: phone(9), password: 'wrong-guess' })
      assert.deepEqual([r.status, r.body.code], [429, 'rate_limited'])
      assert.ok(Number(r.headers.get('retry-after')) > 0)
      assert.equal((await c.post('/auth/login', { phone: phone(10), password: 'wrong-guess' })).status, 401, 'another number is not affected')
    } finally { await tight.close() }
    const perIp = await start({ rate: { ...t.config.rate, loginPerIp: { max: 2, windowMs: 60_000 }, registerPerIp: { max: 2, windowMs: 60_000 } } })
    try {
      const c = perIp.client()
      assert.equal((await c.post('/auth/login', { phone: phone(11), password: 'wrong-guess' })).status, 401)
      assert.equal((await c.post('/auth/login', { phone: phone(12), password: 'wrong-guess' })).status, 401)
      assert.equal((await c.post('/auth/login', { phone: phone(13), password: 'wrong-guess' })).status, 429)
      assert.equal((await perIp.client().post('/auth/register', { phone: phone(11), password: PASSWORD })).status, 201)
      assert.equal((await perIp.client().post('/auth/register', { phone: phone(11), password: PASSWORD })).status, 409)
      const third = await perIp.client().post('/auth/register', { phone: phone(12), password: PASSWORD })
      assert.deepEqual([third.status, third.body.code], [429, 'rate_limited'])
    } finally { await perIp.close() }
  })

  it('change-password needs the current password and ends the other sessions', async () => {
    const p = phone(14)
    const here = await t.signIn(p)
    const elsewhere = await t.signIn(p)
    const next = 'a-brand-new-password'

    assert.equal((await t.client().post('/auth/change-password', { currentPassword: PASSWORD, newPassword: next })).status, 401)
    const wrong = await here.post('/auth/change-password', { currentPassword: 'not-the-password', newPassword: next })
    assert.deepEqual([wrong.status, wrong.body.code], [403, 'wrong_password'])
    assert.equal((await here.post('/auth/change-password', { newPassword: next })).status, 400)
    for (const weak of ['short', 'password123', p, PASSWORD]) {
      const r = await here.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: weak })
      assert.deepEqual([r.status, r.body.code], [400, 'weak_password'], weak)
    }
    assert.equal((await elsewhere.get('/me')).status, 200, 'nothing changed yet')

    const ok = await here.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: next })
    assert.equal(ok.status, 200)
    assert.equal(ok.body.otherSessionsEnded, 1)
    assert.equal((await here.get('/me')).status, 200, 'this session stays')
    assert.equal((await elsewhere.get('/me')).status, 401, 'the other session is revoked')
    assert.equal((await t.client().post('/auth/login', { phone: p, password: PASSWORD })).status, 401)
    assert.equal((await t.client().post('/auth/login', { phone: p, password: next })).status, 200)
  })

  it('change-password is limited per account, so an open session cannot be used to guess', async () => {
    const c = await t.signIn(phone(15))
    for (let i = 0; i < t.config.rate.changePasswordPerAccount.max; i++) assert.equal((await c.post('/auth/change-password', { currentPassword: 'guess-number-' + i, newPassword: 'whatever-next-1' })).status, 403)
    const r = await c.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: 'whatever-next-1' })
    assert.deepEqual([r.status, r.body.code], [429, 'rate_limited'])
  })

  it('an account from before passwords cannot log in; its open session may set a first password', async () => {
    const p = phone(16)
    await t.db.query(`insert into accounts (id, display_name) values ('old-otp', 'Old')`)
    await t.db.query(`insert into account_contacts (account_id, contact, verified_at) values ('old-otp', $1, now())`, [p])
    await t.db.query(`insert into consents (account_id) values ('old-otp')`)
    await t.db.query(`insert into onboarding (account_id) values ('old-otp')`)
    for (const password of [PASSWORD, '', 'null']) {
      const r = await t.client().post('/auth/login', { phone: p, password })
      assert.ok(r.status === 401 || (password === '' && r.status === 400))
    }
    // Knowing the number is not enough to take the account over.
    assert.equal((await t.client().post('/auth/register', { phone: p, password: PASSWORD })).status, 409)

    await t.db.query(`insert into sessions (token_hash, account_id, expires_at) values (encode(sha256('${'b'.repeat(43)}'::bytea), 'hex'), 'old-otp', now() + interval '1 hour')`)
    const c = t.client(); c.cookie = `afya_session=${'b'.repeat(43)}`
    assert.equal((await c.get<{ hasPassword: boolean }>('/me')).body.hasPassword, false)
    assert.equal((await c.post('/auth/change-password', { newPassword: PASSWORD })).status, 200)
    assert.equal((await t.client().post('/auth/login', { phone: p, password: PASSWORD })).status, 200)
  })

  it('hash format: self-describing, salted per user, verified in constant time, upgraded on login', async () => {
    const a = await hashPassword(PASSWORD), b = await hashPassword(PASSWORD)
    assert.notEqual(a, b, 'a fresh salt every time')
    const [scheme, N, r, p, salt, key] = a.split('$')
    assert.deepEqual([scheme, N, r, p], ['scrypt', String(CURRENT.N), '8', '1'])
    assert.ok(CURRENT.N >= 2 ** 15)
    assert.equal(Buffer.from(salt, 'base64').length, 16)
    assert.equal(Buffer.from(key, 'base64').length, 64)
    assert.equal(await verifyPassword(PASSWORD, a), true)
    assert.equal(await verifyPassword(PASSWORD + ' ', a), false)
    for (const junk of ['', 'scrypt$', 'bcrypt$1$2$3$4$5', 'scrypt$3$8$1$AAAA$AAAA', `scrypt$${2 ** 30}$8$1$${salt}$${key}`]) assert.equal(await verifyPassword(PASSWORD, junk), false, junk)
    assert.equal(needsRehash(a), false)

    // A hash made with weaker settings still verifies, and is replaced at the next sign-in.
    const weak = await hashPassword(PASSWORD, { N: 2 ** 12, r: 8, p: 1 })
    assert.match(weak, /^scrypt\$4096\$8\$1\$/)
    assert.equal(needsRehash(weak), true)
    const number = phone(17)
    await t.signIn(number)
    await t.db.query('update account_contacts set password_hash = $2 where contact = $1', [number, weak])
    assert.equal((await t.client().post('/auth/login', { phone: number, password: 'wrong-guess' })).status, 401)
    assert.equal((await stored(number)).password_hash, weak, 'a failed sign-in does not rewrite the hash')
    assert.equal((await t.client().post('/auth/login', { phone: number, password: PASSWORD })).status, 200)
    const upgraded = (await stored(number)).password_hash ?? ''
    assert.match(upgraded, /^scrypt\$32768\$8\$1\$/)
    assert.equal(await verifyPassword(PASSWORD, upgraded), true)
    assert.equal((await t.client().post('/auth/login', { phone: number, password: PASSWORD })).status, 200)
    assert.equal((await stored(number)).password_hash, upgraded, 'a current hash is left alone')
  })

  it('never writes a password or a full phone number to the log', async () => {
    const lines: string[] = []
    const real = { log: console.log, warn: console.warn, error: console.error }
    console.log = console.warn = console.error = (...parts: unknown[]) => { lines.push(parts.map(String).join(' ')) }
    const p = phone(21), secret = 'a-very-secret-phrase', next = 'another-secret-phrase'
    try {
      const c = t.client()
      assert.equal((await c.post('/auth/register', { phone: p, password: secret })).status, 201)
      assert.equal((await t.client().post('/auth/register', { phone: p, password: secret })).status, 409)
      assert.equal((await t.client().post('/auth/login', { phone: p, password: secret + 'x' })).status, 401)
      assert.equal((await t.client().post('/auth/login', { phone: p, password: secret })).status, 200)
      assert.equal((await c.post('/auth/change-password', { currentPassword: secret + 'x', newPassword: next })).status, 403)
      assert.equal((await c.post('/auth/change-password', { currentPassword: secret, newPassword: next })).status, 200)
      assert.equal((await t.client().call('POST', '/auth/login', `{"phone":"${p}","password":"${secret}"`)).status, 400, 'broken JSON')
      // A failure inside the server is logged, and still says nothing about who or what was sent.
      await t.db.query('alter table account_contacts rename column failed_attempts to failed_attempts_gone')
      try {
        assert.equal((await t.client().post('/auth/login', { phone: p, password: next })).status, 500)
      } finally { await t.db.query('alter table account_contacts rename column failed_attempts_gone to failed_attempts') }
    } finally { Object.assign(console, real) }
    const out = lines.join('\n')
    assert.ok(lines.length > 0, 'the server error was logged')
    for (const hidden of [secret, next, p, p.slice(1), p.slice(4)]) assert.ok(!out.includes(hidden), `the log must not contain ${hidden}`)
  })

  it('rotates the session on sign-in: the earlier token stops working', async () => {
    const c = await t.signIn(phone(18))
    const old = c.cookie
    assert.equal((await c.post('/auth/login', { phone: phone(18), password: PASSWORD })).status, 200)
    assert.notEqual(c.cookie, old)
    const stale = t.client(); stale.cookie = old
    assert.equal((await stale.get('/me')).status, 401)
    assert.equal((await c.get('/me')).status, 200)
  })

  it('a clinician signs in the same way and gets the shorter session', async () => {
    const p = phone(22)
    const member = await t.client().call('POST', '/auth/register', { phone: p, password: PASSWORD })
    assert.match(member.headers.get('set-cookie') ?? '', /Max-Age=2592000/, 'a member: 30 days')
    // Registration only makes members; an administrator promotes the account in the database.
    assert.equal(member.body.user && (member.body.user as { role: string }).role, 'member')
    await t.db.query(`update accounts set role = 'clinician' where id = (select account_id from account_contacts where contact = $1)`, [p])
    const c = t.client()
    const r = await c.call<{ user: { role: string } }>('POST', '/auth/login', { phone: p, password: PASSWORD })
    assert.equal(r.status, 200)
    assert.equal(r.body.user.role, 'clinician')
    assert.match(r.headers.get('set-cookie') ?? '', /Max-Age=43200/, 'a clinician: 12 hours')
    assert.equal((await c.get<{ user: { role: string } }>('/me')).body.user.role, 'clinician')
  })

  it('an expired session is refused', async () => {
    const c = await t.signIn(phone(19))
    await t.db.query(`update sessions set expires_at = now() - interval '1 minute' where id = (select max(id) from sessions)`)
    assert.equal((await c.get('/me')).status, 401)
  })

  it('every data route needs a session', async () => {
    const c = t.client()
    for (const [m, p] of [['GET', '/bootstrap'], ['GET', '/me'], ['PATCH', '/today'], ['PUT', '/shopping'], ['GET', '/recovery'], ['GET', '/clinic/patients'], ['POST', '/account/delete'], ['GET', '/account/export'], ['POST', '/auth/change-password']] as const) {
      const r = await c.call(m, p, m === 'GET' ? undefined : {})
      assert.equal(r.status, 401, `${m} ${p}`)
      assert.equal(r.body.code, 'unauthenticated')
    }
  })

  it('the one-time-code endpoints and tables are gone', async () => {
    const signedIn = await t.signIn(phone(20))
    for (const c of [t.client(), signedIn]) {
      for (const [path, body] of [['/auth/request-code', { method: 'phone', contact: phone(20) }], ['/auth/request-code', { method: 'email', contact: 'a@example.org' }], ['/auth/verify-code', { method: 'phone', contact: phone(20), code: '123456' }]] as const) {
        const r = await c.post(path, body)
        assert.deepEqual([r.status, r.body], [404, { error: 'Not found.', code: 'not_found' }], path)
      }
    }
    assert.equal(await count(t.db, `information_schema.tables where table_name = 'auth_codes'`), 0)
    assert.equal(await count(t.db, `information_schema.columns where table_name = 'account_contacts' and column_name = 'kind'`), 0)
    const config = (await t.client().get('/auth/config')).body
    assert.deepEqual(config, { demoMode: true, signIn: 'phone_password', passwordMin: 8, passwordMax: 128 })
  })

  it('demo sign-in works only in demo mode', async () => {
    const c = await t.demo('neema')
    assert.equal((await c.get<{ user: { id: string; demo: boolean } }>('/me')).body.user.id, 'neema')
    const off = await start({ demoMode: false })
    try {
      assert.equal((await off.client().post('/auth/demo', { as: 'asha' })).status, 404)
      assert.equal((await off.client().get('/auth/config')).body.demoMode, false)
    } finally { await off.close() }
  })

  it('demo accounts have no number or password, cannot change one, and cannot be deleted', async () => {
    assert.equal(await count(t.db, `account_contacts where account_id in ('asha','neema','demo-physio')`), 0)
    const c = await t.demo('asha')
    assert.equal((await c.get<{ hasPassword: boolean }>('/me')).body.hasPassword, false)
    const change = await c.post('/auth/change-password', { newPassword: PASSWORD })
    assert.deepEqual([change.status, change.body.code], [403, 'no_password'])
    const r = await c.post('/account/delete', { confirm: 'DELETE' })
    assert.equal(r.status, 403)
    assert.equal(await count(t.db, `accounts where id = 'asha'`), 1)
  })
})
