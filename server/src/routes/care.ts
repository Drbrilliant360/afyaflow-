/** The member's side of clinic follow-up: their own plan (read-only), review requests, messages and appointments. */
import { Router } from 'express'
import { one, q, tx, type Db } from '../db/pool.ts'
import { conflict, notFound } from '../lib/errors.ts'
import { requireRole, user } from '../services/auth.ts'
import { h, param } from '../lib/http.ts'
import { memberCare, memberReviews, readPlan } from '../services/record.ts'
import { bool, id, object, oneOf, optional, parse, str } from '../lib/validate.ts'

const reviewSchema = object({
  id: id(), activity: str({ min: 1, max: 160 }), changed: str({ min: 1, max: 2000 }), noticed: str({ max: 160 }), note: str({ max: 2000 }),
  status: optional(oneOf(['queued', 'delivered', 'failed'])), urgent: optional(bool()),
})
// A member can only report how sending went. 'reviewed', owner and decision belong to the clinic.
const reviewPatch = object({ status: oneOf(['queued', 'delivered', 'failed']) })
const appointmentPatch = object({ confirmation: oneOf(['confirmed', 'declined']) })

export function careRoutes(db: Db): Router {
  const r = Router()

  /** Members read their own plan and nobody else's; there is no patient id to pass. */
  r.get('/recovery', h(async (_req, res) => {
    const u = requireRole(res, 'member')
    const plan = await readPlan(db, u.id)
    if (!plan) throw notFound('No recovery plan has been assigned.')
    res.json(plan)
  }))

  r.get('/reviews', h(async (_req, res) => {
    res.json({ reviews: await memberReviews(db, requireRole(res, 'member').id) })
  }))

  /** Sent to the clinic the member is sharing with. The patient is always the signed-in member. */
  r.post('/reviews', h(async (req, res) => {
    const u = requireRole(res, 'member'), b = parse(reviewSchema, req.body)
    await tx(db, async (c) => {
      const share = await one<{ clinic_id: string }>(c, 'select clinic_id from clinic_shares where patient_id = $1 and active order by updated_at desc limit 1', [u.id])
      if (!share) throw conflict('no_active_sharing', 'You are not sharing with a clinic, so this request was not sent.')
      const out = await c.query('insert into review_requests (id, patient, clinic_id, activity, changed, noticed, note, status, urgent) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict (patient, id) do nothing',
        [b.id, u.id, share.clinic_id, b.activity, b.changed, b.noticed, b.note, b.status ?? 'delivered', b.urgent ?? false])
      // Sending again (a retry, or a request queued while offline) only moves the delivery status forward.
      if (!out.rowCount) await c.query(`update review_requests set status = $3 where patient = $1 and id = $2 and status in ('queued','failed')`, [u.id, b.id, b.status ?? 'delivered'])
      if (out.rowCount) await c.query(`update recovery_plans set status = 'awaiting', updated_at = now() where account_id = $1`, [u.id])
    })
    res.status(201).json({ ok: true })
  }))

  r.patch('/reviews/:id', h(async (req, res) => {
    const u = requireRole(res, 'member'), b = parse(reviewPatch, req.body), key = parse(id(), param(req, 'id'))
    // A request the clinic has already reviewed is closed to the member.
    const out = await db.query(`update review_requests set status = $3 where patient = $1 and id = $2 and status <> 'reviewed'`, [u.id, key, b.status])
    if (out.rowCount === 0) throw notFound()
    res.status(204).end()
  }))

  r.get('/care', h(async (_req, res) => { res.json(await memberCare(db, user(res).id)) }))

  r.patch('/appointments/:id', h(async (req, res) => {
    const u = user(res), b = parse(appointmentPatch, req.body), key = parse(id(), param(req, 'id'))
    const rows = await q(db, 'update clinic_appointments set confirmation = $3 where patient_id = $1 and id = $2 returning id', [u.id, key, b.confirmation])
    if (rows.length === 0) throw notFound()
    res.status(204).end()
  }))

  return r
}
