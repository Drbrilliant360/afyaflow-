/**
 * AfyaFlow API · Express on Neon Postgres.
 *
 * PROTOTYPE AUTH: requests name their own `account` and there is no session check.
 * Put real authentication (verified phone/email session) and per-role authorisation
 * in front of every route before any real person's data is stored.
 */
import express, { type NextFunction, type Request, type Response } from 'express'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { pool, q } from './db.ts'

const app = express()
app.use(express.json({ limit: '100kb' }))

type H = (req: Request, res: Response) => Promise<unknown>
const h = (fn: H) => (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next) }

const ACCOUNT = /^[a-z0-9_-]{1,40}$/
function account(req: Request): string {
  const a = String(req.body?.account ?? req.query.account ?? '')
  if (!ACCOUNT.test(a)) throw Object.assign(new Error('account is required'), { status: 400 })
  return a
}
const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '')
const int = (v: unknown, lo: number, hi: number) => {
  const n = Number(v)
  if (!Number.isInteger(n) || n < lo || n > hi) throw Object.assign(new Error('number out of range'), { status: 400 })
  return n
}
const intOrNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : int(v, 0, 100_000_000))

const api = express.Router()
api.use((_req, res, next) => { if (!pool) { res.status(503).json({ error: 'Database not configured' }); return } next() })

api.get('/health', h(async (_req, res) => { await q('select 1'); res.json({ ok: true }) }))

/** Everything the web app needs for one account, shaped like the client store. */
api.get('/bootstrap', h(async (req, res) => {
  const a = account(req)
  const [acct] = await q('select lang from accounts where id = $1', [a])
  if (!acct) { res.status(404).json({ error: 'Unknown account' }); return }
  const [today] = await q('select * from today_sessions where account_id = $1', [a])
  const [budget] = await q('select amount, people, meal, period from budgets where account_id = $1', [a])
  const pantry = await q<{ name: string }>('select name from pantry_items where account_id = $1 order by name', [a])
  const shopping = await q('select * from shopping_items where account_id = $1 order by position', [a])
  const activities = await q("select id, title, title_sw, to_char(date,'YYYY-MM-DD') as date, slot, time, kind, status, locked, recurrence from activities where account_id = $1 order by date, time", [a])
  const reminders = await q('select * from reminders where account_id = $1 order by time', [a])
  const saved = await q<{ item_id: string }>('select item_id from saved_items where account_id = $1', [a])
  const [consent] = await q('select research, reminders, clinic_sharing from consents where account_id = $1', [a])
  const [plan] = await q("select status, version, to_char(updated,'YYYY-MM-DD') as updated, to_char(next_review,'YYYY-MM-DD') as next_review, restrictions, exercises, history from recovery_plans where account_id = 'neema'")
  const reviews = await q('select * from review_requests order by created_at desc limit 100')

  const out: Record<string, unknown> = { lang: acct.lang }
  if (today) out.today = { routineId: today.routine_id, start: today.start_time, minutes: today.minutes, place: today.place, status: today.status, minutesDone: today.minutes_done, feedback: today.feedback, checkIn: today.check_in, assigned: today.assigned }
  const food: Record<string, unknown> = {}
  if (budget) food.budget = budget
  if (pantry.length) food.pantry = pantry.map((p) => p.name)
  if (shopping.length) food.shopping = shopping.map((s) => ({ id: s.id, name: s.name, nameSw: s.name_sw ?? undefined, qty: s.qty, group: s.grp, estimate: s.estimate, actual: s.actual, bought: s.bought, haveIt: s.have_it }))
  if (Object.keys(food).length) out.food = food
  if (activities.length) out.calendar = activities.map((r) => ({ id: r.id, title: r.title, titleSw: r.title_sw ?? undefined, date: r.date, slot: r.slot, time: r.time, kind: r.kind, status: r.status, locked: r.locked, recurrence: r.recurrence }))
  if (reminders.length) out.reminders = reminders.map((r) => ({ id: r.id, kind: r.kind, label: r.label, time: r.time, days: r.days, on: r.is_on }))
  if (saved.length) out.saved = saved.map((s) => s.item_id)
  if (consent) out.consent = { research: consent.research, reminders: consent.reminders, clinicSharing: consent.clinic_sharing }
  if (plan) out.recovery = { status: plan.status, version: plan.version, updated: plan.updated, nextReview: plan.next_review, restrictions: plan.restrictions, exercises: plan.exercises, history: plan.history }
  out.reviews = reviews.map((r) => ({ id: r.id, patient: r.patient, activity: r.activity, changed: r.changed, noticed: r.noticed, note: r.note, createdAt: r.created_at, status: r.status, owner: r.owner, decision: r.decision ?? undefined, urgent: r.urgent }))
  res.json(out)
}))

api.patch('/profile', h(async (req, res) => {
  const lang = req.body.lang === 'sw' ? 'sw' : 'en'
  await q('update accounts set lang = $2 where id = $1', [account(req), lang])
  res.status(204).end()
}))

api.patch('/today', h(async (req, res) => {
  const b = req.body
  await q(
    `insert into today_sessions (account_id, routine_id, start_time, minutes, place, status, minutes_done, feedback, check_in, assigned)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     on conflict (account_id) do update set routine_id=$2, start_time=$3, minutes=$4, place=$5, status=$6, minutes_done=$7, feedback=$8, check_in=$9, assigned=$10, updated_at=now()`,
    [account(req), str(b.routineId, 80), str(b.start, 5), int(b.minutes, 5, 120), str(b.place, 20), str(b.status, 20), int(b.minutesDone ?? 0, 0, 600), b.feedback ? str(b.feedback, 20) : null, b.checkIn ? str(b.checkIn, 20) : null, !!b.assigned],
  )
  res.status(204).end()
}))

api.post('/sessions', h(async (req, res) => {
  await q('insert into session_logs (account_id, routine_id, minutes_done, partial) values ($1,$2,$3,$4)', [account(req), str(req.body.routineId, 80), int(req.body.minutesDone, 0, 600), !!req.body.partial])
  res.status(201).json({ ok: true })
}))

api.patch('/budget', h(async (req, res) => {
  const b = req.body
  await q(
    `insert into budgets (account_id, amount, people, meal, period) values ($1,$2,$3,$4,$5)
     on conflict (account_id) do update set amount=$2, people=$3, meal=$4, period=$5`,
    [account(req), int(b.amount, 0, 100_000_000), int(b.people, 1, 20), str(b.meal, 20), str(b.period, 20)],
  )
  res.status(204).end()
}))

/** Replace-all writes run in one transaction so a failed request never leaves half a list. */
async function replaceAll(sqlDelete: string, a: string, insert: (c: import('pg').PoolClient) => Promise<void>) {
  const c = await pool!.connect()
  try {
    await c.query('begin')
    await c.query(sqlDelete, [a])
    await insert(c)
    await c.query('commit')
  } catch (e) { await c.query('rollback'); throw e } finally { c.release() }
}

api.put('/pantry', h(async (req, res) => {
  const a = account(req)
  const items = [...new Set((Array.isArray(req.body.items) ? req.body.items : []).map((i: unknown) => str(i, 60)).filter(Boolean))].slice(0, 100)
  await replaceAll('delete from pantry_items where account_id = $1', a, async (c) => {
    for (const name of items) await c.query('insert into pantry_items (account_id, name) values ($1,$2)', [a, name])
  })
  res.status(204).end()
}))

api.put('/shopping', h(async (req, res) => {
  const a = account(req)
  const items: Record<string, unknown>[] = (Array.isArray(req.body.items) ? req.body.items : []).slice(0, 200)
  await replaceAll('delete from shopping_items where account_id = $1', a, async (c) => {
    let pos = 0
    for (const i of items) {
      await c.query(
        'insert into shopping_items (account_id, id, name, name_sw, qty, grp, estimate, actual, bought, have_it, position) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict do nothing',
        [a, str(i.id, 40), str(i.name, 80), i.nameSw ? str(i.nameSw, 80) : null, str(i.qty, 40), str(i.group, 20), intOrNull(i.estimate), intOrNull(i.actual), !!i.bought, !!i.haveIt, pos++],
      )
    }
  })
  res.status(204).end()
}))

api.put('/saved', h(async (req, res) => {
  const a = account(req)
  const ids = [...new Set((Array.isArray(req.body.ids) ? req.body.ids : []).map((i: unknown) => str(i, 80)).filter(Boolean))].slice(0, 200)
  await replaceAll('delete from saved_items where account_id = $1', a, async (c) => {
    for (const id of ids) await c.query('insert into saved_items (account_id, item_id) values ($1,$2)', [a, id])
  })
  res.status(204).end()
}))

api.post('/activities', h(async (req, res) => {
  const b = req.body
  await q('insert into activities (id, account_id, title, title_sw, date, slot, time, kind, status, locked, recurrence) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
    [str(b.id, 40), account(req), str(b.title, 120), b.titleSw ? str(b.titleSw, 120) : null, str(b.date, 10), str(b.slot, 20), str(b.time, 5), str(b.kind, 20), str(b.status, 20) || 'planned', !!b.locked, str(b.recurrence, 20) || 'Once'])
  res.status(201).json({ ok: true })
}))
api.patch('/activities/:id', h(async (req, res) => {
  const b = req.body
  await q(`update activities set title = coalesce($2, title), date = coalesce($3::date, date), slot = coalesce($4, slot), time = coalesce($5, time), status = coalesce($6, status), recurrence = coalesce($7, recurrence) where id = $1`,
    [req.params.id, b.title ?? null, b.date ?? null, b.slot ?? null, b.time ?? null, b.status ?? null, b.recurrence ?? null])
  res.status(204).end()
}))
api.delete('/activities/:id', h(async (req, res) => { await q('delete from activities where id = $1', [req.params.id]); res.status(204).end() }))

api.post('/reminders', h(async (req, res) => {
  const b = req.body
  await q('insert into reminders (id, account_id, kind, label, time, days, is_on) values ($1,$2,$3,$4,$5,$6,$7)',
    [str(b.id, 40), account(req), str(b.kind, 20), str(b.label, 120), str(b.time, 5), Array.isArray(b.days) ? b.days.map((d: unknown) => str(d, 3)) : [], b.on !== false])
  res.status(201).json({ ok: true })
}))
api.patch('/reminders/:id', h(async (req, res) => {
  const b = req.body
  await q('update reminders set label = coalesce($2, label), time = coalesce($3, time), days = coalesce($4, days), is_on = coalesce($5, is_on) where id = $1',
    [req.params.id, b.label ?? null, b.time ?? null, Array.isArray(b.days) ? b.days : null, typeof b.on === 'boolean' ? b.on : null])
  res.status(204).end()
}))
api.delete('/reminders/:id', h(async (req, res) => { await q('delete from reminders where id = $1', [req.params.id]); res.status(204).end() }))

api.post('/reviews', h(async (req, res) => {
  const b = req.body
  if (!ACCOUNT.test(String(b.patient))) throw Object.assign(new Error('patient is required'), { status: 400 })
  const status = ['queued', 'delivered', 'failed', 'reviewed'].includes(b.status) ? b.status : 'delivered'
  await q('insert into review_requests (id, patient, activity, changed, noticed, note, status, urgent) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (id) do nothing',
    [str(b.id, 40), b.patient, str(b.activity, 160), str(b.changed, 2000), str(b.noticed, 160), str(b.note, 2000), status, !!b.urgent])
  await q("update recovery_plans set status = 'awaiting' where account_id = $1", [b.patient])
  res.status(201).json({ ok: true })
}))
api.patch('/reviews/:id', h(async (req, res) => {
  const b = req.body
  const status = ['queued', 'delivered', 'failed', 'reviewed'].includes(b.status) ? b.status : null
  await q('update review_requests set status = coalesce($2, status), owner = coalesce($3, owner), decision = coalesce($4, decision) where id = $1',
    [req.params.id, status, b.owner ? str(b.owner, 80) : null, b.decision ? str(b.decision, 2000) : null])
  if (b.owner || b.decision) await q('insert into access_log (actor, subject, action) values ($1, $2, $3)', ['clinic', req.params.id, b.decision ? 'record-decision' : 'assign-reviewer'])
  res.status(204).end()
}))

/** Clinician approval: stores the new plan version and closes open requests. */
api.put('/recovery', h(async (req, res) => {
  const b = req.body, a = account(req)
  await q(
    `insert into recovery_plans (account_id, status, version, updated, next_review, restrictions, exercises, history)
     values ($1,$2,$3,$4::date,$5::date,$6,$7::jsonb,$8::jsonb)
     on conflict (account_id) do update set status=$2, version=$3, updated=$4::date, next_review=$5::date, restrictions=$6, exercises=$7::jsonb, history=$8::jsonb`,
    [a, str(b.status, 20), int(b.version, 1, 10000), str(b.updated, 10), b.nextReview ? str(b.nextReview, 10) : null, str(b.restrictions, 2000), JSON.stringify(b.exercises ?? []), JSON.stringify(b.history ?? [])],
  )
  await q("update review_requests set status = 'reviewed' where patient = $1 and status <> 'reviewed'", [a])
  await q('insert into access_log (actor, subject, action) values ($1, $2, $3)', ['clinic', a, 'approve-plan'])
  res.status(204).end()
}))

app.use('/api', api)

// In production the same process serves the built web app.
const dist = fileURLToPath(new URL('../dist', import.meta.url))
if (existsSync(dist)) {
  app.use(express.static(dist))
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(`${dist}/index.html`))
}

app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status ?? 500
  if (status >= 500) console.error(err)
  res.status(status).json({ error: status >= 500 ? 'Server error' : err.message })
})

const port = Number(process.env.PORT ?? 8787)
app.listen(port, () => console.log(`AfyaFlow API on http://localhost:${port}${pool ? '' : ' (no DATABASE_URL: answering 503, web app uses local data)'}`))
