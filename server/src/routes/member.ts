/** A member's own profile, preferences, onboarding, consent, sharing, today, progress and chat. */
import { Router } from 'express'
import { one, q, tx, type Db } from '../db/pool.ts'
import { badRequest } from '../lib/errors.ts'
import { user } from '../services/auth.ts'
import { clinicOf, requireShare } from '../services/access.ts'
import { h } from '../lib/http.ts'
import { memberCare, memberRecord, memberReviews, readOwnSharing, readPlan, readSharing, REVIEW_COLUMNS, reviewDto, APPOINTMENT_SELECT, MESSAGE_SELECT, appointmentDto, messageDto, type ReviewRow } from '../services/record.ts'
import { array, bool, date, id, int, itemId, jsonObject, object, oneOf, optional, orNull, parse, partial, str, time, uniqueBy } from '../lib/validate.ts'

const DAY_STATUS = ['done', 'planned', 'rest', 'skipped', 'unrecorded', 'today'] as const

const profileSchema = partial({ lang: oneOf(['en', 'sw']), displayName: str({ max: 80 }), region: str({ max: 80 }) })
const prefsSchema = partial({
  reducedMotion: bool(), captions: bool(), lowData: bool(), guidance: oneOf(['video', 'illustrated']),
  notifications: oneOf(['default', 'granted', 'denied']), quietFrom: time(), quietTo: time(),
})
const onboardingSchema = partial({ onboarded: bool(), step: int(1, 20), answers: jsonObject(16_000) })
const consentSchema = partial({ research: bool(), reminders: bool(), clinicSharing: bool() })
const sharingSchema = object({
  recipient: str({ min: 1, max: 120 }),
  fields: uniqueBy(array(str({ min: 1, max: 80 }), { max: 20 }), (s) => s),
  reviewDate: orNull(date()),
  active: bool(),
})
const todaySchema = object({
  routineId: itemId(), start: time(), minutes: int(5, 120),
  place: oneOf(['Home', 'Gym', 'Outdoors', 'Office']),
  status: oneOf(['upnext', 'done', 'partial', 'rest', 'paused']),
  minutesDone: int(0, 600),
  feedback: orNull(oneOf(['easier', 'right', 'hard', 'pain'])),
  checkIn: orNull(oneOf(['ready', 'low', 'pain', 'unwell'])),
  assigned: optional(bool()),
})
const sessionSchema = object({ routineId: itemId(), minutesDone: int(0, 600), partial: optional(bool()) })
const progressSchema = partial({
  note: str({ max: 2000 }), streakWeeks: int(0, 5000), streakPaused: bool(),
  week: array(oneOf(DAY_STATUS), { min: 7, max: 7 }),
})
const chatSchema = object({
  id: id(), from: oneOf(['user', 'afya']), text: str({ min: 1, max: 4000 }),
  // `to` is a page inside the app, or `ask:` followed by the follow-up question a clarifying choice sends. Never another site.
  actions: optional(array(object({ label: str({ min: 1, max: 80 }), to: str({ min: 1, max: 200, pattern: /^(?:\/[^/\\]|ask:\S)/ }) }), { max: 6 })),
  source: optional(str({ max: 200 })),
  kind: optional(oneOf(['answer', 'clarify', 'restricted', 'urgent', 'offline'])),
})

export function memberRoutes(db: Db): Router {
  const r = Router()

  /** Everything the web app needs for the signed-in account, shaped like the client store. */
  r.get('/bootstrap', h(async (req, res) => {
    const u = user(res)
    const out = await memberRecord(db, u.id)
    out.user = { id: u.id, role: u.role, displayName: u.displayName, demo: u.demo }
    out.role = u.role
    if (u.role === 'member') {
      if (u.id === 'asha' || u.id === 'neema') out.account = u.id
      const [plan, sharing, reviews, care] = await Promise.all([readPlan(db, u.id), readOwnSharing(db, u.id), memberReviews(db, u.id), memberCare(db, u.id)])
      if (plan) out.recovery = plan
      out.sharing = sharing
      out.reviews = reviews
      out.care = care
    } else {
      // Clinic workspace: only patients who are sharing with this clinic right now.
      const clinicId = await clinicOf(db, u)
      const patients = await q<{ id: string; display_name: string; fields: string[] }>(db,
        `select a.id, a.display_name, s.fields from clinic_shares s join accounts a on a.id = s.patient_id where s.clinic_id = $1 and s.active order by a.display_name`, [clinicId])
      const wanted = typeof req.query.patient === 'string' ? req.query.patient : undefined
      const focus = patients.find((p) => p.id === wanted) ?? patients[0]
      const [reviews, appointments, messages] = await Promise.all([
        // Review requests only from patients who share that field.
        q<ReviewRow>(db, `select ${REVIEW_COLUMNS} from review_requests where clinic_id = $1 and patient = any($2) and status not in ('queued','failed') order by urgent desc, created_at desc limit 200`, [clinicId, patients.filter((p) => p.fields.includes('Review requests')).map((p) => p.id)]),
        q(db, `${APPOINTMENT_SELECT} where p.clinic_id = $1 and p.patient_id = any($2) order by p.date, p.time limit 200`, [clinicId, patients.map((p) => p.id)]),
        q(db, `${MESSAGE_SELECT} where m.clinic_id = $1 and m.patient_id = any($2) order by m.created_at desc limit 200`, [clinicId, patients.map((p) => p.id)]),
      ])
      out.reviews = reviews.map(reviewDto)
      out.clinic = { patients: patients.map((p) => ({ id: p.id, displayName: p.display_name })), appointments: appointments.map(appointmentDto), messages: messages.map(messageDto) }
      if (focus) {
        await requireShare(db, db, u, clinicId, focus.id, 'read', 'workspace')
        if (focus.id === 'asha' || focus.id === 'neema') out.account = focus.id
        const [plan, sharing] = await Promise.all([readPlan(db, focus.id), readSharing(db, focus.id)])
        if (plan) out.recovery = plan
        if (sharing) out.sharing = sharing
      } else {
        // Nobody is sharing: say so, and send no record at all.
        out.sharing = { recipient: '', fields: [], reviewDate: '', active: false }
      }
    }
    res.json(out)
  }))

  r.patch('/profile', h(async (req, res) => {
    const u = user(res), b = parse(profileSchema, req.body)
    await db.query('update accounts set lang = coalesce($2, lang), display_name = coalesce($3, display_name), region = coalesce($4, region) where id = $1', [u.id, b.lang ?? null, b.displayName ?? null, b.region ?? null])
    res.status(204).end()
  }))

  r.patch('/preferences', h(async (req, res) => {
    const u = user(res), b = parse(prefsSchema, req.body)
    await db.query(
      `insert into preferences (account_id, reduced_motion, captions, low_data, guidance, notifications, quiet_from, quiet_to)
       values ($1, coalesce($2, false), coalesce($3, true), coalesce($4, false), coalesce($5, 'video'), coalesce($6, 'default'), coalesce($7, '21:00'), coalesce($8, '06:00'))
       on conflict (account_id) do update set
         reduced_motion = coalesce($2, preferences.reduced_motion), captions = coalesce($3, preferences.captions), low_data = coalesce($4, preferences.low_data),
         guidance = coalesce($5, preferences.guidance), notifications = coalesce($6, preferences.notifications),
         quiet_from = coalesce($7, preferences.quiet_from), quiet_to = coalesce($8, preferences.quiet_to), updated_at = now()`,
      [u.id, b.reducedMotion ?? null, b.captions ?? null, b.lowData ?? null, b.guidance ?? null, b.notifications ?? null, b.quietFrom ?? null, b.quietTo ?? null])
    res.status(204).end()
  }))

  /** Answers are merged key by key, so each onboarding step can save on its own. */
  r.patch('/onboarding', h(async (req, res) => {
    const u = user(res), b = parse(onboardingSchema, req.body)
    const row = await one<{ size: number }>(db,
      `insert into onboarding (account_id, onboarded, step, answers) values ($1, coalesce($2, false), coalesce($3, 1), coalesce($4::jsonb, '{}'))
       on conflict (account_id) do update set onboarded = coalesce($2, onboarding.onboarded), step = coalesce($3, onboarding.step),
         answers = onboarding.answers || coalesce($4::jsonb, '{}'), updated_at = now()
       returning pg_column_size(answers) as size`,
      [u.id, b.onboarded ?? null, b.step ?? null, b.answers ? JSON.stringify(b.answers) : null])
    if (row && row.size > 64_000) throw badRequest('answers is too large')
    res.status(204).end()
  }))

  /** Each change is also written to consent_events, so there is a dated history of what was agreed. */
  r.patch('/consents', h(async (req, res) => {
    const u = user(res), b = parse(consentSchema, req.body)
    await tx(db, async (c) => {
      await c.query(
        `insert into consents (account_id, research, reminders, clinic_sharing) values ($1, coalesce($2, false), coalesce($3, false), coalesce($4, false))
         on conflict (account_id) do update set research = coalesce($2, consents.research), reminders = coalesce($3, consents.reminders), clinic_sharing = coalesce($4, consents.clinic_sharing), updated_at = now()`,
        [u.id, b.research ?? null, b.reminders ?? null, b.clinicSharing ?? null])
      const changes: [string, boolean | undefined][] = [['research', b.research], ['reminders', b.reminders], ['clinic_sharing', b.clinicSharing]]
      for (const [choice, granted] of changes) if (granted !== undefined) await c.query('insert into consent_events (account_id, choice, granted) values ($1, $2, $3)', [u.id, choice, granted])
    })
    res.status(204).end()
  }))

  /** The member's sharing with one clinic. active=false revokes clinic access at once. */
  r.put('/sharing', h(async (req, res) => {
    const u = user(res), b = parse(sharingSchema, req.body)
    const clinic = await one<{ id: string }>(db, 'select id from clinics where name = $1', [b.recipient])
    if (!clinic) throw badRequest('recipient is not a clinic AfyaFlow knows', 'unknown_clinic')
    await tx(db, async (c) => {
      await c.query(
        `insert into clinic_shares (patient_id, clinic_id, fields, review_date, active, revoked_at) values ($1, $2, $3, $4::date, $5, case when $5 then null else now() end)
         on conflict (patient_id, clinic_id) do update set fields = $3, review_date = $4::date, active = $5,
           revoked_at = case when $5 then null when clinic_shares.active then now() else clinic_shares.revoked_at end, updated_at = now()`,
        [u.id, clinic.id, b.fields, b.reviewDate, b.active])
      await c.query('insert into consent_events (account_id, choice, granted) values ($1, $2, $3)', [u.id, `share:${clinic.id}`, b.active])
    })
    res.status(204).end()
  }))

  r.patch('/today', h(async (req, res) => {
    const u = user(res), b = parse(todaySchema, req.body)
    await db.query(
      `insert into today_sessions (account_id, routine_id, start_time, minutes, place, status, minutes_done, feedback, check_in, assigned)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       on conflict (account_id) do update set routine_id=$2, start_time=$3, minutes=$4, place=$5, status=$6, minutes_done=$7, feedback=$8, check_in=$9, updated_at=now()`,
      // `assigned` is set by the clinic side only; a member cannot unlock an assigned session.
      [u.id, b.routineId, b.start, b.minutes, b.place, b.status, b.minutesDone, b.feedback, b.checkIn, false])
    res.status(204).end()
  }))

  r.post('/sessions', h(async (req, res) => {
    const u = user(res), b = parse(sessionSchema, req.body)
    await db.query('insert into session_logs (account_id, routine_id, minutes_done, partial) values ($1,$2,$3,$4)', [u.id, b.routineId, b.minutesDone, b.partial ?? false])
    res.status(201).json({ ok: true })
  }))

  r.get('/sessions', h(async (_req, res) => {
    const rows = await q<{ routine_id: string; minutes_done: number; partial: boolean; created_at: Date }>(db, 'select routine_id, minutes_done, partial, created_at from session_logs where account_id = $1 order by created_at desc limit 200', [user(res).id])
    res.json({ sessions: rows.map((s) => ({ routineId: s.routine_id, minutesDone: s.minutes_done, partial: s.partial, at: s.created_at.toISOString() })) })
  }))

  r.patch('/progress', h(async (req, res) => {
    const u = user(res), b = parse(progressSchema, req.body)
    await db.query(
      `insert into progress_state (account_id, note, streak_weeks, streak_paused, week) values ($1, coalesce($2, ''), coalesce($3, 0), coalesce($4, false), coalesce($5::text[], '{}'))
       on conflict (account_id) do update set note = coalesce($2, progress_state.note), streak_weeks = coalesce($3, progress_state.streak_weeks),
         streak_paused = coalesce($4, progress_state.streak_paused), week = coalesce($5::text[], progress_state.week), updated_at = now()`,
      [u.id, b.note ?? null, b.streakWeeks ?? null, b.streakPaused ?? null, b.week ?? null])
    res.status(204).end()
  }))

  // ---- Ask conversation ----------------------------------------------------
  r.post('/chat/messages', h(async (req, res) => {
    const u = user(res), b = parse(chatSchema, req.body)
    const count = await one<{ n: number }>(db, 'select count(*)::int as n from chat_messages where account_id = $1', [u.id])
    if ((count?.n ?? 0) >= 500) throw badRequest('This conversation is full. Clear it to continue.', 'conversation_full')
    await db.query('insert into chat_messages (account_id, id, sender, body, actions, source, kind) values ($1,$2,$3,$4,$5::jsonb,$6,$7) on conflict (account_id, id) do nothing',
      [u.id, b.id, b.from, b.text, JSON.stringify(b.actions ?? []), b.source ?? null, b.kind ?? null])
    res.status(201).json({ ok: true })
  }))

  r.delete('/chat', h(async (_req, res) => {
    await db.query('delete from chat_messages where account_id = $1', [user(res).id])
    res.status(204).end()
  }))

  return r
}

