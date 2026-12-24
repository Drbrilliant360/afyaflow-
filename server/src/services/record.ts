/** Reads one account's stored record in the shape of the client store. */
import { one, q, type Queryable } from '../db/pool.ts'
import { maskContact } from './notify.ts'

export interface PlanDto {
  status: string
  version: number
  updated: string
  nextReview: string
  restrictions: string
  exercises: { id: string; name: string; minutes: number | null; reps: string | null; instructions: string; stop: string }[]
  history: { version: number; date: string; author: string; reason: string }[]
}

export interface ReviewRow {
  id: string; patient: string; activity: string; changed: string; noticed: string; note: string
  created_at: Date; status: string; owner: string | null; decision: string | null; urgent: boolean
}
export const reviewDto = (r: ReviewRow) => ({ id: r.id, patient: r.patient, activity: r.activity, changed: r.changed, noticed: r.noticed, note: r.note, createdAt: r.created_at.toISOString(), status: r.status, owner: r.owner, decision: r.decision ?? undefined, urgent: r.urgent })
export const REVIEW_COLUMNS = 'id, patient, activity, changed, noticed, note, created_at, status, owner, decision, urgent'

/** The active plan version with its exercises and the full version history. Null when the patient has no plan. */
export async function readPlan(db: Queryable, patientId: string): Promise<PlanDto | null> {
  const versions = await q<{ id: string; version: number; state: string; restrictions: string; next_review: string | null; reason: string; author_name: string; approved_on: string }>(db,
    `select id::text, version, state, restrictions, to_char(next_review,'YYYY-MM-DD') as next_review, reason, author_name, to_char(approved_on,'YYYY-MM-DD') as approved_on
     from recovery_plan_versions where patient_id = $1 order by version`, [patientId])
  const active = versions.find((v) => v.state === 'active')
  if (!active) return null
  const status = await one<{ status: string }>(db, 'select status from recovery_plans where account_id = $1', [patientId])
  const exercises = await q<{ exercise_id: string; name: string; minutes: number | null; reps: string | null; instructions: string; stop_rule: string }>(db,
    'select exercise_id, name, minutes, reps, instructions, stop_rule from recovery_plan_exercises where version_id = $1 order by position', [active.id])
  return {
    status: status?.status ?? 'ready',
    version: active.version,
    updated: active.approved_on,
    nextReview: active.next_review ?? '',
    restrictions: active.restrictions,
    exercises: exercises.map((e) => ({ id: e.exercise_id, name: e.name, minutes: e.minutes, reps: e.reps, instructions: e.instructions, stop: e.stop_rule })),
    history: versions.map((v) => ({ version: v.version, date: v.approved_on, author: v.author_name, reason: v.reason })),
  }
}

export async function readSharing(db: Queryable, patientId: string) {
  const s = await one<{ name: string; fields: string[]; review_date: string | null; active: boolean }>(db,
    `select c.name, s.fields, to_char(s.review_date,'YYYY-MM-DD') as review_date, s.active
     from clinic_shares s join clinics c on c.id = s.clinic_id where s.patient_id = $1 order by s.active desc, s.updated_at desc limit 1`, [patientId])
  return s ? { recipient: s.name, fields: s.fields, reviewDate: s.review_date ?? '', active: s.active } : null
}

/**
 * For the member's own app: when they have never shared, say so explicitly.
 * Otherwise the device would keep showing its built-in demo value ("sharing is on").
 */
export async function readOwnSharing(db: Queryable, patientId: string) {
  const own = await readSharing(db, patientId)
  if (own) return own
  const clinic = await one<{ name: string }>(db, 'select name from clinics order by id limit 1')
  return { recipient: clinic?.name ?? '', fields: [] as string[], reviewDate: '', active: false }
}

/**
 * Everything the member owns. Slices with nothing stored are left out so the
 * local-first client keeps what it has on the device.
 */
export async function memberRecord(db: Queryable, accountId: string): Promise<Record<string, unknown>> {
  const a = [accountId]
  const [acct, contact, prefs, ob, today, progress, budget, pantry, meal, ingredients, shopping, chat, activities, reminders, saved, offline, consent] = await Promise.all([
    one<{ lang: string; display_name: string; region: string | null }>(db, 'select lang, display_name, region from accounts where id = $1', a),
    one<{ contact: string }>(db, 'select contact from account_contacts where account_id = $1', a),
    one(db, 'select * from preferences where account_id = $1', a),
    one<{ onboarded: boolean; step: number; answers: Record<string, unknown> }>(db, 'select onboarded, step, answers from onboarding where account_id = $1', a),
    one(db, 'select * from today_sessions where account_id = $1', a),
    one<{ note: string; streak_weeks: number; streak_paused: boolean; week: string[] }>(db, 'select note, streak_weeks, streak_paused, week from progress_state where account_id = $1', a),
    one(db, 'select amount, people, meal, period from budgets where account_id = $1', a),
    q<{ name: string }>(db, 'select name from pantry_items where account_id = $1 order by position, name', a),
    one<{ recipe_id: string; receipt_total: number | null }>(db, 'select recipe_id, receipt_total from meal_plans where account_id = $1', a),
    q(db, 'select * from meal_plan_ingredients where account_id = $1 order by position', a),
    q(db, 'select * from shopping_items where account_id = $1 order by position', a),
    q(db, 'select id, sender, body, actions, source, kind from chat_messages where account_id = $1 order by seq', a),
    q(db, `select id, title, title_sw, to_char(date,'YYYY-MM-DD') as date, slot, time, kind, status, locked, recurrence from activities where account_id = $1 order by date, time, id`, a),
    q(db, 'select * from reminders where account_id = $1 order by time, id', a),
    q<{ item_id: string }>(db, 'select item_id from saved_items where account_id = $1 order by position, item_id', a),
    q<{ item_id: string }>(db, 'select item_id from offline_items where account_id = $1 order by position, item_id', a),
    one(db, 'select research, reminders, clinic_sharing from consents where account_id = $1', a),
  ])
  const out: Record<string, unknown> = {}
  if (acct) { out.lang = acct.lang; out.profile = { displayName: acct.display_name, region: acct.region ?? '' } }
  out.auth = { signedIn: true, onboarded: ob?.onboarded ?? false, onboardingStep: ob?.step ?? 1, contact: contact ? maskContact(contact.contact) : '' }
  if (ob && Object.keys(ob.answers).length) out.onboarding = ob.answers
  if (prefs) {
    out.prefs = { reducedMotion: prefs.reduced_motion, captions: prefs.captions, lowData: prefs.low_data, guidance: prefs.guidance }
    out.notifications = prefs.notifications
    out.quietHours = { from: prefs.quiet_from, to: prefs.quiet_to }
  }
  if (today) out.today = { routineId: today.routine_id, start: today.start_time, minutes: today.minutes, place: today.place, status: today.status, minutesDone: today.minutes_done, feedback: today.feedback, checkIn: today.check_in, assigned: today.assigned }
  if (progress) {
    out.progress = { note: progress.note, streakWeeks: progress.streak_weeks, streakPaused: progress.streak_paused }
    if (progress.week.length === 7) out.week = progress.week
  }
  const food: Record<string, unknown> = {}
  if (budget) food.budget = budget
  if (pantry.length) food.pantry = pantry.map((p) => p.name)
  if (meal) {
    food.recipeId = meal.recipe_id
    food.receiptTotal = meal.receipt_total
    if (ingredients.length) food.ingredients = ingredients.map((i) => ({ id: i.id, name: { en: i.name_en, sw: i.name_sw }, qty: i.qty, group: i.grp, price: i.price, atHome: i.at_home, ...(i.swapped_from ? { swappedFrom: i.swapped_from } : {}) }))
  }
  if (shopping.length) food.shopping = shopping.map((s) => ({ id: s.id, name: s.name, nameSw: s.name_sw ?? undefined, qty: s.qty, group: s.grp, estimate: s.estimate, actual: s.actual, bought: s.bought, haveIt: s.have_it }))
  if (Object.keys(food).length) out.food = food
  if (chat.length) out.chat = chat.map((m) => ({ id: m.id, from: m.sender, text: m.body, ...(Array.isArray(m.actions) && m.actions.length ? { actions: m.actions } : {}), ...(m.source ? { source: m.source } : {}), ...(m.kind ? { kind: m.kind } : {}) }))
  if (activities.length) out.calendar = activities.map((r) => ({ id: r.id, title: r.title, titleSw: r.title_sw ?? undefined, date: r.date, slot: r.slot, time: r.time, kind: r.kind, status: r.status, locked: r.locked, recurrence: r.recurrence }))
  if (reminders.length) out.reminders = reminders.map((r) => ({ id: r.id, kind: r.kind, label: r.label, time: r.time, days: r.days, on: r.is_on, ...(r.snoozed_until ? { snoozedUntil: r.snoozed_until } : {}) }))
  if (saved.length) out.saved = saved.map((s) => s.item_id)
  if (offline.length) out.offlineIds = offline.map((s) => s.item_id)
  if (consent) out.consent = { research: consent.research, reminders: consent.reminders, clinicSharing: consent.clinic_sharing }
  return out
}

export async function memberReviews(db: Queryable, patientId: string) {
  return (await q<ReviewRow>(db, `select ${REVIEW_COLUMNS} from review_requests where patient = $1 order by created_at desc limit 100`, [patientId])).map(reviewDto)
}

export const appointmentDto = (r: Record<string, unknown>) => ({ id: r.id, patientId: r.patient_id, patient: r.display_name, date: r.date, time: r.time, format: r.format, availability: r.availability, confirmation: r.confirmation })
export const messageDto = (r: Record<string, unknown>) => ({ id: r.id, patientId: r.patient_id, to: r.display_name, text: r.body, urgent: r.urgent, state: r.status, at: (r.sent_at instanceof Date ? r.sent_at : r.created_at instanceof Date ? r.created_at : new Date(0)).toISOString() })
export const APPOINTMENT_SELECT = `select p.id, p.patient_id, a.display_name, to_char(p.date,'YYYY-MM-DD') as date, p.time, p.format, p.availability, p.confirmation from clinic_appointments p join accounts a on a.id = p.patient_id`
export const MESSAGE_SELECT = `select m.id, m.patient_id, a.display_name, m.body, m.urgent, m.status, m.sent_at, m.created_at from clinic_messages m join accounts a on a.id = m.patient_id`

/** What a clinic has sent to this member: delivered messages and appointments. Drafts never leave the clinic. */
export async function memberCare(db: Queryable, patientId: string) {
  const [messages, appointments] = await Promise.all([
    q(db, `${MESSAGE_SELECT} where m.patient_id = $1 and m.status = 'sent' order by m.sent_at desc limit 100`, [patientId]),
    q(db, `${APPOINTMENT_SELECT} where p.patient_id = $1 order by p.date, p.time limit 100`, [patientId]),
  ])
  return { messages: messages.map(messageDto), appointments: appointments.map(appointmentDto) }
}
