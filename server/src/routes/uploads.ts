/**
 * Receipt photos for the shopping list.
 *
 *   POST   /uploads/receipts               sign a direct upload (type and size checked; the server picks the key)
 *   POST   /uploads/receipts/:id/complete  confirm the object arrived; only then is it listed
 *   GET    /uploads/receipts               the caller's receipts, each with a short-lived view URL
 *   DELETE /uploads/receipts/:id           removes the object and the row
 *
 * Every query is scoped to the session's account. Someone else's id answers 404, the same as an id that does not exist.
 */
import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import type { Config } from '../config.ts'
import { one, q, type Db } from '../db/pool.ts'
import { ApiError, conflict, notFound } from '../lib/errors.ts'
import { h, limiter, param } from '../lib/http.ts'
import { int, object, oneOf, parse, str } from '../lib/validate.ts'
import { requireRole } from '../services/auth.ts'
import { removeObjects, type ObjectStore } from '../services/storage.ts'

const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const
const CONTENT_TYPES = Object.keys(TYPES) as (keyof typeof TYPES)[]
const uuid = () => str({ min: 36, max: 36, pattern: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/ })
/** A signed upload that was never completed is forgotten after this long. */
const PENDING_TTL = '1 hour'

interface Row { id: string; key: string; content_type: string; size: number; status: string; created_at: Date }

/** Object keys are built here and nowhere else: purpose / account / random id. Nothing from the request goes into one. */
export const receiptKey = (accountId: string, contentType: keyof typeof TYPES) => `receipts/${accountId}/${randomUUID()}.${TYPES[contentType]}`

export function uploadRoutes(db: Db, config: Config, store: ObjectStore | null): Router {
  const r = Router()
  const take = limiter(config.rate.uploadPerAccount)
  const limits = { maxBytes: config.storage?.maxBytes ?? 5 * 1024 * 1024, maxPerAccount: config.storage?.maxPerAccount ?? 20, uploadTtl: config.storage?.uploadUrlTtlSeconds ?? 300, viewTtl: config.storage?.viewUrlTtlSeconds ?? 300 }
  const signSchema = object({ contentType: oneOf(CONTENT_TYPES), size: int(1, limits.maxBytes) })
  const need = (): ObjectStore => { if (!store) throw new ApiError(503, 'storage_unavailable', 'File storage is not set up on this server.'); return store }
  const dto = async (s: ObjectStore, u: Row) => ({ id: u.id, contentType: u.content_type, size: u.size, createdAt: u.created_at.toISOString(), url: await s.viewUrl(u.key, limits.viewTtl), urlExpiresInSeconds: limits.viewTtl })
  const own = (accountId: string, id: unknown) => one<Row>(db, `select id::text, key, content_type, size, status, created_at from uploads where id = $1 and account_id = $2 and purpose = 'receipt'`, [parse(uuid(), id), accountId])

  r.post('/uploads/receipts', h(async (req, res) => {
    const u = requireRole(res, 'member'), s = need()
    const b = parse(signSchema, req.body)
    take(u.id, 'rate_limited', 'Too many uploads. Try again later.')
    // Signed uploads that were abandoned: drop the rows and anything that did land.
    const stale = await q<{ key: string }>(db, `delete from uploads where account_id = $1 and status = 'pending' and created_at < now() - interval '${PENDING_TTL}' returning key`, [u.id])
    await removeObjects(s, stale.map((x) => x.key), 'Abandoned upload clean-up')
    const have = await one<{ n: number }>(db, 'select count(*)::int as n from uploads where account_id = $1', [u.id])
    if ((have?.n ?? 0) >= limits.maxPerAccount) throw conflict('upload_limit', `You can keep up to ${limits.maxPerAccount} receipt photos. Remove one to add another.`)

    const key = receiptKey(u.id, b.contentType)
    const upload = await s.signUpload(key, { contentType: b.contentType, maxBytes: limits.maxBytes, expiresInSeconds: limits.uploadTtl })
    const row = await one<{ id: string }>(db, `insert into uploads (account_id, key, content_type, size, purpose) values ($1,$2,$3,$4,'receipt') returning id::text`, [u.id, key, b.contentType, b.size])
    res.status(201).json({ id: row?.id, upload, maxBytes: limits.maxBytes, expiresInSeconds: limits.uploadTtl })
  }))

  r.post('/uploads/receipts/:id/complete', h(async (req, res) => {
    const u = requireRole(res, 'member'), s = need()
    const row = await own(u.id, param(req, 'id'))
    if (!row) throw notFound()
    if (row.status !== 'ready') {
      const stored = await s.head(row.key)
      if (!stored) throw conflict('upload_missing', 'The file has not arrived yet. Upload it, then try again.')
      // The signed policy already enforces both; this catches a store that did not.
      if (stored.size > limits.maxBytes || stored.contentType !== row.content_type) {
        await removeObjects(s, [row.key], 'Rejected upload')
        await db.query('delete from uploads where id = $1 and account_id = $2', [row.id, u.id])
        throw new ApiError(400, 'upload_rejected', 'That file is not an accepted image or is too large.')
      }
      await db.query(`update uploads set status = 'ready', size = $3 where id = $1 and account_id = $2`, [row.id, u.id, stored.size])
      row.size = stored.size
    }
    res.json({ receipt: await dto(s, row) })
  }))

  r.get('/uploads/receipts', h(async (_req, res) => {
    const u = requireRole(res, 'member'), s = need()
    const rows = await q<Row>(db, `select id::text, key, content_type, size, status, created_at from uploads where account_id = $1 and purpose = 'receipt' and status = 'ready' order by created_at desc limit 50`, [u.id])
    res.json({ receipts: await Promise.all(rows.map((x) => dto(s, x))), maxBytes: limits.maxBytes, maxCount: limits.maxPerAccount })
  }))

  r.delete('/uploads/receipts/:id', h(async (req, res) => {
    const u = requireRole(res, 'member'), s = need()
    const row = await own(u.id, param(req, 'id'))
    if (!row) throw notFound()
    // Object first: if storage fails the row stays, so the photo is still listed and can be removed again.
    await s.remove(row.key)
    await db.query('delete from uploads where id = $1 and account_id = $2', [row.id, u.id])
    res.status(204).end()
  }))

  return r
}
