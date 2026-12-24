import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarClock, CalendarPlus, CalendarX, CheckCheck, ChevronRight, CircleAlert, CircleCheck, ClipboardList, Clock, FilePen, Flag, HardDrive, Inbox, MessageSquare, MoonStar, Pencil, Phone, RotateCw, Send, Trash2, UserRound, UserRoundCheck, UserRoundPlus } from 'lucide-react'
import { useStore, type ReviewRequest, type Saved } from '../../store'
import type { ClinicAppointment, ClinicMessage } from '../../lib/api'
import { toEAT } from '../../lib/time'
import { CLINIC, DEMO_NOW } from '../../data/demo'
import { Button, ButtonLink, Card, ConfirmDialog, Dialog, EmptyState, Field, focusFirstInvalid, Input, Meta, Mono, Notice, PageTitle, Pill, RowTitle, SectionTitle, Select, Tabs, Textarea, TextButton } from '../../ui'
import { SkeletonRows } from '../../ui/feedback'
import { DeliveryPill, fmtDate } from '../recovery/status'
import { NAMES, OPENS, outOfHours, REVIEWER } from './shared'

type Tab = 'requests' | 'appointments' | 'messages'

const SLOTS = [{ date: '2026-12-28', time: '10:00' }, { date: '2026-12-28', time: '14:30' }, { date: '2026-12-29', time: '09:00' }]
const CONFIRMATION: Record<ClinicAppointment['confirmation'], string> = { confirmed: 'Confirmed by patient', proposed: 'Proposed · awaiting patient', declined: 'Declined by patient' }
// Without a clinician session the on-device demo works on its one fictional patient.
const DEMO_PATIENTS = [{ id: 'neema', displayName: NAMES.neema }]

export default function Reviews() {
  const [params, setParams] = useSearchParams()
  const q = params.get('tab')
  const tab: Tab = q === 'appointments' || q === 'messages' ? q : 'requests'
  const setTab = (t: Tab) => setParams(t === 'requests' ? {} : { tab: t })
  const all = useStore((s) => s.reviews)
  const sharing = useStore((s) => s.sharing)
  const session = useStore((s) => s.sessionUser)
  const clinic = useStore((s) => s.clinic)
  const updateReview = useStore((s) => s.updateReview)
  const showToast = useStore((s) => s.showToast)
  const { loadClinic, proposeAppointment, updateAppointment, addClinicMessage, editClinicMessage, sendClinicMessage, deleteClinicMessage } = useStore.getState()
  const reviews = all.filter((r) => r.status !== 'queued' && r.status !== 'failed')
  const patients = clinic.patients.length ? clinic.patients : DEMO_PATIENTS
  const nameOf = (id: string) => patients.find((p) => p.id === id)?.displayName ?? (NAMES as Record<string, string>)[id] ?? id
  const urgentOnes = reviews.filter((r) => r.urgent && r.status !== 'reviewed')
  const appointments = clinic.appointments
  const messages = clinic.messages.filter((m) => !m.urgent)
  const urgentMessages = clinic.messages.filter((m) => m.urgent)
  const reviewer = session?.role === 'clinician' && session.displayName ? session.displayName : REVIEWER

  const [loadFailed, setLoadFailed] = useState(false)
  /** The action in progress, so only its own button shows a spinner. */
  const [busy, setBusy] = useState<string | null>(null)
  const [tried, setTried] = useState<null | 'body' | 'note' | 'draft'>(null)
  const loading = useStore((s) => !!s.loading.clinic)
  const [closing, setClosing] = useState<ReviewRequest | null>(null)
  const [note, setNote] = useState('')
  /** The follow-up dialog: a new proposal for a patient, or a new time for an existing appointment. */
  const [proposing, setProposing] = useState<{ patientId: string; appointmentId?: string } | null>(null)
  const [slot, setSlot] = useState(1)
  const [format, setFormat] = useState<ClinicAppointment['format']>('In person')
  const [to, setTo] = useState(patients[0].id)
  const [body, setBody] = useState('')
  const [editing, setEditing] = useState<ClinicMessage | null>(null)
  const [draft, setDraft] = useState('')
  const [deleting, setDeleting] = useState<ClinicMessage | null>(null)
  const toId = patients.some((p) => p.id === to) ? to : patients[0].id

  // With a clinician session the lists are the server's; without one they are this device's demo rows.
  useEffect(() => { void loadClinic().then((ok) => setLoadFailed(!ok)) }, [session?.id, loadClinic])

  /** Says what really happened. Returns true when the change was stored (on the server, or on the device with no session). */
  const settle = (out: Saved, done: string, notDone: string) => {
    if (out.ok) { showToast(done); return true }
    showToast(out.reason === 'unreachable' ? `${notDone} The server could not be reached.` : `${notDone} ${out.message}`.trim(), 'error')
    return false
  }
  const run = async (key: string, fn: () => Promise<Saved>, done: string, notDone: string) => { setBusy(key); const ok = settle(await fn(), done, notDone); setBusy(null); return ok }

  const propose = async () => {
    if (!proposing) return
    const s = SLOTS[slot]
    const ok = proposing.appointmentId
      ? await run('propose', () => updateAppointment(proposing.appointmentId!, { date: s.date, time: s.time, format, availability: 'Slot held, not confirmed', confirmation: 'proposed' }), 'New time proposed. Not confirmed until the patient accepts.', 'The appointment was not changed.')
      : await run('propose', () => proposeAppointment({ patientId: proposing.patientId, patient: nameOf(proposing.patientId), date: s.date, time: s.time, format }), 'Follow-up proposed. Not confirmed until the patient accepts.', 'The follow-up was not proposed.')
    if (ok) { setProposing(null); setTab('appointments') }
  }
  const addMessage = async (state: 'draft' | 'sent') => {
    const text = body.trim()
    if (!text) { setTried('body'); focusFirstInvalid(); return }
    setBusy(state)
    const out = await addClinicMessage({ patientId: toId, to: nameOf(toId), text }, state)
    setBusy(null)
    if (out.ok) { setBody(''); showToast(state === 'draft' ? 'Draft saved. Not sent.' : 'Message sent'); return }
    if (out.reason === 'unreachable') { setBody(''); showToast(state === 'draft' ? 'The server could not be reached. The draft is kept on this device only.' : 'Not sent: the server could not be reached. The message is kept as failed.', 'error'); return }
    showToast(`${state === 'draft' ? 'The draft was not saved.' : 'The message was not sent.'} ${out.message}`.trim(), 'error')
  }
  const sendExisting = (id: string) => run(`send-${id}`, () => sendClinicMessage(id), 'Message sent', 'The message was not sent.')
  const saveEdit = async () => {
    if (!editing) return
    if (!draft.trim()) { setTried('draft'); focusFirstInvalid(); return }
    if (await run('edit', () => editClinicMessage(editing.id, draft.trim()), 'Draft updated. Not sent.', 'The draft was not changed.')) setEditing(null)
  }
  const close = () => {
    if (!closing) return
    if (!note.trim()) { setTried('note'); focusFirstInvalid(); return }
    updateReview(closing.id, { status: 'reviewed', decision: note.trim(), owner: closing.owner ?? reviewer })
    setClosing(null); setNote(''); showToast('Request closed with note')
  }
  const msgPill = { draft: <Pill icon={FilePen}>Draft · not sent</Pill>, sent: <Pill tone="teal" icon={Send}>Sent</Pill>, failed: <Pill tone="warn" icon={CircleAlert}>Failed · not delivered</Pill> }

  return (
    <div className="max-w-read flex flex-col gap-step-5">
      <PageTitle sub={`${CLINIC.name} · ${CLINIC.hours.en}`}>Reviews and appointments</PageTitle>
      {outOfHours && <Notice icon={MoonStar} role="status">Out of hours: it is {DEMO_NOW.time} {DEMO_NOW.tz} and the clinic opens at {OPENS}. Patients see that replies come during opening hours. This inbox is not an emergency service.</Notice>}
      {loadFailed && <Notice tone="warn" icon={CircleAlert} role="status">Appointments and messages could not be loaded from the server. What is shown may be out of date. <TextButton className="!text-inherit" onClick={() => void loadClinic().then((ok) => setLoadFailed(!ok))}>Try again</TextButton></Notice>}
      <Tabs label="Reviews sections" value={tab} onChange={setTab} tabs={[{ id: 'requests', label: 'Requests' }, { id: 'appointments', label: 'Appointments' }, { id: 'messages', label: 'Messages' }]} />

      {tab === 'requests' && (reviews.length === 0 ? <EmptyState icon={Inbox} title="No patient requests have been received" /> : (
        <ul className="flex flex-col gap-step-3" aria-live="polite">
          {[...reviews].sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent)).map((r) => {
            const done = r.status === 'reviewed'
            const canOpen = r.patient === 'neema' && sharing.active
            return (
              <li key={r.id}>
                <Card as="article" className="flex flex-col gap-step-3">
                  <div className="flex flex-wrap items-start justify-between gap-step-2">
                    <div className="min-w-0 flex flex-col gap-step-1">
                      <RowTitle>{nameOf(r.patient)} · {r.changed}</RowTitle>
                      <p className="font-body text-body-reading text-on-surface-variant">{r.activity} · noticed {r.noticed.toLowerCase()}{r.note ? ` · “${r.note}”` : ''}</p>
                    </div>
                    <span className="inline-flex flex-wrap gap-step-1">{r.urgent && <Pill tone="urgent" icon={Flag}>Urgent flag</Pill>}<DeliveryPill status={r.status} lang="en" /></span>
                  </div>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-step-2 font-label text-label-meta">
                    <div><dt className="text-on-surface-variant">Time received</dt><dd className="font-mono tnum">{fmtDate(toEAT(r.createdAt), 'en', true)} EAT{outOfHours ? ' · out of hours' : ''}</dd></div>
                    <div><dt className="text-on-surface-variant">Owner</dt><dd>{r.owner ?? 'Unassigned'}</dd></div>
                  </dl>
                  {done && r.decision && <Notice icon={ClipboardList} tone="teal">Closing note: {r.decision}</Notice>}
                  <div className="flex flex-wrap gap-step-2">
                    <Button variant="secondary" size="sm" icon={r.owner ? UserRoundCheck : UserRoundPlus} disabled={done || !!r.owner} onClick={() => { updateReview(r.id, { owner: reviewer }); showToast(`Assigned to ${reviewer}`) }}>{r.owner ? 'Reviewer assigned' : 'Assign reviewer'}</Button>
                    {canOpen ? <ButtonLink to="/clinic/patients/neema" variant="secondary" size="sm" iconRight={ChevronRight}>Open patient</ButtonLink> : <Button variant="secondary" size="sm" iconRight={ChevronRight} disabled>Open patient</Button>}
                    <Button variant="secondary" size="sm" icon={CalendarPlus} disabled={done} onClick={() => setProposing({ patientId: r.patient })}>Propose follow-up</Button>
                    <Button variant="secondary" size="sm" icon={MessageSquare} onClick={() => { setTo(r.patient); setTab('messages') }}>Send message</Button>
                    <Button variant="secondary" size="sm" icon={CheckCheck} disabled={done} onClick={() => setClosing(r)}>Close with note</Button>
                  </div>
                  {!canOpen && <Meta>{r.patient === 'neema' ? 'Open patient is unavailable: the patient revoked access.' : 'Open patient is unavailable: this person shares no record with the clinic.'}</Meta>}
                </Card>
              </li>
            )
          })}
        </ul>
      ))}

      {tab === 'appointments' && (
        <div className="flex flex-col gap-step-4">
          {appointments.length === 0 && loading ? <SkeletonRows label="Loading appointments" /> : appointments.length === 0 ? <EmptyState icon={CalendarClock} title="No appointments have been proposed" /> : (
            <ul className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant" aria-live="polite">
              {appointments.map((a) => (
                <li key={a.id} className="py-step-3 grid grid-cols-1 md:grid-cols-5 gap-step-2 md:items-center">
                  <div><RowTitle>{a.patient}</RowTitle><Mono>{fmtDate(a.date)} · {a.time} EAT</Mono></div>
                  <Meta className="inline-flex items-center gap-step-2">{a.format === 'Phone call' ? <Phone className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden /> : <UserRound className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden />}{a.format}</Meta>
                  <Meta className="inline-flex items-center gap-step-2"><Clock className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden />{a.availability}</Meta>
                  <span><Pill tone={a.confirmation === 'confirmed' ? 'teal' : a.confirmation === 'proposed' ? 'warn' : 'neutral'} icon={a.confirmation === 'confirmed' ? CircleCheck : a.confirmation === 'proposed' ? CalendarClock : CalendarX}>{CONFIRMATION[a.confirmation]}</Pill></span>
                  <span className="md:justify-self-end"><Button variant="secondary" size="sm" icon={CalendarClock} disabled={!!busy} onClick={() => { setFormat(a.format); setSlot(Math.max(0, SLOTS.findIndex((x) => x.date === a.date && x.time === a.time))); setProposing({ patientId: a.patientId, appointmentId: a.id }) }}>Change time</Button></span>
                </li>
              ))}
            </ul>
          )}
          <Button variant="secondary" icon={CalendarPlus} className="self-start" onClick={() => setProposing({ patientId: patients[0].id })}>Propose follow-up</Button>
          <Meta>Times are local (East Africa Time). A proposed time is not an appointment until the patient confirms. Changing a time asks the patient to confirm again.</Meta>
        </div>
      )}

      {tab === 'messages' && (
        <div className="flex flex-col gap-step-5">
          <section aria-labelledby="urgent-esc" className="flex flex-col gap-step-3">
            <SectionTitle id="urgent-esc">Urgent escalation</SectionTitle>
            <Notice tone="urgent" icon={Flag}>Urgent concerns are never handled as inbox messages. Follow your clinic’s escalation procedure; patients are told to seek urgent care directly and not to wait for a reply.</Notice>
            {urgentOnes.length ? urgentOnes.map((r) => <Card key={r.id} className="!p-step-4 flex flex-wrap items-center justify-between gap-step-2"><p className="font-label text-label-control">{nameOf(r.patient)} · {r.changed}</p><Mono>{fmtDate(toEAT(r.createdAt), 'en', true)} EAT</Mono></Card>) : <Meta>No requests carry an urgent flag.</Meta>}
            {urgentMessages.map((m) => (
              <Card key={m.id} className="!p-step-4 flex flex-col gap-step-2">
                <div className="flex flex-wrap items-center justify-between gap-step-2"><p className="font-label text-label-control">Urgent message to {m.to}</p>{msgPill[m.state]}</div>
                <p className="font-body text-body-reading text-on-surface-variant">{m.text}</p>
                <Mono>{fmtDate(toEAT(m.at), 'en', true)} EAT</Mono>
              </Card>
            ))}
          </section>

          <section aria-labelledby="routine" className="flex flex-col gap-step-3">
            <SectionTitle id="routine">Routine messages</SectionTitle>
            <Card className="flex flex-col gap-step-3">
              <Field label="To" htmlFor="msg-to"><Select id="msg-to" value={toId} onChange={(e) => setTo(e.target.value)}>{patients.map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}</Select></Field>
              <Field label="Message" htmlFor="msg-body" error={tried === 'body' && !body.trim() ? 'Write the message first.' : undefined} hint={outOfHours ? `Sent now, it is marked as sent out of hours (${DEMO_NOW.time}).` : undefined}><Textarea id="msg-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={500} /></Field>
              <div className="flex flex-col sm:flex-row gap-step-2">
                <Button busy={busy === 'sent'} disabled={busy === 'draft'} icon={Send} onClick={() => void addMessage('sent')}>Send message</Button>
                <Button variant="secondary" icon={FilePen} busy={busy === 'draft'} disabled={busy === 'sent'} onClick={() => void addMessage('draft')}>Save draft</Button>
              </div>
            </Card>
            {messages.length === 0 && loading ? <SkeletonRows label="Loading messages" /> : messages.length === 0 ? <Meta>No routine messages yet.</Meta> : (
              <ul className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant" aria-live="polite">
                {messages.map((m) => (
                  <li key={m.id} className="py-step-3 flex flex-col gap-step-2">
                    <div className="flex flex-wrap items-center justify-between gap-step-2"><p className="font-label text-label-control">To {m.to}</p><span className="inline-flex flex-wrap gap-step-1">{m.local && <Pill tone="warn" icon={HardDrive}>On this device only</Pill>}{msgPill[m.state]}</span></div>
                    <p className="font-body text-body-reading text-on-surface-variant">{m.text}</p>
                    <Mono>{m.state === 'draft' ? 'Draft saved' : m.state === 'failed' ? 'Attempted' : 'Sent'} {fmtDate(toEAT(m.at), 'en', true)} EAT</Mono>
                    {m.state !== 'sent' && (
                      <div className="flex flex-wrap gap-step-2">
                        {m.state === 'failed' && <Button variant="secondary" size="sm" icon={RotateCw} busy={busy === `send-${m.id}`} onClick={() => void sendExisting(m.id)}>Retry</Button>}
                        {m.state === 'draft' && <Button variant="secondary" size="sm" icon={Send} busy={busy === `send-${m.id}`} onClick={() => void sendExisting(m.id)}>Send draft</Button>}
                        {m.state === 'draft' && <Button variant="secondary" size="sm" icon={Pencil} disabled={!!busy} onClick={() => { setDraft(m.text); setEditing(m) }}>Edit draft</Button>}
                        {m.state === 'draft' && <Button variant="ghost" size="sm" icon={Trash2} busy={busy === `del-${m.id}`} onClick={() => setDeleting(m)}>Delete draft</Button>}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete this draft?" confirm="Delete draft" cancel="Keep it"
        onConfirm={() => { if (deleting) void run(`del-${deleting.id}`, () => deleteClinicMessage(deleting.id), 'Draft deleted', 'The draft was not deleted.') }}>
        {deleting ? `To ${deleting.to}: “${deleting.text}”` : ''}
      </ConfirmDialog>

      <Dialog open={!!closing} onClose={() => setClosing(null)} title="Close with note"
        footer={<><Button variant="secondary" onClick={() => setClosing(null)}>Cancel</Button><Button onClick={close}>Close request</Button></>}>
        <Meta>{closing ? `${nameOf(closing.patient)} · ${closing.activity} · ${closing.changed}` : ''}</Meta>
        <Field label="Note" htmlFor="close-note" error={tried === 'note' && !note.trim() ? 'Write a closing note for the patient.' : undefined} hint="The patient sees this note. Closing a request does not change the plan."><Textarea id="close-note" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </Dialog>

      <Dialog open={!!proposing} onClose={() => setProposing(null)} title={proposing?.appointmentId ? 'Change appointment time' : 'Propose follow-up'}
        footer={<><Button variant="secondary" onClick={() => setProposing(null)}>Cancel</Button><Button busy={busy === 'propose'} onClick={() => void propose()}>Propose time</Button></>}>
        <Field label="Patient" htmlFor="fu-patient"><Input id="fu-patient" value={proposing ? nameOf(proposing.patientId) : ''} readOnly /></Field>
        <Field label="Available time (EAT)" htmlFor="fu-slot"><Select id="fu-slot" value={slot} onChange={(e) => setSlot(Number(e.target.value))}>{SLOTS.map((s, i) => <option key={s.date + s.time} value={i}>{fmtDate(s.date)} · {s.time}</option>)}</Select></Field>
        <Field label="Format" htmlFor="fu-format"><Select id="fu-format" value={format} onChange={(e) => setFormat(e.target.value as ClinicAppointment['format'])}><option>In person</option><option>Phone call</option></Select></Field>
      </Dialog>

      <Dialog open={!!editing} onClose={() => setEditing(null)} title="Edit draft"
        footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button busy={busy === 'edit'} disabled={draft.trim() === editing?.text} onClick={() => void saveEdit()}>Save draft</Button></>}>
        <Meta>{editing ? `To ${editing.to} · not sent` : ''}</Meta>
        <Field label="Message" htmlFor="edit-body" error={tried === 'draft' && !draft.trim() ? 'The draft cannot be empty.' : undefined}><Textarea id="edit-body" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} /></Field>
      </Dialog>
    </div>
  )
}
