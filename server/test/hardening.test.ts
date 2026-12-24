import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import pg from 'pg'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createApp } from '../src/app.ts'
import { loadConfig } from '../src/config.ts'
import { migrate, seed } from '../src/db/migrate.ts'
import { normalisePhone } from '../src/services/auth.ts'
import { RateLimiter } from '../src/lib/rateLimit.ts'
import { Client, count, createTestDb, start, type Harness } from './helpers.ts'

describe('validation and hardening', () => {
  let t: Harness, c: Client
  before(async () => { t = await start(); c = await t.signIn('+255712222001') })
  after(async () => { await t.close() })

  it('rejects bad input on every kind of field with { error, code }', async () => {
    const today = { routineId: 'morning-mobility', start: '06:30', minutes: 15, place: 'Home', status: 'upnext', minutesDone: 0, feedback: null, checkIn: null }
    const act = { title: 'Walk', date: '2026-12-26', slot: 'Evening', time: '18:00', kind: 'move' }
    const bad: [string, string, unknown][] = [
      ['PATCH', '/today', { ...today, minutes: 500 }],
      ['PATCH', '/today', { ...today, minutes: '15' }],
      ['PATCH', '/today', { ...today, start: '25:00' }],
      ['PATCH', '/today', { ...today, place: 'Moon' }],
      ['PATCH', '/today', { ...today, checkIn: 'great' }],
      ['PATCH', '/today', []],
      ['PATCH', '/profile', { lang: 'fr' }],
      ['PATCH', '/profile', {}],
      ['PATCH', '/preferences', { reducedMotion: 'yes' }],
      ['PATCH', '/preferences', { quietFrom: '9pm' }],
      ['PATCH', '/onboarding', { step: 0 }],
      ['PATCH', '/onboarding', { answers: { a: { b: { c: { d: { e: { f: 1 } } } } } } }],
      ['PATCH', '/onboarding', { answers: { blob: 'x'.repeat(20_000) } }],
      ['PATCH', '/consents', { research: 1 }],
      ['PUT', '/sharing', { recipient: 'Somebody else', fields: [], reviewDate: null, active: true }],
      ['PUT', '/sharing', { recipient: 'Demo clinic', fields: ['a', 'a'], reviewDate: null, active: true }],
      ['PATCH', '/budget', { amount: -1, people: 1, meal: 'Dinner', period: 'Per meal' }],
      ['PATCH', '/budget', { amount: 1.5, people: 1, meal: 'Dinner', period: 'Per meal' }],
      ['PATCH', '/budget', { amount: 100, people: 0, meal: 'Dinner', period: 'Per meal' }],
      ['PATCH', '/budget', { amount: 100, people: 1, meal: 'Dinner', period: 'Per year' }],
      ['PUT', '/pantry', { items: 'Rice' }],
      ['PUT', '/pantry', { items: Array.from({ length: 101 }, (_, i) => `item ${i}`) }],
      ['PUT', '/shopping', { items: [{ id: 'a b', name: 'Rice', qty: '', group: 'Pantry', estimate: null, actual: null, bought: false, haveIt: false }] }],
      ['PUT', '/shopping', { items: [{ id: 'a', name: '', qty: '', group: 'Pantry', estimate: null, actual: null, bought: false, haveIt: false }] }],
      ['PUT', '/shopping', { items: [{ id: 'a', name: 'Rice', qty: '', group: 'Sweets', estimate: null, actual: null, bought: false, haveIt: false }] }],
      ['PUT', '/shopping', { items: [1, 2].map(() => ({ id: 'dup', name: 'Rice', qty: '', group: 'Pantry', estimate: null, actual: null, bought: false, haveIt: false })) }],
      ['PUT', '/meal-plan', { recipeId: 'r', receiptTotal: -5, ingredients: [] }],
      ['POST', '/price-reports', { area: 'Kariakoo', observedOn: '2026-02-30', quantity: '1', price: 500, source: 'stall' }],
      ['POST', '/price-reports', { area: '', observedOn: '2026-12-20', quantity: '1', price: 500, source: 'stall' }],
      ['POST', '/price-reports', { area: 'Kariakoo', observedOn: '2026-12-20', quantity: '1', price: '500', source: 'stall' }],
      ['POST', '/activities', { ...act }],
      ['POST', '/activities', { ...act, id: 'ok', date: '26/12/2026' }],
      ['POST', '/activities', { ...act, id: 'ok', kind: 'party' }],
      ['POST', '/activities', { ...act, id: 'ok', title: 'x'.repeat(121) }],
      ['PUT', '/activities/bad%20id', act],
      ['PATCH', '/activities/x', { status: 'cancelled' }],
      ['POST', '/reminders', { id: 'r', kind: 'workout', label: 'L', time: '06:20', days: ['Funday'], on: true }],
      ['POST', '/reminders', { id: 'r', kind: 'nap', label: 'L', time: '06:20', days: [], on: true }],
      ['PUT', '/saved', { ids: ['<script>'] }],
      ['POST', '/chat/messages', { id: 'm', from: 'system', text: 'hi' }],
      ['POST', '/chat/messages', { id: 'm', from: 'user', text: '' }],
      ['POST', '/chat/messages', { id: 'm', from: 'afya', text: 'hi', actions: [{ label: 'Go', to: 'https://evil.example' }] }],
      ['POST', '/chat/messages', { id: 'm', from: 'afya', text: 'hi', actions: [{ label: 'Go', to: '//evil.example' }] }],
      ['POST', '/chat/messages', { id: 'm', from: 'user', text: 'nul\u0000byte' }],
      ['POST', '/reviews', { id: 'r', activity: '', changed: 'x', noticed: '', note: '' }],
      ['POST', '/data-requests', { kind: 'export' }],
      ['POST', '/data-requests', { kind: 'correction' }],
      ['POST', '/sessions', { routineId: 'x', minutesDone: 9999 }],
      ['PATCH', '/progress', { week: ['done'] }],
      ['PATCH', '/progress', { streakWeeks: -1 }],
    ]
    for (const [m, p, body] of bad) {
      const r = await c.call(m, p, body)
      assert.equal(r.status, 400, `${m} ${p} ${JSON.stringify(body).slice(0, 80)} -> ${JSON.stringify(r.body)}`)
      assert.deepEqual(Object.keys(r.body).sort(), ['code', 'error'])
    }
    // Nothing above reached the database.
    for (const table of ['today_sessions', 'budgets', 'pantry_items', 'shopping_items', 'meal_plans', 'price_reports', 'activities', 'reminders', 'saved_items', 'chat_messages', 'data_requests', 'session_logs', 'progress_state'])
      assert.equal(await count(t.db, `${table} where account_id <> all(array['asha','neema','demo-physio'])`), 0, table)
  })

  it('SQL in a value is stored as text, never run', async () => {
    const title = `x'); drop table activities; --`
    assert.equal((await c.put('/activities/inj', { title, date: '2026-12-26', slot: 'Evening', time: '', kind: 'rest' })).status, 204)
    assert.equal((await t.db.query(`select title from activities where id = 'inj'`)).rows[0].title, title)
    await c.del('/activities/inj')
  })

  it('refuses state-changing requests from another origin or without JSON', async () => {
    const cross = await c.call('PATCH', '/profile', { lang: 'sw' }, { Origin: 'https://evil.example' })
    assert.equal(cross.status, 403)
    assert.equal(cross.body.code, 'bad_origin')
    const site = await c.call('PATCH', '/profile', { lang: 'sw' }, { 'Sec-Fetch-Site': 'cross-site' })
    assert.equal(site.status, 403)
    const form = await c.call('POST', '/auth/logout', 'a=b', { 'Content-Type': 'application/x-www-form-urlencoded' })
    assert.equal(form.status, 415)
    assert.equal(form.body.code, 'unsupported_media_type')
    const text = await c.call('PATCH', '/profile', JSON.stringify({ lang: 'sw' }), { 'Content-Type': 'text/plain' })
    assert.equal(text.status, 415)
    assert.equal((await c.get('/me')).status, 200, 'session untouched')
    assert.equal((await t.db.query(`select a.lang from accounts a join account_contacts k on k.account_id = a.id where k.contact = '+255712222001'`)).rows[0].lang, 'en')
    // Same-origin and listed origins pass.
    const port = new URL(c.base).host
    assert.equal((await c.call('PATCH', '/profile', { lang: 'sw' }, { Origin: `http://${port}` })).status, 204)
  })

  it('limits body size, rejects broken JSON and unknown routes, and never leaks a stack', async () => {
    const big = await c.put('/pantry', { items: ['x'.repeat(60)], pad: 'y'.repeat(150_000) })
    assert.equal(big.status, 413)
    assert.equal(big.body.code, 'payload_too_large')
    const broken = await c.call('PATCH', '/profile', '{"lang":')
    assert.equal(broken.status, 400)
    assert.equal(broken.body.code, 'invalid_json')
    const missing = await c.get('/nope')
    assert.equal(missing.status, 404)
    assert.deepEqual(missing.body, { error: 'Not found.', code: 'not_found' })
    for (const r of [big, broken, missing]) assert.ok(!JSON.stringify(r.body).includes(' at '), 'no stack trace')
  })

  it('sets security headers and no-store on API answers', async () => {
    const r = await c.get('/health')
    assert.deepEqual(r.body, { ok: true })
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(r.headers.get('x-frame-options'), 'DENY')
    assert.equal(r.headers.get('cache-control'), 'no-store')
    assert.match(r.headers.get('content-security-policy') ?? '', /default-src 'none'/)
    assert.equal(r.headers.get('x-powered-by'), null)
  })

  it('answers 503 with a code when no database is configured', async () => {
    const config = loadConfig({ NODE_ENV: 'test' })
    const app = createApp({ db: null, config, serveStatic: false })
    const server = app.listen(0, '127.0.0.1')
    await new Promise((r) => server.once('listening', r))
    try {
      const addr = server.address()
      const res = await fetch(`http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}/api/bootstrap`)
      assert.equal(res.status, 503)
      assert.deepEqual(await res.json(), { error: 'Database not configured.', code: 'database_not_configured' })
    } finally { server.close() }
  })

  it('production config needs no auth secret, keeps demo mode off by default and uses Secure cookies', () => {
    const p = loadConfig({ NODE_ENV: 'production', AUTH_DEV_CODES: 'true', NOTIFY_PROVIDER: 'webhook' })
    assert.equal(p.demoMode, false)
    assert.equal(p.secureCookies, true)
    assert.equal(p.maxLoginFailures, 5)
    assert.equal(p.lockoutMs, 15 * 60_000)
    for (const gone of ['authSecret', 'devCodes', 'notify', 'codeTtlMs']) assert.ok(!(gone in p), gone)
  })

  it('normalises phone numbers', () => {
    for (const raw of ['0712 345 678', '712345678', '+255 712 345 678', '255712345678', '(0712) 345-678']) assert.equal(normalisePhone(raw), '+255712345678', raw)
    assert.equal(normalisePhone('+254 712 345 678'), '+254712345678')
    for (const raw of ['', '12', '+255212345678', '07123456789', 'abc', 'asha@example.org']) assert.throws(() => normalisePhone(raw), raw)
  })

  it('rate limiter: sliding window', () => {
    let now = 0
    const l = new RateLimiter({ max: 2, windowMs: 1000 }, () => now)
    assert.equal(l.take('k').ok, true)
    assert.equal(l.take('k').ok, true)
    const blocked = l.take('k')
    assert.equal(blocked.ok, false)
    assert.equal(blocked.retryAfterSeconds, 1)
    assert.equal(l.take('other').ok, true)
    now = 1001
    assert.equal(l.take('k').ok, true)
  })
})

describe('migrations', () => {
  const fixture = (name: string) => readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), 'utf8')
  const snapshot = async (db: pg.Pool) => (await db.query(
    `select table_name, column_name, data_type, is_nullable from information_schema.columns where table_schema = 'public' order by 1, 2`)).rows

  it('apply once on a fresh database; a second run does nothing', async () => {
    const d = await createTestDb()
    try {
      const first = await migrate(d.pool)
      assert.deepEqual(first, ['001_baseline.sql', '002_auth.sql', '003_clinic_access.sql', '004_member_state.sql', '005_recovery_versions.sql', '006_uploads.sql', '007_password_auth.sql'])
      const before = await snapshot(d.pool)
      assert.deepEqual(await migrate(d.pool), [])
      assert.deepEqual(await snapshot(d.pool), before)
      assert.equal(await count(d.pool, 'schema_migrations'), 7)
    } finally { await d.drop() }
  })

  it('every file can be executed again without error or data loss', async () => {
    const d = await createTestDb()
    try {
      await migrate(d.pool); await seed(d.pool)
      const before = await snapshot(d.pool)
      const plans = await count(d.pool, 'recovery_plan_exercises')
      await d.pool.query('delete from schema_migrations')
      assert.equal((await migrate(d.pool)).length, 7)
      await seed(d.pool); await seed(d.pool)
      assert.deepEqual(await snapshot(d.pool), before)
      assert.equal(await count(d.pool, 'recovery_plan_exercises'), plans)
      assert.equal(await count(d.pool, 'accounts'), 3)
      assert.equal(await count(d.pool, `recovery_plan_versions where state = 'active'`), 1)
    } finally { await d.drop() }
  })

  it('007 moves a database with one-time-code accounts to passwords, and can run twice', async () => {
    const d = await createTestDb()
    try {
      // The production shape: 001-006 applied and recorded, demo records seeded, people signed up with codes.
      const sql = (name: string) => readFileSync(fileURLToPath(new URL(`../db/migrations/${name}`, import.meta.url)), 'utf8')
      await d.pool.query('create table schema_migrations (name text primary key, applied_at timestamptz not null default now())')
      for (const f of ['001_baseline.sql', '002_auth.sql', '003_clinic_access.sql', '004_member_state.sql', '005_recovery_versions.sql', '006_uploads.sql']) {
        await d.pool.query(sql(f))
        await d.pool.query('insert into schema_migrations (name) values ($1)', [f])
      }
      await d.pool.query(readFileSync(fileURLToPath(new URL('../db/seed.sql', import.meta.url)), 'utf8'))
      await d.pool.query(`insert into accounts (id, display_name) values ('otp-phone', 'Code Phone'), ('otp-email', 'Code Email'), ('by-hand', 'Typed in by an operator')`)
      await d.pool.query(`insert into account_contacts (account_id, kind, contact) values ('otp-phone', 'phone', '+255712999001'), ('otp-email', 'email', 'someone@example.org'), ('by-hand', 'phone', '0712 999 002')`)
      await d.pool.query(`insert into auth_codes (contact_hash, code_hash, expires_at) values ('aa', 'bb', now() + interval '10 minutes'), ('cc', 'dd', now() - interval '1 hour')`)
      await d.pool.query(`insert into sessions (token_hash, account_id, expires_at) values ('${'f'.repeat(64)}', 'otp-phone', now() + interval '1 day')`)
      await d.pool.query(`insert into activities (account_id, id, title, date, slot, kind) values ('otp-email', 'a1', 'Walk', '2026-12-21', 'Morning', 'move')`)

      assert.deepEqual(await migrate(d.pool), ['007_password_auth.sql'])

      const state = async () => ({
        contacts: (await d.pool.query(`select account_id, contact, password_hash, failed_attempts, locked_until, verified_at is not null as verified from account_contacts order by account_id`)).rows,
        columns: (await d.pool.query<{ column_name: string }>(`select column_name from information_schema.columns where table_name = 'account_contacts' order by column_name`)).rows.map((r) => r.column_name),
        codes: await count(d.pool, `information_schema.tables where table_name = 'auth_codes'`),
      })
      const after = await state()
      // The phone account keeps its number and has no password; the email address is gone, its account is not.
      // A number someone once typed in by hand in another spelling does not stop the migration and is left as it is.
      assert.deepEqual(after.contacts, [
        { account_id: 'by-hand', contact: '0712 999 002', password_hash: null, failed_attempts: 0, locked_until: null, verified: true },
        { account_id: 'otp-phone', contact: '+255712999001', password_hash: null, failed_attempts: 0, locked_until: null, verified: true },
      ])
      assert.deepEqual(after.columns, ['account_id', 'contact', 'failed_attempts', 'locked_until', 'password_changed_at', 'password_hash', 'verified_at'])
      assert.equal(after.codes, 0)
      assert.equal(await count(d.pool, `accounts where id in ('otp-phone', 'otp-email', 'by-hand')`), 3)
      assert.equal(await count(d.pool, `activities where account_id = 'otp-email'`), 1)
      assert.equal(await count(d.pool, 'sessions'), 1)
      assert.equal(await count(d.pool, 'accounts where is_demo'), 3)
      assert.equal(await count(d.pool, `account_contacts where account_id in ('asha', 'neema', 'demo-physio')`), 0)
      // Only phone numbers fit from now on.
      await assert.rejects(d.pool.query(`insert into account_contacts (account_id, contact) values ('otp-email', 'someone@example.org')`), /account_contacts_phone_check/)

      // Running the file again changes nothing.
      await d.pool.query(sql('007_password_auth.sql'))
      assert.deepEqual(await state(), after)
      assert.deepEqual(await migrate(d.pool), [])

      // The app on the migrated database: the old account cannot log in or be re-registered, demo sign-in still works.
      const config = loadConfig({ NODE_ENV: 'test', DEMO_MODE: 'true' })
      const app = createApp({ db: d.pool, config, serveStatic: false })
      const server = app.listen(0, '127.0.0.1')
      await new Promise((r) => server.once('listening', r))
      try {
        const addr = server.address()
        const client = new Client(`http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}/api`)
        const login = await client.post('/auth/login', { phone: '+255712999001', password: 'whatever-it-is' })
        assert.deepEqual([login.status, login.body.code], [401, 'invalid_credentials'])
        const taken = await client.post('/auth/register', { phone: '+255712999001', password: 'a-new-password' })
        assert.deepEqual([taken.status, taken.body.code], [409, 'phone_taken'])
        assert.equal((await client.post('/auth/demo', { as: 'asha' })).status, 200)
      } finally { server.close(); server.closeAllConnections() }
    } finally { await d.drop() }
  })

  it('upgrade a database made by the first prototype schema.sql, keeping its data', async () => {
    const d = await createTestDb()
    try {
      await d.pool.query(fixture('legacy-schema.sql'))
      await d.pool.query(fixture('legacy-seed.sql'))
      await d.pool.query(`insert into review_requests (id, patient, activity, changed) values ('old1', 'neema', 'Short walk', 'Knee pain')`)
      await d.pool.query(`insert into access_log (actor, subject, action) values ('clinic', 'neema', 'approve-plan')`)
      assert.equal((await migrate(d.pool)).length, 7)
      await seed(d.pool)

      // The jsonb plan became version rows and exercise rows.
      const versions = (await d.pool.query(`select version, state, reason, author_name, to_char(approved_on,'YYYY-MM-DD') as on, to_char(next_review,'YYYY-MM-DD') as next from recovery_plan_versions where patient_id = 'neema' order by version`)).rows
      assert.deepEqual(versions, [
        { version: 1, state: 'retired', reason: 'Initial plan after assessment', author_name: 'Demo physiotherapist', on: '2026-12-14', next: null },
        { version: 2, state: 'active', reason: 'Added short walk', author_name: 'Demo physiotherapist', on: '2026-12-21', next: '2026-12-28' },
      ])
      const ex = (await d.pool.query(`select e.exercise_id, e.minutes, e.reps from recovery_plan_exercises e join recovery_plan_versions v on v.id = e.version_id where v.version = 2 order by e.position`)).rows
      assert.deepEqual(ex, [{ exercise_id: 'ex1', minutes: null, reps: '2 × 10 each side' }, { exercise_id: 'ex2', minutes: null, reps: '2 × 8' }, { exercise_id: 'ex3', minutes: 10, reps: null }])
      assert.equal(await count(d.pool, `information_schema.columns where table_name = 'recovery_plans' and column_name in ('exercises','history')`), 0)
      assert.equal((await d.pool.query(`select status from recovery_plans where account_id = 'neema'`)).rows[0].status, 'ready')

      // Old rows survive, with the new ownership keys.
      assert.equal(await count(d.pool, `activities where account_id = 'asha'`), 9)
      assert.equal(await count(d.pool, `reminders where account_id = 'asha'`), 3)
      assert.equal((await d.pool.query(`select clinic_id from review_requests where id = 'old1'`)).rows[0].clinic_id, 'demo-clinic')
      assert.equal(await count(d.pool, `access_log where actor = 'clinic'`), 1)
      assert.equal(await count(d.pool, `accounts where is_demo`), 3)
      await d.pool.query(`insert into accounts (id, display_name) values ('other', 'Other')`)
      await d.pool.query(`insert into activities (account_id, id, title, date, slot, kind) values ('other', 'c1', 'Same id, other account', '2026-12-21', 'Morning', 'move')`)

      // And the real app runs on it.
      const config = loadConfig({ NODE_ENV: 'test', DEMO_MODE: 'true' })
      const app = createApp({ db: d.pool, config, serveStatic: false })
      const server = app.listen(0, '127.0.0.1')
      await new Promise((r) => server.once('listening', r))
      try {
        const addr = server.address()
        const client = new Client(`http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}/api`)
        assert.equal((await client.post('/auth/demo', { as: 'clinician' })).status, 200)
        const boot = (await client.get<{ recovery: { version: number }; reviews: { id: string }[] }>('/bootstrap')).body
        assert.equal(boot.recovery.version, 2)
        assert.deepEqual(boot.reviews.map((r) => r.id), ['old1'])
      } finally { server.close(); server.closeAllConnections() }
    } finally { await d.drop() }
  })
})
