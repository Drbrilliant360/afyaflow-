import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { Client, count, start, type Harness } from './helpers.ts'

const activity = { id: 'act1', title: 'Evening walk', date: '2026-12-26', slot: 'Evening', time: '18:00', kind: 'move', status: 'planned', recurrence: 'Once' }
const reminder = { id: 'rem1', kind: 'workout', label: 'Walk', time: '17:45', days: ['Mon', 'Fri'], on: true }

describe('members own their rows', () => {
  let t: Harness, alice: Client, bob: Client, aliceId: string, bobId: string
  before(async () => {
    t = await start()
    alice = await t.signIn('+255712111001')
    bob = await t.signIn('+255712111002')
    aliceId = (await alice.get<{ user: { id: string } }>('/me')).body.user.id
    bobId = (await bob.get<{ user: { id: string } }>('/me')).body.user.id
    assert.equal((await alice.post('/activities', activity)).status, 201)
    assert.equal((await alice.post('/reminders', reminder)).status, 201)
  })
  after(async () => { await t.close() })

  it('ignores an account named by the client', async () => {
    // The old prototype trusted this. Now it is just an unknown key.
    const r = await bob.call('PATCH', '/budget?account=' + aliceId, { account: aliceId, amount: 9999, people: 2, meal: 'Lunch', period: 'Per day' })
    assert.equal(r.status, 204)
    assert.equal(await count(t.db, 'budgets where account_id = $1', [aliceId]), 0)
    assert.equal(await count(t.db, 'budgets where account_id = $1 and amount = 9999', [bobId]), 1)
    const b = await bob.get<{ user: { id: string } }>(`/bootstrap?account=${aliceId}`)
    assert.equal(b.body.user.id, bobId)
  })

  it('another member cannot read, change or delete an activity', async () => {
    const boot = await bob.get<{ calendar?: unknown[] }>('/bootstrap')
    assert.equal(boot.body.calendar, undefined)
    assert.equal((await bob.patch('/activities/act1', { title: 'Hijacked' })).status, 404)
    assert.equal((await bob.del('/activities/act1')).status, 204)
    const row = (await t.db.query('select title, account_id from activities where id = $1', ['act1'])).rows
    assert.deepEqual(row, [{ title: 'Evening walk', account_id: aliceId }])
  })

  it('the same id in two accounts stays two separate rows', async () => {
    assert.equal((await bob.put('/activities/act1', { ...activity, title: 'Bob walk' })).status, 204)
    assert.equal((await bob.post('/reminders', { ...reminder, label: 'Bob reminder' })).status, 201)
    const titles = (await t.db.query('select account_id, title from activities where id = $1 order by title', ['act1'])).rows
    assert.deepEqual(titles, [{ account_id: bobId, title: 'Bob walk' }, { account_id: aliceId, title: 'Evening walk' }])
    assert.equal((await bob.del('/activities/act1')).status, 204)
    assert.equal(await count(t.db, 'activities where id = $1 and account_id = $2', ['act1', aliceId]), 1)
  })

  it('another member cannot change or delete a reminder', async () => {
    assert.equal((await bob.patch('/reminders/rem1', { label: 'Hijacked', on: false })).status, 204) // bob's own rem1
    assert.equal((await bob.del('/reminders/rem1')).status, 204)
    assert.equal((await bob.patch('/reminders/rem1', { label: 'Hijacked' })).status, 404)
    const row = (await t.db.query('select label, is_on from reminders where account_id = $1', [aliceId])).rows
    assert.deepEqual(row, [{ label: 'Walk', is_on: true }])
  })

  it('the owner can update and delete their own rows', async () => {
    assert.equal((await alice.patch('/activities/act1', { status: 'done', time: '18:30' })).status, 204)
    assert.equal((await alice.patch('/reminders/rem1', { days: ['Sat'] })).status, 204)
    const boot = await alice.get<{ calendar: { status: string; time: string }[]; reminders: { days: string[] }[] }>('/bootstrap')
    assert.equal(boot.body.calendar[0].status, 'done')
    assert.equal(boot.body.calendar[0].time, '18:30')
    assert.deepEqual(boot.body.reminders[0].days, ['Sat'])
    assert.equal((await alice.post('/activities', activity)).status, 409)
  })

  it('a snooze is stored, survives other edits, and is cancelled by null or by a replace without it', async () => {
    const c = await t.signIn('+255712111077')
    const snoozed = async () => ((await c.get<{ reminders: { id: string; snoozedUntil?: string }[] }>('/bootstrap')).body.reminders.find((r) => r.id === 'sn1') ?? {}).snoozedUntil
    assert.equal((await c.put('/reminders/sn1', reminder)).status, 204)
    assert.equal(await snoozed(), undefined)

    assert.equal((await c.patch('/reminders/sn1', { snoozedUntil: '06:30' })).status, 204)
    assert.equal(await snoozed(), '06:30')
    // Changing something else leaves the snooze alone.
    assert.equal((await c.patch('/reminders/sn1', { label: 'Evening walk' })).status, 204)
    assert.equal(await snoozed(), '06:30')
    // null cancels it; an empty or oversized value is refused and changes nothing.
    assert.equal((await c.patch('/reminders/sn1', { snoozedUntil: '' })).status, 400)
    assert.equal((await c.patch('/reminders/sn1', { snoozedUntil: 'x'.repeat(41) })).status, 400)
    assert.equal(await snoozed(), '06:30')
    assert.equal((await c.patch('/reminders/sn1', { snoozedUntil: null })).status, 204)
    assert.equal(await snoozed(), undefined)

    // The web app replaces the whole row: with the field it snoozes, without it the snooze is gone.
    assert.equal((await c.put('/reminders/sn1', { ...reminder, snoozedUntil: '06:40' })).status, 204)
    assert.equal(await snoozed(), '06:40')
    assert.equal((await c.put('/reminders/sn1', reminder)).status, 204)
    assert.equal(await snoozed(), undefined)
    // Nobody else's reminder can be snoozed through this account.
    assert.equal((await bob.patch('/reminders/sn1', { snoozedUntil: '07:00' })).status, 404)
  })

  it('a member cannot read or write another member\'s recovery plan or reviews', async () => {
    const neema = await t.demo('neema')
    assert.equal((await neema.get<{ version: number }>('/recovery')).body.version, 2)
    // No route takes a patient id for members; the clinic routes refuse them.
    assert.equal((await alice.get('/recovery')).status, 404)
    for (const [m, p, body] of [
      ['GET', '/clinic/patients/neema', undefined], ['GET', '/clinic/patients/neema/plan', undefined],
      ['PUT', '/clinic/patients/neema/plan', { exercises: [{ id: 'x', name: 'X', minutes: 5, reps: null, instructions: '', stop: '' }], restrictions: '', nextReview: null, reason: 'takeover' }],
      ['GET', '/clinic/reviews', undefined], ['GET', '/clinic/patients', undefined],
    ] as const) {
      const r = await alice.call(m, p, body)
      assert.equal(r.status, 403, `${m} ${p}`)
      assert.equal(r.body.code, 'wrong_role')
      assert.equal(Object.keys(r.body).sort().join(), 'code,error')
    }
    assert.equal(await count(t.db, `recovery_plan_versions where patient_id = 'neema'`), 2)

    assert.equal((await neema.post('/reviews', { id: 'rv1', activity: 'Short walk', changed: 'Knee swelled', noticed: 'Yesterday', note: '' })).status, 201)
    assert.equal((await alice.patch('/reviews/rv1', { status: 'failed' })).status, 404)
    assert.equal((await alice.get<{ reviews: unknown[] }>('/reviews')).body.reviews.length, 0)
    assert.equal((await alice.get<{ reviews: unknown[] }>('/bootstrap')).body.reviews.length, 0)
    assert.equal((await t.db.query(`select status from review_requests where id = 'rv1'`)).rows[0].status, 'delivered')
    // A member cannot mark their own request reviewed or write a decision.
    assert.equal((await neema.patch('/reviews/rv1', { status: 'reviewed' })).status, 400)
    assert.equal((await neema.patch('/reviews/rv1', { status: 'failed', decision: 'cleared', owner: 'me' })).status, 204)
    const rv = (await t.db.query(`select status, decision, owner from review_requests where id = 'rv1'`)).rows[0]
    assert.deepEqual(rv, { status: 'failed', decision: null, owner: null })
  })

  it('a review request is always filed under the signed-in member and needs active sharing', async () => {
    const r = await alice.post('/reviews', { id: 'rv9', patient: 'neema', activity: 'A', changed: 'B', noticed: '', note: '' })
    assert.equal(r.status, 409)
    assert.equal(r.body.code, 'no_active_sharing')
    assert.equal(await count(t.db, `review_requests where id = 'rv9'`), 0)
  })

  it('stores and returns every slice of the client store', async () => {
    const c = await t.signIn('+255712111099')
    const ok = async (p: Promise<{ status: number; body: unknown }>) => { const r = await p; assert.ok(r.status < 300, JSON.stringify(r.body)) }
    await ok(c.patch('/profile', { lang: 'sw', displayName: 'Test Member' }))
    await ok(c.patch('/preferences', { reducedMotion: true, captions: false, lowData: true, guidance: 'illustrated' }))
    await ok(c.patch('/preferences', { notifications: 'granted', quietFrom: '22:00', quietTo: '05:30' }))
    await ok(c.patch('/onboarding', { step: 3, answers: { goal: 'move', days: ['Mon'] } }))
    await ok(c.patch('/onboarding', { onboarded: true, step: 6, answers: { place: 'Home' } }))
    await ok(c.patch('/consents', { research: true, reminders: true }))
    await ok(c.put('/sharing', { recipient: 'Demo clinic', fields: ['Review requests'], reviewDate: '2027-01-10', active: true }))
    await ok(c.patch('/today', { routineId: 'morning-mobility', start: '06:30', minutes: 15, place: 'Home', status: 'done', minutesDone: 15, feedback: 'right', checkIn: 'ready', assigned: false }))
    await ok(c.post('/sessions', { routineId: 'morning-mobility', minutesDone: 15, partial: false }))
    await ok(c.patch('/progress', { note: 'Felt good', streakWeeks: 4, streakPaused: true, week: ['done', 'rest', 'done', 'today', 'planned', 'rest', 'planned'] }))
    await ok(c.patch('/budget', { amount: 7000, people: 2, meal: 'Dinner', period: 'Per meal' }))
    await ok(c.put('/pantry', { items: ['Rice', 'Onion'] }))
    await ok(c.put('/shopping', { items: [{ id: 's1', name: 'Beans', nameSw: 'Maharage', qty: '1 cup', group: 'Protein', estimate: 1200, actual: null, bought: false, haveIt: false }] }))
    await ok(c.put('/meal-plan', { recipeId: 'rice-beans-mchicha', receiptTotal: 4300, ingredients: [
      { id: 'beans', name: { en: 'Beans', sw: 'Maharage' }, qty: '1 cup', group: 'Protein', price: 1200, atHome: false },
      { id: 'kale', name: { en: 'Kale', sw: 'Sukuma' }, qty: '1 bunch', group: 'Vegetables', price: null, atHome: false, swappedFrom: 'mchicha' },
    ] }))
    await ok(c.post('/chat/messages', { id: 'm1', from: 'user', text: 'What can I cook?' }))
    await ok(c.post('/chat/messages', { id: 'm2', from: 'afya', text: 'Try rice and beans.', kind: 'answer', source: 'Recipe library', actions: [{ label: 'Open', to: '/eat/rice-beans-mchicha' }] }))
    await ok(c.post('/price-reports', { area: 'Kariakoo', observedOn: '2026-12-20', quantity: '1 bunch', price: 500, source: 'market stall' }))
    await ok(c.put('/activities/a1', activity))
    await ok(c.put('/reminders/r1', { ...reminder, snoozedUntil: '2026-12-24T07:00' }))
    await ok(c.put('/saved', { ids: ['morning-mobility'] }))
    await ok(c.put('/offline', { ids: ['morning-mobility', 'evening-stretch'] }))
    await ok(c.post('/data-requests', { kind: 'correction', detail: 'My region is wrong' }))

    const b = (await c.get<Record<string, unknown>>('/bootstrap')).body
    assert.equal(b.lang, 'sw')
    assert.deepEqual(b.prefs, { reducedMotion: true, captions: false, lowData: true, guidance: 'illustrated' })
    assert.equal(b.notifications, 'granted')
    assert.deepEqual(b.quietHours, { from: '22:00', to: '05:30' })
    assert.deepEqual(b.auth, { signedIn: true, onboarded: true, onboardingStep: 6, contact: '+255 ••• ••• •99' })
    assert.deepEqual(b.onboarding, { goal: 'move', days: ['Mon'], place: 'Home' })
    assert.deepEqual(b.consent, { research: true, reminders: true, clinicSharing: false })
    assert.deepEqual(b.sharing, { recipient: 'Demo clinic', fields: ['Review requests'], reviewDate: '2027-01-10', active: true })
    assert.deepEqual(b.today, { routineId: 'morning-mobility', start: '06:30', minutes: 15, place: 'Home', status: 'done', minutesDone: 15, feedback: 'right', checkIn: 'ready', assigned: false })
    assert.deepEqual(b.progress, { note: 'Felt good', streakWeeks: 4, streakPaused: true })
    assert.deepEqual(b.week, ['done', 'rest', 'done', 'today', 'planned', 'rest', 'planned'])
    const food = b.food as Record<string, unknown>
    assert.deepEqual(food.budget, { amount: 7000, people: 2, meal: 'Dinner', period: 'Per meal' })
    assert.deepEqual(food.pantry, ['Rice', 'Onion'])
    assert.equal(food.recipeId, 'rice-beans-mchicha')
    assert.equal(food.receiptTotal, 4300)
    assert.deepEqual(food.ingredients, [
      { id: 'beans', name: { en: 'Beans', sw: 'Maharage' }, qty: '1 cup', group: 'Protein', price: 1200, atHome: false },
      { id: 'kale', name: { en: 'Kale', sw: 'Sukuma' }, qty: '1 bunch', group: 'Vegetables', price: null, atHome: false, swappedFrom: 'mchicha' },
    ])
    assert.deepEqual(food.shopping, [{ id: 's1', name: 'Beans', nameSw: 'Maharage', qty: '1 cup', group: 'Protein', estimate: 1200, actual: null, bought: false, haveIt: false }])
    assert.deepEqual(b.chat, [
      { id: 'm1', from: 'user', text: 'What can I cook?' },
      { id: 'm2', from: 'afya', text: 'Try rice and beans.', actions: [{ label: 'Open', to: '/eat/rice-beans-mchicha' }], source: 'Recipe library', kind: 'answer' },
    ])
    assert.deepEqual(b.calendar, [{ id: 'a1', title: 'Evening walk', date: '2026-12-26', slot: 'Evening', time: '18:00', kind: 'move', status: 'planned', locked: false, recurrence: 'Once' }])
    assert.deepEqual(b.reminders, [{ id: 'r1', kind: 'workout', label: 'Walk', time: '17:45', days: ['Mon', 'Fri'], on: true, snoozedUntil: '2026-12-24T07:00' }])
    assert.deepEqual(b.saved, ['morning-mobility'])
    assert.deepEqual(b.offlineIds, ['morning-mobility', 'evening-stretch'])
    assert.equal(b.role, 'member')
    assert.equal(b.account, undefined)

    const prices = (await c.get<{ reports: Record<string, unknown>[] }>('/price-reports')).body.reports
    assert.deepEqual(prices.map(({ id: _id, ...rest }) => rest), [{ ingredientId: '', area: 'Kariakoo', observedOn: '2026-12-20', quantity: '1 bunch', price: 500, source: 'market stall', status: 'unverified' }])
    const reqs = (await c.get<{ requests: { kind: string; status: string; detail: string }[] }>('/data-requests')).body.requests
    assert.deepEqual(reqs.map((x) => [x.kind, x.status, x.detail]), [['correction', 'received', 'My region is wrong']])
    assert.equal((await c.get<{ sessions: unknown[] }>('/sessions')).body.sessions.length, 1)

    // Clear conversation.
    assert.equal((await c.del('/chat')).status, 204)
    assert.equal((await c.get<Record<string, unknown>>('/bootstrap')).body.chat, undefined)
    // Consent changes leave a dated trail.
    assert.equal(await count(t.db, `consent_events e join account_contacts k on k.account_id = e.account_id where k.contact = '+255712111099'`), 3)
  })

  it('replace-all writes are transactional: a failure half-way keeps the old list', async () => {
    const c = await t.signIn('+255712111003')
    const item = (id: string, name: string) => ({ id, name, qty: '1', group: 'Pantry', estimate: 100, actual: null, bought: false, haveIt: false })
    assert.equal((await c.put('/shopping', { items: [item('a', 'Rice'), item('b', 'Salt')] })).status, 204)
    assert.equal((await c.put('/pantry', { items: ['Rice', 'Salt'] })).status, 204)
    assert.equal((await c.put('/saved', { ids: ['one', 'two'] })).status, 204)
    // Make the database refuse the second row of the next write.
    await t.db.query(`alter table shopping_items add constraint boom check (name <> 'BOOM')`)
    await t.db.query(`alter table pantry_items add constraint boom check (name <> 'BOOM')`)
    await t.db.query(`alter table saved_items add constraint boom check (item_id <> 'BOOM')`)
    await t.db.query(`alter table meal_plan_ingredients add constraint boom check (name_en <> 'BOOM')`)
    try {
      const muted = console.error
      console.error = () => {}
      try {
        const r = await c.put('/shopping', { items: [item('x', 'Flour'), item('y', 'BOOM')] })
        assert.equal(r.status, 500)
        assert.deepEqual(r.body, { error: 'Something went wrong on our side.', code: 'server_error' })
        assert.equal((await c.put('/pantry', { items: ['Flour', 'BOOM'] })).status, 500)
        assert.equal((await c.put('/saved', { ids: ['three', 'BOOM'] })).status, 500)
        assert.equal((await c.put('/meal-plan', { recipeId: 'r', receiptTotal: 1, ingredients: [{ id: 'i', name: { en: 'BOOM', sw: '' }, qty: '', group: 'Pantry', price: 1, atHome: false }] })).status, 500)
      } finally { console.error = muted }
    } finally {
      for (const table of ['shopping_items', 'pantry_items', 'saved_items', 'meal_plan_ingredients']) await t.db.query(`alter table ${table} drop constraint boom`)
    }
    const b = (await c.get<{ food: { shopping: { name: string }[]; pantry: string[]; recipeId?: string }; saved: string[] }>('/bootstrap')).body
    assert.deepEqual(b.food.shopping.map((i) => i.name), ['Rice', 'Salt'])
    assert.deepEqual(b.food.pantry, ['Rice', 'Salt'])
    assert.deepEqual(b.saved, ['one', 'two'])
    assert.equal(b.food.recipeId, undefined, 'the meal plan row must roll back with its ingredients')
  })

  it('replace-all writes from the same account at the same moment do not collide', async () => {
    const c = await t.signIn('+255712111005')
    const item = (id: string) => ({ id, name: `Item ${id}`, qty: '1', group: 'Pantry', estimate: 100, actual: null, bought: false, haveIt: false })
    const lists = Array.from({ length: 8 }, (_, n) => ['a', 'b', 'c', `x${n}`].map(item))
    const replies = await Promise.all([...lists.map((items) => c.put('/shopping', { items })), ...lists.map((_, n) => c.put('/saved', { ids: ['a', 'b', `s${n}`] }))])
    assert.deepEqual([...new Set(replies.map((r) => r.status))], [204])
    const b = (await c.get<{ food: { shopping: { id: string }[] }; saved: string[] }>('/bootstrap')).body
    // Whichever request ran last, the stored list is exactly one of the lists sent, never a mix.
    assert.ok(lists.some((l) => JSON.stringify(l.map((i) => i.id)) === JSON.stringify(b.food.shopping.map((i) => i.id))), JSON.stringify(b.food.shopping))
    assert.equal(b.saved.length, 3)
  })

  it('a new member is not sharing with any clinic until they say so', async () => {
    const c = await t.signIn('+255712111006')
    const id = (await c.get<{ user: { id: string } }>('/me')).body.user.id
    assert.deepEqual((await c.get<{ sharing: unknown }>('/bootstrap')).body.sharing, { recipient: 'Demo clinic', fields: [], reviewDate: '', active: false })
    assert.equal(await count(t.db, 'clinic_shares where patient_id = $1', [id]), 0)
    const clinician = await t.demo('clinician')
    assert.equal((await clinician.get(`/clinic/patients/${id}`)).status, 403)
  })

  it('a queued review request can be sent again and becomes delivered once', async () => {
    const neema = await t.demo('neema')
    const body = { id: 'rvq', activity: 'Short walk', changed: 'Stiff', noticed: '', note: '' }
    assert.equal((await neema.post('/reviews', { ...body, status: 'queued' })).status, 201)
    assert.equal((await neema.post('/reviews', { ...body, changed: 'Edited later', status: 'delivered' })).status, 201)
    assert.deepEqual((await t.db.query(`select status, changed from review_requests where id = 'rvq'`)).rows, [{ status: 'delivered', changed: 'Stiff' }])
  })

  it('deleting the account erases every row and ends the session', async () => {
    const c = await t.signIn('+255712111004')
    const id = (await c.get<{ user: { id: string } }>('/me')).body.user.id
    await c.put('/activities/a1', activity)
    await c.put('/reminders/r1', reminder)
    await c.put('/shopping', { items: [{ id: 's', name: 'Rice', qty: '1', group: 'Pantry', estimate: null, actual: null, bought: false, haveIt: false }] })
    await c.post('/chat/messages', { id: 'm', from: 'user', text: 'hello' })
    await c.put('/sharing', { recipient: 'Demo clinic', fields: ['Review requests'], reviewDate: null, active: true })
    await c.post('/reviews', { id: 'rv', activity: 'Walk', changed: 'Sore', noticed: '', note: '' })
    await c.post('/data-requests', { kind: 'deletion' })
    const clinician = await t.demo('clinician')
    assert.equal((await clinician.get(`/clinic/patients/${id}`)).status, 200)
    assert.ok(await count(t.db, 'access_log where subject = $1', [id]) > 0)

    // Needs the explicit confirmation.
    assert.equal((await c.post('/account/delete', {})).status, 400)
    assert.equal((await c.post('/account/delete', { confirm: 'yes' })).status, 400)
    assert.equal(await count(t.db, 'accounts where id = $1', [id]), 1)

    const exported = await c.get<{ contact: Record<string, unknown>; reviews: unknown[] }>('/account/export')
    assert.equal(exported.body.contact.phone, '+255712111004')
    assert.equal(exported.body.contact.has_password, true)
    assert.ok(!JSON.stringify(exported.body).includes('scrypt$'), 'the password hash is never exported')
    assert.equal(exported.body.reviews.length, 1)

    const r = await c.post('/account/delete', { confirm: 'DELETE' })
    assert.equal(r.status, 200)
    assert.equal((await c.get('/me')).status, 401)

    const tables = (await t.db.query<{ table_name: string; column_name: string }>(
      `select table_name, column_name from information_schema.columns where table_schema = 'public' and column_name in ('account_id','patient_id','patient','subject','actor','author_id','created_by','owner_id')`)).rows
    assert.ok(tables.length > 25)
    for (const { table_name, column_name } of tables) assert.equal(await count(t.db, `${table_name} where ${column_name} = $1`, [id]), 0, `${table_name}.${column_name}`)
    assert.equal(await count(t.db, 'accounts where id = $1', [id]), 0)
    assert.equal(await count(t.db, `account_contacts where contact = '+255712111004'`), 0)
    assert.equal(await count(t.db, 'deletion_log'), 1)
    // Other people's records are untouched.
    assert.equal(await count(t.db, 'activities where account_id = $1', [aliceId]), 1)
    assert.equal((await clinician.get(`/clinic/patients/${id}`)).status, 403)
  })
})
