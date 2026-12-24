import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import type { StorageConfig } from '../src/config.ts'
import { createObjectStore, type ObjectStore } from '../src/services/storage.ts'
import { count, start, type Client, type Harness } from './helpers.ts'

const STORAGE: StorageConfig = { endpoint: 'https://storage.test', region: 'us-east-2', accessKeyId: 'test', secretAccessKey: 'test', bucket: 'uploads', maxBytes: 5 * 1024 * 1024, maxPerAccount: 20, uploadUrlTtlSeconds: 300, viewUrlTtlSeconds: 300 }

/** An in-memory bucket. `put` plays the browser's direct upload. */
function fakeStore() {
  const objects = new Map<string, { size: number; contentType: string }>()
  const signed: { key: string; contentType: string; maxBytes: number; expiresInSeconds: number }[] = []
  const store: ObjectStore = {
    async signUpload(key, o) { signed.push({ key, ...o }); return { method: 'POST', url: 'https://storage.test/uploads', fields: { key, 'Content-Type': o.contentType, Policy: 'signed' } } },
    async head(key) { return objects.get(key) ?? null },
    async viewUrl(key, expiresInSeconds) { return `https://storage.test/uploads/${key}?X-Amz-Expires=${expiresInSeconds}&X-Amz-Signature=fake` },
    async remove(key) { objects.delete(key) },
  }
  return { store, objects, signed, put: (key: string, size: number, contentType: string) => objects.set(key, { size, contentType }) }
}

interface Signed { id: string; upload: { method: string; url: string; fields: Record<string, string> }; maxBytes: number; expiresInSeconds: number }
interface Receipt { id: string; contentType: string; size: number; createdAt: string; url: string; urlExpiresInSeconds: number }
const KEY = /^receipts\/([A-Za-z0-9_]+)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/

describe('receipt photos', () => {
  let t: Harness, s: ReturnType<typeof fakeStore>, alice: Client, bob: Client, aliceId: string, bobId: string
  const add = async (c: Client, size = 1234, contentType = 'image/png') => {
    const r = await c.post<Signed>('/uploads/receipts', { contentType, size })
    assert.equal(r.status, 201)
    s.put(r.body.upload.fields.key, size, contentType)
    const done = await c.post<{ receipt: Receipt }>(`/uploads/receipts/${r.body.id}/complete`)
    assert.equal(done.status, 200)
    return { id: r.body.id, key: r.body.upload.fields.key, receipt: done.body.receipt }
  }
  before(async () => {
    s = fakeStore()
    t = await start({ storage: STORAGE }, { store: s.store })
    alice = await t.signIn('+255712444001')
    bob = await t.signIn('+255712444002')
    aliceId = (await alice.get<{ user: { id: string } }>('/me')).body.user.id
    bobId = (await bob.get<{ user: { id: string } }>('/me')).body.user.id
  })
  after(async () => { await t.close() })

  it('needs a member session on every route', async () => {
    const anon = t.client()
    const id = '00000000-0000-4000-8000-000000000000'
    for (const [m, p] of [['POST', '/uploads/receipts'], ['GET', '/uploads/receipts'], ['POST', `/uploads/receipts/${id}/complete`], ['DELETE', `/uploads/receipts/${id}`]] as const) {
      const r = await anon.call(m, p, m === 'POST' ? { contentType: 'image/png', size: 10 } : undefined)
      assert.equal(r.status, 401, `${m} ${p}`)
      assert.equal(r.body.code, 'unauthenticated')
    }
    const clinician = await t.demo('clinician')
    assert.equal((await clinician.post('/uploads/receipts', { contentType: 'image/png', size: 10 })).status, 403)
    assert.equal((await clinician.get('/uploads/receipts')).status, 403)
    assert.equal(s.signed.length, 0)
  })

  it('accepts only JPEG, PNG or WebP up to the size limit', async () => {
    const bad = [
      {}, { contentType: 'image/png' }, { size: 10 },
      { contentType: 'image/gif', size: 10 }, { contentType: 'image/svg+xml', size: 10 }, { contentType: 'text/html', size: 10 }, { contentType: 'application/pdf', size: 10 }, { contentType: 'IMAGE/PNG', size: 10 },
      { contentType: 'image/png', size: 0 }, { contentType: 'image/png', size: -1 }, { contentType: 'image/png', size: 1.5 }, { contentType: 'image/png', size: '10' }, { contentType: 'image/png', size: STORAGE.maxBytes + 1 },
    ]
    for (const body of bad) {
      const r = await alice.post('/uploads/receipts', body)
      assert.equal(r.status, 400, JSON.stringify(body))
      assert.equal(r.body.code, 'validation_failed')
    }
    assert.equal(s.signed.length, 0)
    assert.equal(await count(t.db, 'uploads'), 0)
    assert.equal((await alice.post('/uploads/receipts/not-a-uuid/complete')).status, 400)
    assert.equal((await alice.del('/uploads/receipts/not-a-uuid')).status, 400)
  })

  it('signs an upload under a key the server chose for the caller, with the type and size limit bound in', async () => {
    const before = s.signed.length
    // A client-supplied key, account or purpose is not part of the contract and is ignored.
    const r = await alice.post<Signed>('/uploads/receipts', { contentType: 'image/jpeg', size: STORAGE.maxBytes, key: `receipts/${bobId}/evil.jpg`, accountId: bobId, account_id: bobId, purpose: 'avatar' })
    assert.equal(r.status, 201)
    const signed = s.signed[before]
    assert.match(signed.key, KEY)
    assert.equal(KEY.exec(signed.key)?.[1], aliceId)
    assert.ok(signed.key.endsWith('.jpg'))
    assert.deepEqual({ contentType: signed.contentType, maxBytes: signed.maxBytes, expiresInSeconds: signed.expiresInSeconds }, { contentType: 'image/jpeg', maxBytes: STORAGE.maxBytes, expiresInSeconds: 300 })
    assert.equal(r.body.upload.fields.key, signed.key)
    assert.equal(r.body.maxBytes, STORAGE.maxBytes)
    assert.equal(await count(t.db, `uploads where account_id = $1 and key = $2 and status = 'pending' and purpose = 'receipt'`, [aliceId, signed.key]), 1)
    assert.equal(await count(t.db, 'uploads where account_id = $1', [bobId]), 0)

    // Not listed, and not completable, until the object is really in the bucket.
    assert.equal((await alice.get<{ receipts: Receipt[] }>('/uploads/receipts')).body.receipts.length, 0)
    const early = await alice.post(`/uploads/receipts/${r.body.id}/complete`)
    assert.equal(early.status, 409)
    assert.equal(early.body.code, 'upload_missing')
    assert.equal((await alice.del(`/uploads/receipts/${r.body.id}`)).status, 204)
  })

  it('lists a completed receipt with a short-lived view URL and the stored size', async () => {
    const r = await alice.post<Signed>('/uploads/receipts', { contentType: 'image/webp', size: 2000 })
    s.put(r.body.upload.fields.key, 1800, 'image/webp')
    const done = await alice.post<{ receipt: Receipt }>(`/uploads/receipts/${r.body.id}/complete`)
    assert.equal(done.status, 200)
    assert.equal(done.body.receipt.size, 1800)
    // Completing twice is harmless.
    assert.equal((await alice.post(`/uploads/receipts/${r.body.id}/complete`)).status, 200)
    const list = await alice.get<{ receipts: Receipt[]; maxBytes: number; maxCount: number }>('/uploads/receipts')
    assert.equal(list.status, 200)
    assert.equal(list.body.receipts.length, 1)
    const got = list.body.receipts[0]
    assert.deepEqual({ id: got.id, contentType: got.contentType, size: got.size, ttl: got.urlExpiresInSeconds }, { id: r.body.id, contentType: 'image/webp', size: 1800, ttl: 300 })
    assert.ok(got.url.includes(`/receipts/${aliceId}/`) && got.url.includes('X-Amz-Expires=300'))
    assert.ok(!('key' in got))
    assert.equal(list.headers.get('cache-control'), 'no-store')
    assert.equal((await alice.del(`/uploads/receipts/${r.body.id}`)).status, 204)
  })

  it('rejects and removes an object that is too large or not the signed type', async () => {
    for (const [size, type] of [[STORAGE.maxBytes + 1, 'image/png'], [500, 'text/html']] as const) {
      const r = await alice.post<Signed>('/uploads/receipts', { contentType: 'image/png', size: 500 })
      const key = r.body.upload.fields.key
      s.put(key, size, type)
      const done = await alice.post(`/uploads/receipts/${r.body.id}/complete`)
      assert.equal(done.status, 400)
      assert.equal(done.body.code, 'upload_rejected')
      assert.ok(!s.objects.has(key))
      assert.equal(await count(t.db, 'uploads where key = $1', [key]), 0)
    }
  })

  it('keeps one member out of another member\'s receipts', async () => {
    const a = await add(alice)
    assert.equal((await bob.get<{ receipts: Receipt[] }>('/uploads/receipts')).body.receipts.length, 0)
    const del = await bob.del(`/uploads/receipts/${a.id}`)
    assert.equal(del.status, 404)
    assert.equal(del.body.code, 'not_found')
    assert.equal((await bob.post(`/uploads/receipts/${a.id}/complete`)).status, 404)
    assert.ok(s.objects.has(a.key))
    assert.equal(await count(t.db, 'uploads where id = $1', [a.id]), 1)
    // Bob's own receipt lands under his own prefix.
    const b = await add(bob)
    assert.equal(KEY.exec(b.key)?.[1], bobId)
    assert.deepEqual((await alice.get<{ receipts: Receipt[] }>('/uploads/receipts')).body.receipts.map((x) => x.id), [a.id])
    assert.deepEqual((await bob.get<{ receipts: Receipt[] }>('/uploads/receipts')).body.receipts.map((x) => x.id), [b.id])

    // The owner removes it: object and row both go.
    assert.equal((await alice.del(`/uploads/receipts/${a.id}`)).status, 204)
    assert.ok(!s.objects.has(a.key))
    assert.equal(await count(t.db, 'uploads where id = $1', [a.id]), 0)
    assert.equal((await alice.del(`/uploads/receipts/${a.id}`)).status, 404)
    assert.ok(s.objects.has(b.key))
    assert.equal((await bob.del(`/uploads/receipts/${b.id}`)).status, 204)
  })

  it('caps how many photos an account keeps and forgets abandoned uploads', async () => {
    const small = fakeStore()
    const tt = await start({ storage: { ...STORAGE, maxPerAccount: 2 } }, { store: small.store })
    try {
      const c = await tt.signIn('+255712444003')
      const first = await c.post<Signed>('/uploads/receipts', { contentType: 'image/png', size: 10 })
      assert.equal((await c.post('/uploads/receipts', { contentType: 'image/png', size: 10 })).status, 201)
      const third = await c.post('/uploads/receipts', { contentType: 'image/png', size: 10 })
      assert.equal(third.status, 409)
      assert.equal(third.body.code, 'upload_limit')
      // An upload signed over an hour ago and never completed is dropped, with anything that did land.
      small.put(first.body.upload.fields.key, 10, 'image/png')
      await tt.db.query(`update uploads set created_at = now() - interval '2 hours' where id = $1`, [first.body.id])
      assert.equal((await c.post('/uploads/receipts', { contentType: 'image/png', size: 10 })).status, 201)
      assert.ok(!small.objects.has(first.body.upload.fields.key))
      assert.equal(await count(tt.db, 'uploads where id = $1', [first.body.id]), 0)
    } finally { await tt.close() }
  })

  it('removes the objects when the account is deleted, and lists them in the export', async () => {
    const c = await t.signIn('+255712444004')
    const mine = [await add(c), await add(c, 99, 'image/jpeg')]
    const other = await add(bob)
    const exported = await c.get<{ uploads: { id: string; purpose: string }[] }>('/account/export')
    assert.deepEqual(exported.body.uploads.map((u) => u.id).sort(), mine.map((m) => m.id).sort())
    assert.equal((await c.post('/account/delete', { confirm: 'DELETE' })).status, 200)
    for (const m of mine) assert.ok(!s.objects.has(m.key))
    assert.equal(await count(t.db, 'uploads where key = any($1)', [mine.map((m) => m.key)]), 0)
    assert.ok(s.objects.has(other.key))
  })

  it('still deletes the account when storage fails', async () => {
    const broken = fakeStore()
    broken.store.remove = async () => { throw new Error('storage down') }
    const tt = await start({ storage: STORAGE }, { store: broken.store })
    try {
      const c = await tt.signIn('+255712444005')
      const r = await c.post<Signed>('/uploads/receipts', { contentType: 'image/png', size: 10 })
      broken.put(r.body.upload.fields.key, 10, 'image/png')
      assert.equal((await c.post(`/uploads/receipts/${r.body.id}/complete`)).status, 200)
      const errors: unknown[] = []
      const orig = console.error
      console.error = (...a: unknown[]) => { errors.push(a.join(' ')) }
      try { assert.equal((await c.post('/account/delete', { confirm: 'DELETE' })).status, 200) } finally { console.error = orig }
      assert.equal(await count(tt.db, 'uploads'), 0)
      assert.equal(errors.length, 1)
      assert.match(String(errors[0]), /Account deletion: 1 of 1 stored object\(s\) could not be removed/)
      assert.ok(!String(errors[0]).includes('receipts/'))
    } finally { await tt.close() }
  })

  it('answers 503 storage_unavailable when storage is not configured', async () => {
    assert.equal(createObjectStore(null), null)
    const tt = await start()
    try {
      const c = await tt.signIn('+255712444006')
      for (const r of [await c.post('/uploads/receipts', { contentType: 'image/png', size: 10 }), await c.get('/uploads/receipts'), await c.del('/uploads/receipts/00000000-0000-4000-8000-000000000000')]) {
        assert.equal(r.status, 503)
        assert.equal(r.body.code, 'storage_unavailable')
      }
    } finally { await tt.close() }
  })

  it('signs real URLs offline: path-style, the bucket and key in the policy, nothing contacted', async () => {
    const real = createObjectStore(STORAGE) as ObjectStore
    const key = `receipts/${aliceId}/11111111-1111-4111-8111-111111111111.png`
    const up = await real.signUpload(key, { contentType: 'image/png', maxBytes: STORAGE.maxBytes, expiresInSeconds: 300 })
    assert.equal(up.method, 'POST')
    assert.equal(up.url, 'https://storage.test/uploads')
    if (up.method !== 'POST') return
    assert.equal(up.fields.key, key)
    assert.equal(up.fields['Content-Type'], 'image/png')
    const policy = JSON.parse(Buffer.from(up.fields.Policy, 'base64').toString()) as { conditions: unknown[] }
    assert.ok(policy.conditions.some((c) => Array.isArray(c) && c[0] === 'content-length-range' && c[1] === 1 && c[2] === STORAGE.maxBytes))
    const view = new URL(await real.viewUrl(key, 300))
    assert.equal(view.host, 'storage.test')
    assert.equal(view.pathname, `/uploads/${key}`)
    assert.equal(view.searchParams.get('X-Amz-Expires'), '300')
  })
})
