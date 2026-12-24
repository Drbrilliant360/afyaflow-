/** Calendar activities, reminders, saved and offline items. Rows are addressed as (account, id): another member's row cannot be named. */
import { Router } from 'express'
import { lockAccount, tx, type Db } from '../db/pool.ts'
import { conflict, notFound } from '../lib/errors.ts'
import { user } from '../services/auth.ts'
import { h, param } from '../lib/http.ts'
import { array, bool, date, id, itemId, nullable, object, oneOf, optional, parse, partial, str, time, timeOrEmpty, uniqueBy } from '../lib/validate.ts'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
const days = () => uniqueBy(array(oneOf(DAYS), { max: 7 }), (d) => d)

const activityFields = {
  title: str({ min: 1, max: 120 }), titleSw: optional(str({ max: 120 })), date: date(),
  slot: oneOf(['Morning', 'Afternoon', 'Evening']), time: timeOrEmpty(),
  kind: oneOf(['move', 'meal', 'checkin', 'rest', 'clinic']),
  status: oneOf(['planned', 'done', 'skipped']),
  recurrence: oneOf(['Once', 'Selected days', 'Every week', 'Every month']),
}
const activitySchema = object({ ...activityFields, status: optional(activityFields.status), recurrence: optional(activityFields.recurrence) })
const activityPatch = partial({ title: activityFields.title, date: activityFields.date, slot: activityFields.slot, time: activityFields.time, status: activityFields.status, recurrence: activityFields.recurrence })

const reminderFields = {
  kind: oneOf(['workout', 'meal', 'clinic', 'planning']), label: str({ min: 1, max: 120 }), time: time(), days: days(),
  on: bool(), snoozedUntil: optional(str({ max: 40 })),
}
const reminderSchema = object({ ...reminderFields, on: optional(bool()) })
const reminderPatch = partial({ label: reminderFields.label, time: reminderFields.time, days: reminderFields.days, on: reminderFields.on, snoozedUntil: nullable(str({ min: 1, max: 40 })) })
const idsSchema = object({ ids: array(itemId(), { max: 200 }) })
const withId = object({ id: id() })

const UNIQUE_VIOLATION = '23505'
const isUnique = (e: unknown) => typeof e === 'object' && e !== null && (e as { code?: string }).code === UNIQUE_VIOLATION

export function scheduleRoutes(db: Db): Router {
  const r = Router()

  // ---- activities ----------------------------------------------------------
  const ACT_UPSERT = `insert into activities (account_id, id, title, title_sw, date, slot, time, kind, status, recurrence) values ($1,$2,$3,$4,$5::date,$6,$7,$8,$9,$10)`

  r.post('/activities', h(async (req, res) => {
    const u = user(res), b = parse(activitySchema, req.body), key = parse(withId, req.body)
    try {
      await db.query(ACT_UPSERT, [u.id, key.id, b.title, b.titleSw ?? null, b.date, b.slot, b.time, b.kind, b.status ?? 'planned', b.recurrence ?? 'Once'])
    } catch (e) { if (isUnique(e)) throw conflict('already_exists', 'An activity with this id already exists.'); throw e }
    res.status(201).json({ ok: true })
  }))

  /** Create or replace. Lets a device that worked offline send a row the server has not seen. Locked (clinic) rows stay as they are. */
  r.put('/activities/:id', h(async (req, res) => {
    const u = user(res), b = parse(activitySchema, req.body), key = parse(id(), param(req, 'id'))
    await db.query(`${ACT_UPSERT} on conflict (account_id, id) do update set title=$3, title_sw=$4, date=$5::date, slot=$6, time=$7, kind=$8, status=$9, recurrence=$10 where not activities.locked`,
      [u.id, key, b.title, b.titleSw ?? null, b.date, b.slot, b.time, b.kind, b.status ?? 'planned', b.recurrence ?? 'Once'])
    res.status(204).end()
  }))

  r.patch('/activities/:id', h(async (req, res) => {
    const u = user(res), b = parse(activityPatch, req.body), key = parse(id(), param(req, 'id'))
    const out = await db.query(
      `update activities set title = coalesce($3, title), date = coalesce($4::date, date), slot = coalesce($5, slot), time = coalesce($6, time), status = coalesce($7, status), recurrence = coalesce($8, recurrence)
       where account_id = $1 and id = $2`, [u.id, key, b.title ?? null, b.date ?? null, b.slot ?? null, b.time ?? null, b.status ?? null, b.recurrence ?? null])
    if (out.rowCount === 0) throw notFound()
    res.status(204).end()
  }))

  r.delete('/activities/:id', h(async (req, res) => {
    await db.query('delete from activities where account_id = $1 and id = $2', [user(res).id, parse(id(), param(req, 'id'))])
    res.status(204).end()
  }))

  // ---- reminders -----------------------------------------------------------
  const REM_UPSERT = `insert into reminders (account_id, id, kind, label, time, days, is_on, snoozed_until) values ($1,$2,$3,$4,$5,$6,$7,$8)`

  r.post('/reminders', h(async (req, res) => {
    const u = user(res), b = parse(reminderSchema, req.body), key = parse(withId, req.body)
    try {
      await db.query(REM_UPSERT, [u.id, key.id, b.kind, b.label, b.time, b.days, b.on ?? true, b.snoozedUntil ?? null])
    } catch (e) { if (isUnique(e)) throw conflict('already_exists', 'A reminder with this id already exists.'); throw e }
    res.status(201).json({ ok: true })
  }))

  r.put('/reminders/:id', h(async (req, res) => {
    const u = user(res), b = parse(reminderSchema, req.body), key = parse(id(), param(req, 'id'))
    await db.query(`${REM_UPSERT} on conflict (account_id, id) do update set kind=$3, label=$4, time=$5, days=$6, is_on=$7, snoozed_until=$8`,
      [u.id, key, b.kind, b.label, b.time, b.days, b.on ?? true, b.snoozedUntil ?? null])
    res.status(204).end()
  }))

  r.patch('/reminders/:id', h(async (req, res) => {
    const u = user(res), b = parse(reminderPatch, req.body), key = parse(id(), param(req, 'id'))
    const out = await db.query(
      `update reminders set label = coalesce($3, label), time = coalesce($4, time), days = coalesce($5::text[], days), is_on = coalesce($6, is_on),
         snoozed_until = case when $8::boolean then $7 else snoozed_until end
       where account_id = $1 and id = $2`,
      // snoozedUntil: a value snoozes, null cancels the snooze, leaving it out keeps what is stored.
      [u.id, key, b.label ?? null, b.time ?? null, b.days ?? null, b.on ?? null, b.snoozedUntil ?? null, b.snoozedUntil !== undefined])
    if (out.rowCount === 0) throw notFound()
    res.status(204).end()
  }))

  r.delete('/reminders/:id', h(async (req, res) => {
    await db.query('delete from reminders where account_id = $1 and id = $2', [user(res).id, parse(id(), param(req, 'id'))])
    res.status(204).end()
  }))

  // ---- saved / offline -----------------------------------------------------
  const replaceIds = (table: 'saved_items' | 'offline_items') => h(async (req, res) => {
    const u = user(res), ids = [...new Set(parse(idsSchema, req.body).ids)]
    await tx(db, async (c) => {
      await lockAccount(c, u.id)
      await c.query(`delete from ${table} where account_id = $1`, [u.id])
      let pos = 0
      for (const item of ids) await c.query(`insert into ${table} (account_id, item_id, position) values ($1,$2,$3)`, [u.id, item, pos++])
    })
    res.status(204).end()
  })
  r.put('/saved', replaceIds('saved_items'))
  r.put('/offline', replaceIds('offline_items'))

  return r
}
