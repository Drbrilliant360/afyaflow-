import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { count, start, type Harness } from './helpers.ts'

describe('authentication', () => {
  let t: Harness
  before(async () => { t = await start() })
  after(async () => { await t.close() })

  const phone = (n: number) => `+2557120000${String(n).padStart(2, '0')}`

  it('issues a six-digit code, stores only hashes, and never returns the code', async () => {
    const c = t.client()
    const r = await c.post('/auth/request-code', { method: 'phone', contact: '0712 000 001' })
    assert.equal(r.status, 200)
    assert.equal(r.body.devCode, undefined)
    assert.equal(r.body.sentTo, '+255 ••• ••• •01')
    const m = t.sent.at(-1)!
    assert.match(m.code, /^\d{6}$/)
    assert.equal(m.to, '+255712000001')
    const rows = (await t.db.query('select * from auth_codes')).rows
    assert.ok(rows.length >= 1)
    assert.ok(!JSON.stringify(rows).includes(m.code), 'code must not be stored in clear')
    assert.ok(!JSON.stringify(rows).includes('712000001'), 'contact must not be stored with the code')
  })

  it('returns the code only when AUTH_DEV_CODES is on', async () => {
    const dev = await start({ devCodes: true })
    try {
      const r = await dev.client().post('/auth/request-code', { method: 'email', contact: 'Dev@Example.org' })
      assert.equal(r.body.devCode, dev.sent.at(-1)!.code)
      assert.equal(dev.sent.at(-1)!.to, 'dev@example.org')
    } finally { await dev.close() }
  })

  it('verifies a correct code, creates a member account and sets an httpOnly session cookie', async () => {
    const c = t.client()
    await c.post('/auth/request-code', { method: 'phone', contact: phone(2) })
    const v = await c.call('POST', '/auth/verify-code', { method: 'phone', contact: phone(2), code: t.sent.at(-1)!.code })
    assert.equal(v.status, 200)
    assert.equal(v.body.created, true)
    const cookie = v.headers.get('set-cookie') ?? ''
    assert.match(cookie, /^afya_session=[A-Za-z0-9_-]{43};/)
    assert.match(cookie, /HttpOnly/)
    assert.match(cookie, /SameSite=Lax/)
    const me = await c.get<{ user: { id: string; role: string }; contact: string }>('/me')
    assert.equal(me.status, 200)
    assert.equal(me.body.user.role, 'member')
    assert.equal(me.body.contact, '+255 ••• ••• •02')
    // Only the hash of the token is stored.
    const token = c.cookie.split('=')[1]
    assert.equal(await count(t.db, 'sessions where token_hash = $1', [token]), 0)
    // Identity sits in its own table.
    assert.equal(await count(t.db, 'account_contacts where contact = $1', [phone(2)]), 1)
  })

  it('signs the same contact in to the same account the second time', async () => {
    const a = await t.signIn(phone(3))
    const b = await t.signIn(phone(3))
    const ida = (await a.get<{ user: { id: string } }>('/me')).body.user.id
    const idb = (await b.get<{ user: { id: string } }>('/me')).body.user.id
    assert.equal(ida, idb)
  })

  it('rejects a wrong code with code_incorrect and counts the attempt', async () => {
    const c = t.client()
    await c.post('/auth/request-code', { method: 'phone', contact: phone(4) })
    const good = t.sent.at(-1)!.code
    const bad = good === '000000' ? '000001' : '000000'
    const v = await c.post('/auth/verify-code', { method: 'phone', contact: phone(4), code: bad })
    assert.equal(v.status, 401)
    assert.equal(v.body.code, 'code_incorrect')
    assert.equal(c.cookie, '')
    assert.equal((await c.get('/me')).status, 401)
    assert.equal((await t.db.query('select attempts from auth_codes order by id desc limit 1')).rows[0].attempts, 1)
  })

  it('rejects an expired code with code_expired', async () => {
    const c = t.client()
    await c.post('/auth/request-code', { method: 'phone', contact: phone(5) })
    await t.db.query(`update auth_codes set expires_at = now() - interval '1 second' where id = (select max(id) from auth_codes)`)
    const v = await c.post('/auth/verify-code', { method: 'phone', contact: phone(5), code: t.sent.at(-1)!.code })
    assert.equal(v.status, 410)
    assert.equal(v.body.code, 'code_expired')
  })

  it('locks a code after five wrong attempts, even for the right code', async () => {
    const c = t.client()
    await c.post('/auth/request-code', { method: 'phone', contact: phone(6) })
    const good = t.sent.at(-1)!.code
    const bad = good === '111111' ? '222222' : '111111'
    for (let i = 0; i < 5; i++) assert.equal((await c.post('/auth/verify-code', { method: 'phone', contact: phone(6), code: bad })).body.code, 'code_incorrect')
    const v = await c.post('/auth/verify-code', { method: 'phone', contact: phone(6), code: good })
    assert.equal(v.status, 429)
    assert.equal(v.body.code, 'too_many_attempts')
    assert.equal((await c.get('/me')).status, 401)
  })

  it('refuses to reuse a code', async () => {
    const c = t.client()
    await c.post('/auth/request-code', { method: 'phone', contact: phone(7) })
    const code = t.sent.at(-1)!.code
    assert.equal((await c.post('/auth/verify-code', { method: 'phone', contact: phone(7), code })).status, 200)
    const again = await t.client().post('/auth/verify-code', { method: 'phone', contact: phone(7), code })
    assert.equal(again.status, 401)
    assert.equal(again.body.code, 'code_incorrect')
  })

  it('retires the earlier code when a new one is requested', async () => {
    const c = t.client()
    await c.post('/auth/request-code', { method: 'phone', contact: phone(8) })
    const first = t.sent.at(-1)!.code
    await c.post('/auth/request-code', { method: 'phone', contact: phone(8) })
    const second = t.sent.at(-1)!.code
    if (first !== second) assert.equal((await c.post('/auth/verify-code', { method: 'phone', contact: phone(8), code: first })).body.code, 'code_incorrect')
    assert.equal((await c.post('/auth/verify-code', { method: 'phone', contact: phone(8), code: second })).status, 200)
  })

  it('a code for one contact does not verify another', async () => {
    const c = t.client()
    await c.post('/auth/request-code', { method: 'phone', contact: phone(9) })
    const code = t.sent.at(-1)!.code
    await c.post('/auth/request-code', { method: 'phone', contact: phone(10) })
    const other = t.sent.at(-1)!.code
    if (code !== other) assert.equal((await c.post('/auth/verify-code', { method: 'phone', contact: phone(10), code })).status, 401)
  })

  it('rate-limits code requests per contact', async () => {
    const c = t.client()
    const send = () => c.post('/auth/request-code', { method: 'email', contact: 'limit@example.org' })
    for (let i = 0; i < t.config.rate.codeRequestPerContact.max; i++) assert.equal((await send()).status, 200)
    const r = await send()
    assert.equal(r.status, 429)
    assert.equal(r.body.code, 'rate_limited')
    assert.ok(Number(r.headers.get('retry-after')) > 0)
  })

  it('rate-limits code requests per IP', async () => {
    const tight = await start({ rate: { ...t.config.rate, codeRequestPerIp: { max: 2, windowMs: 60_000 } } })
    try {
      const c = tight.client()
      assert.equal((await c.post('/auth/request-code', { method: 'email', contact: 'a@example.org' })).status, 200)
      assert.equal((await c.post('/auth/request-code', { method: 'email', contact: 'b@example.org' })).status, 200)
      assert.equal((await c.post('/auth/request-code', { method: 'email', contact: 'c@example.org' })).status, 429)
    } finally { await tight.close() }
  })

  it('rejects malformed contacts and codes', async () => {
    const c = t.client()
    for (const body of [
      { method: 'phone', contact: '12345' }, { method: 'phone', contact: '+255112345678' }, { method: 'email', contact: 'not-an-email' },
      { method: 'fax', contact: '+255712000001' }, { contact: '+255712000001' }, { method: 'email', contact: 'a@b.c\u0000d' },
    ]) {
      const r = await c.post('/auth/request-code', body)
      assert.equal(r.status, 400, JSON.stringify(body))
      assert.ok(typeof r.body.error === 'string' && typeof r.body.code === 'string')
    }
    assert.equal((await c.post('/auth/verify-code', { method: 'phone', contact: phone(1), code: '12345' })).status, 400)
    assert.equal((await c.post('/auth/verify-code', { method: 'phone', contact: phone(1), code: 123456 })).status, 400)
  })

  it('logout revokes the session on the server', async () => {
    const c = await t.signIn(phone(11))
    const stolen = c.cookie
    assert.equal((await c.get('/me')).status, 200)
    const out = await c.post('/auth/logout')
    assert.equal(out.status, 204)
    assert.match(out.headers.get('set-cookie') ?? '', /Max-Age=0/)
    // The old token is dead even if someone kept a copy.
    const thief = t.client(); thief.cookie = stolen
    assert.equal((await thief.get('/me')).status, 401)
    assert.equal((await thief.get('/bootstrap')).status, 401)
  })

  it('rotates the session on sign-in: the earlier token stops working', async () => {
    const c = await t.signIn(phone(12))
    const old = c.cookie
    await c.post('/auth/request-code', { method: 'phone', contact: phone(12) })
    await c.post('/auth/verify-code', { method: 'phone', contact: phone(12), code: t.sent.at(-1)!.code })
    assert.notEqual(c.cookie, old)
    const stale = t.client(); stale.cookie = old
    assert.equal((await stale.get('/me')).status, 401)
    assert.equal((await c.get('/me')).status, 200)
  })

  it('an expired session is refused', async () => {
    const c = await t.signIn(phone(13))
    await t.db.query(`update sessions set expires_at = now() - interval '1 minute' where id = (select max(id) from sessions)`)
    assert.equal((await c.get('/me')).status, 401)
  })

  it('every data route needs a session', async () => {
    const c = t.client()
    for (const [m, p] of [['GET', '/bootstrap'], ['GET', '/me'], ['PATCH', '/today'], ['PUT', '/shopping'], ['GET', '/recovery'], ['GET', '/clinic/patients'], ['POST', '/account/delete'], ['GET', '/account/export']] as const) {
      const r = await c.call(m, p, m === 'GET' ? undefined : {})
      assert.equal(r.status, 401, `${m} ${p}`)
      assert.equal(r.body.code, 'unauthenticated')
    }
  })

  it('demo sign-in works only in demo mode', async () => {
    const c = await t.demo('neema')
    assert.equal((await c.get<{ user: { id: string; demo: boolean } }>('/me')).body.user.id, 'neema')
    const off = await start({ demoMode: false })
    try {
      assert.equal((await off.client().post('/auth/demo', { as: 'asha' })).status, 404)
    } finally { await off.close() }
  })

  it('demo accounts cannot be reached by code sign-in or deleted', async () => {
    assert.equal(await count(t.db, `account_contacts where account_id in ('asha','neema','demo-physio')`), 0)
    const c = await t.demo('asha')
    const r = await c.post('/account/delete', { confirm: 'DELETE' })
    assert.equal(r.status, 403)
    assert.equal(await count(t.db, `accounts where id = 'asha'`), 1)
  })
})
