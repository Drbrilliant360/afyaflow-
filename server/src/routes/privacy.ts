/** Data rights: a copy of the record, correction and deletion requests, real erasure, and who has opened the record. */
import { Router } from 'express'
import type { Config } from '../config.ts'
import { q, tx, type Db } from '../db/pool.ts'
import { ApiError, forbidden } from '../lib/errors.ts'
import { clearSessionCookie, user } from '../services/auth.ts'
import { h } from '../lib/http.ts'
import { memberCare, memberRecord, memberReviews, readPlan, readSharing } from '../services/record.ts'
import { removeObjects, type ObjectStore } from '../services/storage.ts'
import { literal, object, oneOf, optional, parse, str } from '../lib/validate.ts'

const requestSchema = object({ kind: oneOf(['copy', 'correction', 'deletion']), detail: optional(str({ max: 2000 })) })
const deleteSchema = object({ confirm: literal('DELETE') })

export function privacyRoutes(db: Db, config: Config, store: ObjectStore | null = null): Router {
  const r = Router()

  r.get('/data-requests', h(async (_req, res) => {
    const rows = await q<{ id: string; kind: string; detail: string; status: string; created_at: Date; completed_at: Date | null }>(db,
      'select id::text, kind, detail, status, created_at, completed_at from data_requests where account_id = $1 order by created_at desc limit 100', [user(res).id])
    res.json({ requests: rows.map((d) => ({ id: d.id, kind: d.kind, detail: d.detail, status: d.status, createdAt: d.created_at.toISOString(), completedAt: d.completed_at?.toISOString() ?? null })) })
  }))

  /**
   * Records the request. A correction needs a person to act on it. A copy can be
   * fetched straight away from GET /account/export; deletion is carried out by
   * POST /account/delete after explicit confirmation.
   */
  r.post('/data-requests', h(async (req, res) => {
    const u = user(res), b = parse(requestSchema, req.body)
    if (b.kind === 'correction' && !b.detail) throw new ApiError(400, 'validation_failed', 'detail is required')
    const rows = await q<{ id: string; status: string }>(db, 'insert into data_requests (account_id, kind, detail) values ($1,$2,$3) returning id::text, status', [u.id, b.kind, b.detail ?? ''])
    res.status(201).json({ id: rows[0].id, kind: b.kind, status: rows[0].status })
  }))

  /** Everything stored about the signed-in account, as JSON. Completes any open copy request. */
  r.get('/account/export', h(async (_req, res) => {
    const u = user(res)
    const [record, plan, sharing, reviews, care, sessions, prices, consentEvents, access, requests, contact, uploads] = await Promise.all([
      memberRecord(db, u.id), readPlan(db, u.id), readSharing(db, u.id), memberReviews(db, u.id), memberCare(db, u.id),
      q(db, 'select routine_id, minutes_done, partial, created_at from session_logs where account_id = $1 order by created_at', [u.id]),
      q(db, `select area, to_char(observed_on,'YYYY-MM-DD') as observed_on, quantity, price, source, status from price_reports where account_id = $1 order by created_at`, [u.id]),
      q(db, 'select choice, granted, created_at from consent_events where account_id = $1 order by created_at', [u.id]),
      q(db, 'select action, resource, outcome, created_at from access_log where subject = $1 order by created_at', [u.id]),
      q(db, 'select kind, detail, status, created_at, completed_at from data_requests where account_id = $1 order by created_at', [u.id]),
      // The phone number and when the password last changed. The password hash and lockout counters are never exported.
      q(db, 'select contact as phone, verified_at, password_hash is not null as has_password, password_changed_at from account_contacts where account_id = $1', [u.id]),
      // Stored photos are listed here; the images themselves are fetched from GET /uploads/receipts.
      q(db, `select id::text, purpose, content_type, size, created_at from uploads where account_id = $1 and status = 'ready' order by created_at`, [u.id]),
    ])
    await db.query(`update data_requests set status = 'completed', completed_at = now() where account_id = $1 and kind = 'copy' and status in ('received','in_progress')`, [u.id])
    res.setHeader('Content-Disposition', 'attachment; filename="afyaflow-record.json"')
    res.json({ exportedAt: new Date().toISOString(), account: { id: u.id, role: u.role, displayName: u.displayName }, contact: contact[0] ?? null, record, recovery: plan, sharing, reviews, care, sessions, priceReports: prices, consentHistory: consentEvents, clinicAccess: access, dataRequests: requests, uploads })
  }))

  /** Who at a clinic opened or changed this member's record, and when. */
  r.get('/access-log', h(async (_req, res) => {
    const rows = await q<{ action: string; resource: string; outcome: string; created_at: Date; clinic: string | null }>(db,
      `select l.action, l.resource, l.outcome, l.created_at, c.name as clinic from access_log l left join clinics c on c.id = l.clinic_id
       where l.subject = $1 order by l.created_at desc limit 200`, [user(res).id])
    res.json({ entries: rows.map((e) => ({ action: e.action, resource: e.resource, outcome: e.outcome, clinic: e.clinic ?? '', at: e.created_at.toISOString() })) })
  }))

  /**
   * Erases the account. Every table that holds the member's rows references
   * accounts with ON DELETE CASCADE, so one delete in one transaction removes
   * the phone number and password hash, activity, care records, sessions and requests together.
   * Uploaded photos live in object storage, outside that transaction: their keys
   * are read first and the objects removed straight after the commit. That step
   * is best effort and logged, so a storage outage cannot block an erasure.
   */
  r.post('/account/delete', h(async (req, res) => {
    const u = user(res)
    parse(deleteSchema, req.body)
    if (u.demo) throw forbidden('demo_account', 'The fictional demo accounts cannot be deleted. Reset them with npm run db:seed.')
    const objects = await tx(db, async (c) => {
      const keys = await c.query<{ key: string }>('select key from uploads where account_id = $1', [u.id])
      await c.query('delete from access_log where subject = $1', [u.id])
      await c.query(`update access_log set actor = 'deleted-account' where actor = $1`, [u.id])
      await c.query('delete from accounts where id = $1', [u.id])
      await c.query('insert into deletion_log (role) values ($1)', [u.role])
      return keys.rows.map((k) => k.key)
    })
    await removeObjects(store, objects, 'Account deletion')
    clearSessionCookie(res, config)
    res.json({ ok: true, deleted: true })
  }))

  return r
}
