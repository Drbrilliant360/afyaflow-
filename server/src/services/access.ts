/** Clinic authorisation: clinician role + clinic membership + the patient's active sharing consent. */
import { one, type Queryable } from '../db/pool.ts'
import { forbidden } from '../lib/errors.ts'
import type { SessionUser } from './auth.ts'

export interface Share { clinicId: string; patientId: string; fields: string[] }

export async function logAccess(db: Queryable, e: { actor: string; clinicId: string | null; subject: string; action: string; resource?: string; outcome?: 'allowed' | 'denied' }): Promise<void> {
  await db.query('insert into access_log (actor, clinic_id, subject, action, resource, outcome) values ($1, $2, $3, $4, $5, $6)', [e.actor, e.clinicId, e.subject, e.action, e.resource ?? '', e.outcome ?? 'allowed'])
}

/** The clinic this clinician works for. */
export async function clinicOf(db: Queryable, u: SessionUser): Promise<string> {
  if (u.role !== 'clinician') throw forbidden('wrong_role', 'This area is for clinic staff.')
  const m = await one<{ clinic_id: string }>(db, 'select clinic_id from clinic_members where account_id = $1 order by clinic_id limit 1', [u.id])
  if (!m) throw forbidden('no_clinic', 'Your account is not linked to a clinic.')
  return m.clinic_id
}

/**
 * Passes only when the patient is sharing with this clinic right now. Every
 * call writes an access_log row, allowed or denied. An unknown patient gets the
 * same 403 as a revoked one, so ids cannot be probed.
 */
export async function requireShare(db: Queryable, logDb: Queryable, u: SessionUser, clinicId: string, patientId: string, action: string, resource = ''): Promise<Share> {
  const s = await one<{ fields: string[] }>(db, 'select fields from clinic_shares where patient_id = $1 and clinic_id = $2 and active', [patientId, clinicId])
  if (!s) {
    // Logged on its own connection so the denial survives a rolled-back transaction.
    await logAccess(logDb, { actor: u.id, clinicId, subject: patientId, action, resource, outcome: 'denied' })
    throw forbidden('sharing_not_active', 'This patient is not sharing with your clinic.')
  }
  await logAccess(db, { actor: u.id, clinicId, subject: patientId, action, resource })
  return { clinicId, patientId, fields: s.fields }
}
