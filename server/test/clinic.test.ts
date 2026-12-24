import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { Client, count, start, type Harness } from './helpers.ts'

interface Plan { status: string; version: number; nextReview: string; restrictions: string; exercises: { id: string; name: string }[]; history: { version: number; author: string; reason: string }[] }
const exercises = [
  { id: 'ex1', name: 'Seated knee extension', minutes: null, reps: '3 × 10', instructions: 'Sit tall.', stop: 'Stop if pain.' },
  { id: 'ex4', name: 'Step up', minutes: 5, reps: null, instructions: 'Use a low step.', stop: 'Stop if unsteady.' },
]

describe('clinic access', () => {
  let t: Harness, clinician: Client, neema: Client
  before(async () => { t = await start(); clinician = await t.demo('clinician'); neema = await t.demo('neema') })
  after(async () => { await t.close() })

  const share = (active: boolean) => neema.put('/sharing', { recipient: 'Demo clinic', fields: ['Assigned plan progress', 'Check-in answers', 'Review requests'], reviewDate: '2026-12-28', active })

  it('a clinician reads a sharing patient and every read is logged', async () => {
    const before = await count(t.db, `access_log where subject = 'neema'`)
    const r = await clinician.get<{ patient: { displayName: string }; plan: Plan }>('/clinic/patients/neema')
    assert.equal(r.status, 200)
    assert.equal(r.body.patient.displayName, 'Neema K.')
    assert.equal(r.body.plan.version, 2)
    assert.equal((await clinician.get<Plan>('/clinic/patients/neema/plan')).body.exercises.length, 3)
    const rows = (await t.db.query(`select actor, clinic_id, action, resource, outcome from access_log where subject = 'neema' order by id desc limit 2`)).rows
    assert.equal(await count(t.db, `access_log where subject = 'neema'`), before + 2)
    assert.deepEqual(rows[0], { actor: 'demo-physio', clinic_id: 'demo-clinic', action: 'read', resource: 'plan', outcome: 'allowed' })
    // The member can see who looked.
    const log = await neema.get<{ entries: { action: string; clinic: string }[] }>('/access-log')
    assert.ok(log.body.entries.length >= 2)
    assert.equal(log.body.entries[0].clinic, 'Demo clinic')
  })

  it('a patient who never shared is refused, with nothing about them in the answer', async () => {
    for (const id of ['asha', 'no-such-person']) {
      const r = await clinician.get(`/clinic/patients/${id}`)
      assert.equal(r.status, 403)
      assert.deepEqual(r.body, { error: 'This patient is not sharing with your clinic.', code: 'sharing_not_active' })
    }
    assert.equal(await count(t.db, `access_log where subject = 'asha' and outcome = 'denied'`), 1)
    assert.equal((await clinician.put('/clinic/patients/asha/plan', { exercises, restrictions: '', nextReview: null, reason: 'x' })).status, 403)
    assert.equal(await count(t.db, `recovery_plan_versions where patient_id = 'asha'`), 0)
  })

  it('only shares the fields the patient chose', async () => {
    await neema.patch('/today', { routineId: 'morning-mobility', start: '06:30', minutes: 15, place: 'Home', status: 'upnext', minutesDone: 0, feedback: null, checkIn: 'pain' })
    await neema.post('/reviews', { id: 'rvA', activity: 'Short walk', changed: 'Pain went up', noticed: 'Today', note: '' })
    let r = await clinician.get<{ checkIn: unknown; reviews: unknown[] }>('/clinic/patients/neema')
    assert.deepEqual((r.body.checkIn as { checkIn: string }).checkIn, 'pain')
    assert.equal(r.body.reviews.length, 1)
    await neema.put('/sharing', { recipient: 'Demo clinic', fields: ['Assigned plan progress'], reviewDate: '2026-12-28', active: true })
    r = await clinician.get('/clinic/patients/neema')
    assert.equal(r.body.checkIn, null)
    assert.equal(r.body.reviews.length, 0)
    assert.deepEqual((await clinician.get('/clinic/reviews')).body, { reviews: [] })
    assert.deepEqual((await clinician.get<{ reviews: unknown[] }>('/bootstrap')).body.reviews, [])
    await share(true)
  })

  it('revoked sharing closes every clinic route at once and returns no record data', async () => {
    await clinician.post('/clinic/messages', { id: 'mr', patientId: 'neema', text: 'Draft before revoke', state: 'draft' })
    assert.equal((await share(false)).status, 204)
    const calls: [string, string, unknown?][] = [
      ['GET', '/clinic/patients/neema'], ['GET', '/clinic/patients/neema/plan'],
      ['PUT', '/clinic/patients/neema/plan', { exercises, restrictions: '', nextReview: null, reason: 'after revoke' }],
      ['PATCH', '/clinic/patients/neema/reviews/rvA', { owner: 'Demo physiotherapist' }],
      ['POST', '/clinic/appointments', { id: 'ax', patientId: 'neema', date: '2026-12-29', time: '09:00', format: 'Phone call' }],
      ['PATCH', '/clinic/appointments/a1', { confirmation: 'declined' }],
      ['POST', '/clinic/messages', { id: 'mx', patientId: 'neema', text: 'Hello', state: 'sent' }],
      ['POST', '/clinic/messages/mr/send'], ['PATCH', '/clinic/messages/mr', { text: 'changed' }], ['DELETE', '/clinic/messages/mr'],
    ]
    for (const [m, p, body] of calls) {
      const r = await clinician.call(m, p, body ?? (m === 'GET' || m === 'DELETE' ? undefined : {}))
      assert.equal(r.status, 403, `${m} ${p}`)
      assert.deepEqual(r.body, { error: 'This patient is not sharing with your clinic.', code: 'sharing_not_active' }, `${m} ${p}`)
    }
    // Lists simply no longer contain the patient.
    assert.deepEqual((await clinician.get('/clinic/patients')).body, { patients: [] })
    assert.deepEqual((await clinician.get('/clinic/reviews')).body, { reviews: [] })
    assert.deepEqual((await clinician.get('/clinic/appointments')).body, { appointments: [] })
    assert.deepEqual((await clinician.get('/clinic/messages')).body, { routine: [], urgent: [] })
    const boot = (await clinician.get<Record<string, unknown>>('/bootstrap')).body
    assert.equal(boot.recovery, undefined)
    assert.deepEqual(boot.reviews, [])
    assert.deepEqual(boot.sharing, { recipient: '', fields: [], reviewDate: '', active: false })
    assert.ok(!JSON.stringify(boot).includes('Neema'))
    // Nothing was written, and the refusals are on record.
    assert.equal(await count(t.db, `recovery_plan_versions where patient_id = 'neema'`), 2)
    assert.equal(await count(t.db, `clinic_messages where id = 'mx'`), 0)
    assert.equal((await t.db.query(`select body, status from clinic_messages where id = 'mr'`)).rows[0].body, 'Draft before revoke')
    assert.equal(await count(t.db, `access_log where subject = 'neema' and outcome = 'denied'`), calls.length)
    // The member still has their own plan.
    assert.equal((await neema.get<Plan>('/recovery')).body.version, 2)
    await share(true)
    assert.equal((await clinician.get('/clinic/patients/neema')).status, 200)
  })

  it('approving a plan adds a version row and retires the previous one', async () => {
    const r = await clinician.put<Plan>('/clinic/patients/neema/plan', { exercises, restrictions: 'No stairs yet.', nextReview: '2027-01-04', reason: 'Progressed after review', baseVersion: 2 })
    assert.equal(r.status, 200)
    assert.equal(r.body.version, 3)
    assert.equal(r.body.status, 'ready')
    assert.deepEqual(r.body.exercises.map((e) => e.id), ['ex1', 'ex4'])
    assert.deepEqual(r.body.history.map((h) => [h.version, h.author, h.reason]), [
      [1, 'Demo physiotherapist', 'Initial plan after assessment'], [2, 'Demo physiotherapist', 'Added short walk'], [3, 'Demo physiotherapist', 'Progressed after review'],
    ])
    const rows = (await t.db.query(`select version, state, retired_at is not null as retired, author_id from recovery_plan_versions where patient_id = 'neema' order by version`)).rows
    assert.deepEqual(rows, [
      { version: 1, state: 'retired', retired: true, author_id: 'demo-physio' },
      { version: 2, state: 'retired', retired: true, author_id: 'demo-physio' },
      { version: 3, state: 'active', retired: false, author_id: 'demo-physio' },
    ])
    // The retired version keeps its own exercises.
    assert.equal(await count(t.db, `recovery_plan_exercises e join recovery_plan_versions v on v.id = e.version_id where v.patient_id = 'neema' and v.version = 2`), 3)
    assert.equal(await count(t.db, `recovery_plan_exercises e join recovery_plan_versions v on v.id = e.version_id where v.patient_id = 'neema' and v.version = 3`), 2)
    // The member sees the new version; open requests are closed with the reason.
    const mine = (await neema.get<Plan>('/recovery')).body
    assert.equal(mine.version, 3)
    assert.equal(mine.restrictions, 'No stairs yet.')
    assert.deepEqual((await t.db.query(`select status, decision from review_requests where id = 'rvA'`)).rows[0], { status: 'reviewed', decision: 'Progressed after review' })
    assert.equal(await count(t.db, `access_log where subject = 'neema' and action = 'approve-plan' and outcome = 'allowed'`), 1)
  })

  it('refuses an approval based on a stale version and writes nothing', async () => {
    const r = await clinician.put('/clinic/patients/neema/plan', { exercises, restrictions: '', nextReview: null, reason: 'stale', baseVersion: 2 })
    assert.equal(r.status, 409)
    assert.equal(r.body.code, 'plan_conflict')
    assert.equal(await count(t.db, `recovery_plan_versions where patient_id = 'neema'`), 3)
    assert.equal(await count(t.db, `recovery_plan_versions where patient_id = 'neema' and state = 'active'`), 1)
  })

  it('two approvals at once leave exactly one active version', async () => {
    const body = (reason: string) => ({ exercises, restrictions: '', nextReview: null, reason, baseVersion: 3 })
    const [a, b] = await Promise.all([clinician.put('/clinic/patients/neema/plan', body('first')), clinician.put('/clinic/patients/neema/plan', body('second'))])
    assert.deepEqual([a.status, b.status].sort(), [200, 409])
    assert.equal(await count(t.db, `recovery_plan_versions where patient_id = 'neema' and state = 'active'`), 1)
    assert.equal(await count(t.db, `recovery_plan_versions where patient_id = 'neema'`), 4)
  })

  it('a member posting a review sets the plan to awaiting; the clinic assigns and decides', async () => {
    await neema.post('/reviews', { id: 'rvB', activity: 'Step up', changed: 'Felt unsteady', noticed: 'This morning', note: 'Only on the left', urgent: true })
    assert.equal((await neema.get<Plan>('/recovery')).body.status, 'awaiting')
    const list = (await clinician.get<{ reviews: { id: string; urgent: boolean }[] }>('/clinic/reviews')).body.reviews
    assert.equal(list[0].id, 'rvB', 'urgent requests sort first')
    assert.equal((await clinician.patch('/clinic/patients/neema/reviews/rvB', { owner: 'Demo physiotherapist' })).status, 204)
    assert.equal((await clinician.patch('/clinic/patients/neema/reviews/rvB', { status: 'reviewed', decision: 'Keep to the lower step.' })).status, 204)
    assert.equal((await clinician.patch('/clinic/patients/neema/reviews/nope', { owner: 'x' })).status, 404)
    const mine = (await neema.get<{ reviews: { id: string; status: string; owner: string; decision: string }[] }>('/reviews')).body.reviews.find((x) => x.id === 'rvB')
    assert.deepEqual([mine?.status, mine?.owner, mine?.decision], ['reviewed', 'Demo physiotherapist', 'Keep to the lower step.'])
    // Closed to the member afterwards.
    assert.equal((await neema.patch('/reviews/rvB', { status: 'failed' })).status, 404)
    assert.equal(await count(t.db, `access_log where subject = 'neema' and action in ('assign-reviewer','record-decision') and outcome = 'allowed'`), 2)
  })

  it('appointments are proposals until the patient confirms', async () => {
    assert.equal((await clinician.post('/clinic/appointments', { id: 'a2', patientId: 'neema', date: '2026-12-29', time: '09:00', format: 'Phone call', availability: 'Slot held, not confirmed' })).status, 201)
    assert.equal((await clinician.post('/clinic/appointments', { id: 'a2', patientId: 'neema', date: '2026-12-29', time: '09:00', format: 'Phone call' })).status, 409)
    const list = (await clinician.get<{ appointments: { id: string; confirmation: string }[] }>('/clinic/appointments')).body.appointments
    assert.deepEqual(list.map((a) => [a.id, a.confirmation]), [['a1', 'confirmed'], ['a2', 'proposed']])
    const asha = await t.demo('asha')
    assert.equal((await asha.patch('/appointments/a2', { confirmation: 'confirmed' })).status, 404)
    assert.equal((await neema.patch('/appointments/a2', { confirmation: 'confirmed' })).status, 204)
    assert.equal((await neema.get<{ appointments: { id: string; confirmation: string }[] }>('/care')).body.appointments[1].confirmation, 'confirmed')
  })

  it('messages: draft, send, failed and retry; urgent kept apart; drafts never reach the patient', async () => {
    assert.equal((await clinician.post('/clinic/messages', { id: 'm2', patientId: 'neema', text: 'Draft note', state: 'draft' })).status, 201)
    assert.equal((await clinician.post('/clinic/messages', { id: 'm3', patientId: 'neema', text: 'Please call the clinic today.', state: 'sent', urgent: true })).status, 201)
    assert.equal((await clinician.post('/clinic/messages', { id: 'm4', patientId: 'neema', text: 'Could not send', state: 'failed' })).status, 201)
    let box = (await clinician.get<{ routine: { id: string; state: string }[]; urgent: { id: string; state: string }[] }>('/clinic/messages')).body
    assert.deepEqual(box.urgent.map((m) => [m.id, m.state]), [['m3', 'sent']])
    assert.deepEqual(Object.fromEntries(box.routine.map((m) => [m.id, m.state])), { mr: 'draft', m1: 'failed', m2: 'draft', m4: 'failed' })
    let inbox = (await neema.get<{ messages: { id: string }[] }>('/care')).body.messages
    assert.deepEqual(inbox.map((m) => m.id), ['m3'])

    assert.equal((await clinician.patch('/clinic/messages/m2', { text: 'Edited draft' })).status, 204)
    assert.equal((await clinician.post('/clinic/messages/m2/send')).status, 200)
    assert.equal((await clinician.post('/clinic/messages/m1/send')).status, 200) // retry the seeded failed message
    assert.equal((await clinician.post('/clinic/messages/m1/send')).status, 200) // sending twice is harmless
    assert.equal((await clinician.patch('/clinic/messages/m2', { text: 'Too late' })).status, 409)
    assert.equal((await clinician.del('/clinic/messages/m2')).status, 409)
    assert.equal((await clinician.del('/clinic/messages/m4')).status, 204)
    assert.equal((await clinician.post('/clinic/messages/nope/send')).status, 404)
    box = (await clinician.get('/clinic/messages')).body as typeof box
    assert.deepEqual(Object.fromEntries(box.routine.map((m) => [m.id, m.state])), { mr: 'draft', m1: 'sent', m2: 'sent' })
    assert.equal((await t.db.query(`select attempts from clinic_messages where id = 'm1'`)).rows[0].attempts, 2)
    inbox = (await neema.get<{ messages: { id: string; text: string }[] }>('/care')).body.messages
    assert.deepEqual(inbox.map((m) => m.id).sort(), ['m1', 'm2', 'm3'])
    assert.ok(await count(t.db, `access_log where subject = 'neema' and action in ('send-message','retry-message','draft-message','edit-message','delete-message')`) >= 7)
  })

  it('the clinic workspace bootstrap carries only sharing patients', async () => {
    const b = (await clinician.get<Record<string, unknown>>('/bootstrap')).body
    assert.equal(b.role, 'clinician')
    assert.equal(b.account, 'neema')
    assert.equal((b.recovery as Plan).version, 4)
    assert.deepEqual((b.clinic as { patients: unknown[] }).patients, [{ id: 'neema', displayName: 'Neema K.' }])
    assert.ok(!JSON.stringify(b).includes('Asha'))
  })

  it('a clinician with no clinic gets nothing', async () => {
    await t.db.query(`insert into accounts (id, display_name, role) values ('lone', 'Lone clinician', 'clinician')`)
    await t.db.query(`insert into sessions (token_hash, account_id, expires_at) values (encode(sha256('${'a'.repeat(43)}'::bytea), 'hex'), 'lone', now() + interval '1 hour')`)
    const c = t.client(); c.cookie = `afya_session=${'a'.repeat(43)}`
    assert.equal((await c.get<{ user: { id: string } }>('/me')).body.user.id, 'lone')
    const r = await c.get('/clinic/patients/neema')
    assert.equal(r.status, 403)
    assert.equal(r.body.code, 'no_clinic')
  })
})
