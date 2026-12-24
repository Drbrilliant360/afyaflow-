/**
 * Clinic workspace. Every route needs a clinician session, membership of a
 * clinic, and — for anything about one patient — that patient's active sharing
 * consent. Each read and write of a patient's record is written to access_log.
 */
import { Router } from 'express'
import type pg from 'pg'
import { one, q, tx, type Db } from '../db/pool.ts'
import { conflict, notFound } from '../lib/errors.ts'
import { user, type SessionUser } from '../services/auth.ts'
import { clinicOf, logAccess, requireShare } from '../services/access.ts'
import { h, param } from '../lib/http.ts'
import { APPOINTMENT_SELECT, appointmentDto, MESSAGE_SELECT, messageDto, readPlan, REVIEW_COLUMNS, reviewDto, type ReviewRow } from '../services/record.ts'
import { array, bool, date, id, int, nullable, object, oneOf, optional, orNull, parse, partial, str, time, uniqueBy } from '../lib/validate.ts'

const patientId = () => str({ min: 1, max: 40, pattern: /^[A-Za-z0-9_-]+$/ })

const planSchema = object({
  exercises: uniqueBy(array(object({
    id: id(), name: str({ min: 1, max: 120 }), minutes: nullable(int(1, 240)), reps: nullable(str({ max: 80 })),
    instructions: str({ max: 1000 }), stop: str({ max: 500 }),
  }), { min: 1, max: 30 }), (e) => e.id),
  restrictions: str({ max: 2000 }),
  nextReview: orNull(date()),
  reason: str({ min: 1, max: 500 }),
  /** The version the clinician was editing. Sent to detect that someone else approved first. */
  baseVersion: optional(int(0, 100_000)),
})
const reviewPatch = partial({ owner: str({ min: 1, max: 80 }), decision: str({ min: 1, max: 2000 }), status: oneOf(['reviewed']) })
const appointmentSchema = object({ id: id(), patientId: patientId(), date: date(), time: time(), format: oneOf(['In person', 'Phone call']), availability: optional(str({ max: 160 })) })
const appointmentPatch = partial({ date: date(), time: time(), format: oneOf(['In person', 'Phone call']), availability: str({ max: 160 }), confirmation: oneOf(['proposed', 'confirmed', 'declined']) })
const messageSchema = object({ id: id(), patientId: patientId(), text: str({ min: 1, max: 2000 }), urgent: optional(bool()), state: oneOf(['draft', 'sent', 'failed']) })
const messagePatch = partial({ text: str({ min: 1, max: 2000 }), urgent: bool(), state: oneOf(['draft', 'failed']) })

const UNIQUE_VIOLATION = '23505'
const isUnique = (e: unknown) => typeof e === 'object' && e !== null && (e as { code?: string }).code === UNIQUE_VIOLATION

export function clinicRoutes(db: Db): Router {
  const r = Router()
  const ctx = async (u: SessionUser) => ({ u, clinicId: await clinicOf(db, u) })
  /** One access_log row per patient whose rows appear in a list. */
  const logList = async (u: SessionUser, clinicId: string, patients: Iterable<unknown>, resource: string) => {
    for (const pid of new Set(patients)) if (typeof pid === 'string') await logAccess(db, { actor: u.id, clinicId, subject: pid, action: 'read', resource })
  }

  r.get('/patients', h(async (_req, res) => {
    const { u, clinicId } = await ctx(user(res))
    const rows = await q<{ id: string; display_name: string; fields: string[]; review_date: string | null }>(db,
      `select a.id, a.display_name, s.fields, to_char(s.review_date,'YYYY-MM-DD') as review_date
       from clinic_shares s join accounts a on a.id = s.patient_id where s.clinic_id = $1 and s.active order by a.display_name`, [clinicId])
    await logList(u, clinicId, rows.map((p) => p.id), 'patient-list')
    res.json({ patients: rows.map((p) => ({ id: p.id, displayName: p.display_name, fields: p.fields, reviewDate: p.review_date ?? '' })) })
  }))

  /** One patient's record, limited to the fields they chose to share. */
  r.get('/patients/:pid', h(async (req, res) => {
    const { u, clinicId } = await ctx(user(res)), pid = parse(patientId(), param(req, 'pid'))
    const share = await requireShare(db, db, u, clinicId, pid, 'read', 'record')
    const shares = (field: string) => share.fields.includes(field)
    const [patient, plan, reviews, today, sessions] = await Promise.all([
      one<{ display_name: string }>(db, 'select display_name from accounts where id = $1', [pid]),
      readPlan(db, pid),
      shares('Review requests') ? q<ReviewRow>(db, `select ${REVIEW_COLUMNS} from review_requests where patient = $1 and clinic_id = $2 order by created_at desc limit 100`, [pid, clinicId]) : Promise.resolve([]),
      shares('Check-in answers') ? one<{ check_in: string | null; feedback: string | null; updated_at: Date }>(db, 'select check_in, feedback, updated_at from today_sessions where account_id = $1', [pid]) : Promise.resolve(undefined),
      shares('Assigned plan progress') ? q<{ routine_id: string; minutes_done: number; partial: boolean; created_at: Date }>(db, 'select routine_id, minutes_done, partial, created_at from session_logs where account_id = $1 order by created_at desc limit 50', [pid]) : Promise.resolve([]),
    ])
    res.json({
      patient: { id: pid, displayName: patient?.display_name ?? '' },
      sharing: { fields: share.fields, active: true },
      plan,
      reviews: reviews.map(reviewDto),
      checkIn: today ? { checkIn: today.check_in, feedback: today.feedback, at: today.updated_at.toISOString() } : null,
      sessions: sessions.map((s) => ({ routineId: s.routine_id, minutesDone: s.minutes_done, partial: s.partial, at: s.created_at.toISOString() })),
    })
  }))

  r.get('/patients/:pid/plan', h(async (req, res) => {
    const { u, clinicId } = await ctx(user(res)), pid = parse(patientId(), param(req, 'pid'))
    await requireShare(db, db, u, clinicId, pid, 'read', 'plan')
    const plan = await readPlan(db, pid)
    if (!plan) throw notFound('No plan has been approved for this patient.')
    res.json(plan)
  }))

  /**
   * Approve a plan. Writes a new version row with its exercises, retires the
   * previous version (kept, never overwritten) and closes the open requests.
   */
  r.put('/patients/:pid/plan', h(async (req, res) => {
    const { u, clinicId } = await ctx(user(res)), pid = parse(patientId(), param(req, 'pid')), b = parse(planSchema, req.body)
    try {
      await tx(db, async (c) => {
        await requireShare(c, db, u, clinicId, pid, 'approve-plan', 'plan')
        const current = await one<{ id: string; version: number }>(c, `select id::text, version from recovery_plan_versions where patient_id = $1 and state = 'active' for update`, [pid])
        const latest = await one<{ v: number }>(c, 'select coalesce(max(version), 0)::int as v from recovery_plan_versions where patient_id = $1', [pid])
        if (b.baseVersion !== undefined && b.baseVersion !== (current?.version ?? 0)) throw conflict('plan_conflict', 'This plan changed while you were editing. Reload before approving.')
        if (current) await c.query(`update recovery_plan_versions set state = 'retired', retired_at = now() where id = $1`, [current.id])
        const created = await one<{ id: string }>(c,
          `insert into recovery_plan_versions (patient_id, version, state, restrictions, next_review, reason, author_id, author_name) values ($1,$2,'active',$3,$4::date,$5,$6,$7) returning id::text`,
          [pid, (latest?.v ?? 0) + 1, b.restrictions, b.nextReview, b.reason, u.id, u.displayName])
        let pos = 0
        for (const e of b.exercises) {
          await c.query('insert into recovery_plan_exercises (version_id, position, exercise_id, name, minutes, reps, instructions, stop_rule) values ($1,$2,$3,$4,$5,$6,$7,$8)',
            [created?.id, pos++, e.id, e.name, e.minutes, e.reps, e.instructions, e.stop])
        }
        await c.query(`insert into recovery_plans (account_id, status) values ($1, 'ready') on conflict (account_id) do update set status = 'ready', updated_at = now()`, [pid])
        await c.query(`update review_requests set status = 'reviewed', decision = coalesce(decision, $3), owner = coalesce(owner, $4), owner_id = coalesce(owner_id, $5) where patient = $1 and clinic_id = $2 and status <> 'reviewed'`, [pid, clinicId, b.reason, u.displayName, u.id])
      })
    } catch (e) { if (isUnique(e)) throw conflict('plan_conflict', 'This plan changed while you were editing. Reload before approving.'); throw e }
    res.json(await readPlan(db, pid))
  }))

  // ---- review requests -----------------------------------------------------
  r.get('/reviews', h(async (_req, res) => {
    const { u, clinicId } = await ctx(user(res))
    const rows = await q<ReviewRow>(db,
      `select ${REVIEW_COLUMNS.split(', ').map((c) => `r.${c}`).join(', ')} from review_requests r
       join clinic_shares s on s.patient_id = r.patient and s.clinic_id = r.clinic_id and s.active and 'Review requests' = any(s.fields)
       where r.clinic_id = $1 and r.status not in ('queued','failed') order by r.urgent desc, r.created_at desc limit 200`, [clinicId])
    await logList(u, clinicId, rows.map((x) => x.patient), 'reviews')
    res.json({ reviews: rows.map(reviewDto) })
  }))

  r.patch('/patients/:pid/reviews/:id', h(async (req, res) => {
    const { u, clinicId } = await ctx(user(res)), pid = parse(patientId(), param(req, 'pid')), key = parse(id(), param(req, 'id')), b = parse(reviewPatch, req.body)
    await tx(db, async (c) => {
      await requireShare(c, db, u, clinicId, pid, b.decision || b.status ? 'record-decision' : 'assign-reviewer', `review:${key}`)
      const out = await c.query(
        `update review_requests set owner = coalesce($4, owner), decision = coalesce($5, decision), status = coalesce($6, status), owner_id = case when $4::text is null then owner_id else $7 end
         where patient = $1 and id = $2 and clinic_id = $3`, [pid, key, clinicId, b.owner ?? null, b.decision ?? null, b.status ?? null, u.id])
      if (out.rowCount === 0) throw notFound()
    })
    res.status(204).end()
  }))

  // ---- appointments --------------------------------------------------------
  const activePatients = `select patient_id from clinic_shares where clinic_id = $1 and active`

  r.get('/appointments', h(async (_req, res) => {
    const { u, clinicId } = await ctx(user(res))
    const rows = await q(db, `${APPOINTMENT_SELECT} where p.clinic_id = $1 and p.patient_id in (${activePatients}) order by p.date, p.time limit 200`, [clinicId])
    await logList(u, clinicId, rows.map((x) => x.patient_id), 'appointments')
    res.json({ appointments: rows.map(appointmentDto) })
  }))

  /** A proposal. It is not confirmed until the patient accepts it. */
  r.post('/appointments', h(async (req, res) => {
    const { u, clinicId } = await ctx(user(res)), b = parse(appointmentSchema, req.body)
    try {
      await tx(db, async (c) => {
        await requireShare(c, db, u, clinicId, b.patientId, 'propose-appointment', `appointment:${b.id}`)
        await c.query(`insert into clinic_appointments (clinic_id, id, patient_id, date, time, format, availability, created_by) values ($1,$2,$3,$4::date,$5,$6,$7,$8)`,
          [clinicId, b.id, b.patientId, b.date, b.time, b.format, b.availability ?? '', u.id])
      })
    } catch (e) { if (isUnique(e)) throw conflict('already_exists', 'An appointment with this id already exists.'); throw e }
    res.status(201).json({ ok: true, confirmation: 'proposed' })
  }))

  r.patch('/appointments/:id', h(async (req, res) => {
    const { u, clinicId } = await ctx(user(res)), key = parse(id(), param(req, 'id')), b = parse(appointmentPatch, req.body)
    await tx(db, async (c) => {
      const row = await one<{ patient_id: string }>(c, 'select patient_id from clinic_appointments where clinic_id = $1 and id = $2 for update', [clinicId, key])
      if (!row) throw notFound()
      await requireShare(c, db, u, clinicId, row.patient_id, 'update-appointment', `appointment:${key}`)
      await c.query(
        `update clinic_appointments set date = coalesce($3::date, date), time = coalesce($4, time), format = coalesce($5, format), availability = coalesce($6, availability), confirmation = coalesce($7, confirmation)
         where clinic_id = $1 and id = $2`, [clinicId, key, b.date ?? null, b.time ?? null, b.format ?? null, b.availability ?? null, b.confirmation ?? null])
    })
    res.status(204).end()
  }))

  // ---- messages ------------------------------------------------------------
  r.get('/messages', h(async (_req, res) => {
    const { u, clinicId } = await ctx(user(res))
    const rows = await q(db, `${MESSAGE_SELECT} where m.clinic_id = $1 and m.patient_id in (${activePatients}) order by m.created_at desc limit 200`, [clinicId])
    await logList(u, clinicId, rows.map((x) => x.patient_id), 'messages')
    const all = rows.map(messageDto)
    // Urgent escalations are listed apart from routine messages.
    res.json({ routine: all.filter((m) => !m.urgent), urgent: all.filter((m) => m.urgent) })
  }))

  /** Marks a message sent: from then on the patient sees it in the app. */
  const deliver = async (c: pg.PoolClient, clinicId: string, key: string) => {
    await c.query(`update clinic_messages set status = 'sent', sent_at = now(), attempts = attempts + 1, updated_at = now() where clinic_id = $1 and id = $2`, [clinicId, key])
  }

  /** Save a draft, record a failed send, or send. */
  r.post('/messages', h(async (req, res) => {
    const { u, clinicId } = await ctx(user(res)), b = parse(messageSchema, req.body)
    try {
      await tx(db, async (c) => {
        await requireShare(c, db, u, clinicId, b.patientId, b.state === 'sent' ? 'send-message' : 'draft-message', `message:${b.id}`)
        await c.query(`insert into clinic_messages (clinic_id, id, patient_id, author_id, body, urgent, status, attempts) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [clinicId, b.id, b.patientId, u.id, b.text, b.urgent ?? false, b.state === 'sent' ? 'draft' : b.state, b.state === 'failed' ? 1 : 0])
        if (b.state === 'sent') await deliver(c, clinicId, b.id)
      })
    } catch (e) { if (isUnique(e)) throw conflict('already_exists', 'A message with this id already exists.'); throw e }
    res.status(201).json({ ok: true, state: b.state })
  }))

  /** Edit a message that has not been sent. A sent message cannot be changed. */
  r.patch('/messages/:id', h(async (req, res) => {
    const { u, clinicId } = await ctx(user(res)), key = parse(id(), param(req, 'id')), b = parse(messagePatch, req.body)
    await tx(db, async (c) => {
      const row = await one<{ patient_id: string; status: string }>(c, 'select patient_id, status from clinic_messages where clinic_id = $1 and id = $2 for update', [clinicId, key])
      if (!row) throw notFound()
      await requireShare(c, db, u, clinicId, row.patient_id, 'edit-message', `message:${key}`)
      if (row.status === 'sent') throw conflict('already_sent', 'A sent message cannot be changed.')
      await c.query(`update clinic_messages set body = coalesce($3, body), urgent = coalesce($4, urgent), status = coalesce($5, status), attempts = attempts + case when $5 = 'failed' then 1 else 0 end, updated_at = now() where clinic_id = $1 and id = $2`,
        [clinicId, key, b.text ?? null, b.urgent ?? null, b.state ?? null])
    })
    res.status(204).end()
  }))

  /** Send a draft, or retry a failed message. Sending twice does nothing. */
  r.post('/messages/:id/send', h(async (req, res) => {
    const { u, clinicId } = await ctx(user(res)), key = parse(id(), param(req, 'id'))
    await tx(db, async (c) => {
      const row = await one<{ patient_id: string; status: string }>(c, 'select patient_id, status from clinic_messages where clinic_id = $1 and id = $2 for update', [clinicId, key])
      if (!row) throw notFound()
      await requireShare(c, db, u, clinicId, row.patient_id, row.status === 'failed' ? 'retry-message' : 'send-message', `message:${key}`)
      if (row.status !== 'sent') await deliver(c, clinicId, key)
    })
    res.json({ ok: true, state: 'sent' })
  }))

  r.delete('/messages/:id', h(async (req, res) => {
    const { u, clinicId } = await ctx(user(res)), key = parse(id(), param(req, 'id'))
    await tx(db, async (c) => {
      const row = await one<{ patient_id: string; status: string }>(c, 'select patient_id, status from clinic_messages where clinic_id = $1 and id = $2 for update', [clinicId, key])
      if (!row) throw notFound()
      await requireShare(c, db, u, clinicId, row.patient_id, 'delete-message', `message:${key}`)
      if (row.status === 'sent') throw conflict('already_sent', 'A sent message cannot be deleted.')
      await c.query('delete from clinic_messages where clinic_id = $1 and id = $2', [clinicId, key])
    })
    res.status(204).end()
  }))

  return r
}
