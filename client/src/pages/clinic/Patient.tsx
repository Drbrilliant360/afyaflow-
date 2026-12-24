import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Archive, ArrowLeft, CalendarPlus, CircleCheck, ClipboardList, FileCheck2, FileLock2, GitCompareArrows, Inbox, LockKeyhole, RotateCw, ShieldCheck, ShieldOff, UserRoundSearch } from 'lucide-react'
import { useStore } from '../../store'
import { CLINIC } from '../../data/demo'
import { Button, ButtonLink, Card, Checkbox, Dialog, EmptyState, Field, focusFirstInvalid, Meta, Mono, Notice, PageTitle, Pill, RowTitle, Select, Tabs, Textarea } from '../../ui'
import { DeliveryPill, fmtDate, PLAN_STATUS } from '../recovery/status'

type Tab = 'summary' | 'plan' | 'checkins' | 'messages' | 'history'
type Mode = 'normal' | 'readonly' | 'conflict'
const TABS: { id: Tab; label: string }[] = [{ id: 'summary', label: 'Summary' }, { id: 'plan', label: 'Plan' }, { id: 'checkins', label: 'Check-ins' }, { id: 'messages', label: 'Messages' }, { id: 'history', label: 'History' }]

export default function Patient() {
  const { id } = useParams()
  const sharing = useStore((s) => s.sharing)
  const recovery = useStore((s) => s.recovery)
  const reviews = useStore((s) => s.reviews).filter((r) => r.patient === 'neema' && r.status !== 'queued' && r.status !== 'failed')
  const updateReview = useStore((s) => s.updateReview)
  const showToast = useStore((s) => s.showToast)
  const [confirmed, setConfirmed] = useState(false)
  const [tab, setTab] = useState<Tab>('summary')
  const [mode, setMode] = useState<Mode>('normal')
  const [dialog, setDialog] = useState(false)
  const open = reviews.filter((r) => r.status !== 'reviewed')
  const [target, setTarget] = useState('')
  const [decision, setDecision] = useState('')
  const [tried, setTried] = useState(false)
  const targetId = open.some((r) => r.id === target) ? target : open[0]?.id ?? ''

  if (id !== 'neema') {
    return (
      <div className="max-w-[640px] flex flex-col gap-step-5">
        <PageTitle>Patient record</PageTitle>
        <EmptyState icon={UserRoundSearch} title="No record is available at this address. Either it does not exist or you do not have access.">
          <ButtonLink to="/clinic" variant="secondary" size="sm" icon={ArrowLeft}>Back to overview</ButtonLink>
        </EmptyState>
      </div>
    )
  }
  if (!sharing.active) {
    return (
      <div className="max-w-[640px] flex flex-col gap-step-5">
        <PageTitle>Neema K.</PageTitle>
        <span><Pill icon={ShieldOff} tone="warn">Access revoked</Pill></span>
        <Notice icon={ShieldOff} role="status">The patient has stopped sharing with {CLINIC.name}. No part of the record is shown. Contact the patient through your clinic’s usual channel if care is ongoing.</Notice>
        <ButtonLink to="/clinic" variant="secondary" icon={ArrowLeft} className="self-start">Back to overview</ButtonLink>
      </div>
    )
  }

  const locked = mode !== 'normal'
  const why = mode === 'readonly' ? 'Read-only access: you can view but not record.' : mode === 'conflict' ? 'Resolve the conflict before recording.' : ''
  const st = PLAN_STATUS[recovery.status]
  const record = () => {
    if (!decision.trim()) { setTried(true); focusFirstInvalid(); return }
    updateReview(targetId, { status: 'reviewed', decision: decision.trim(), owner: reviews.find((r) => r.id === targetId)?.owner ?? CLINIC.physio })
    setDialog(false); setDecision(''); setTried(false)
    showToast('Decision recorded')
  }
  const reported = (
    <ul className="flex flex-col gap-step-3">
      {reviews.map((r) => (
        <li key={r.id} className="border-l-[3px] border-outline pl-step-4 flex flex-col gap-step-1">
          <div className="flex flex-wrap items-center gap-step-2"><Pill>Patient-reported</Pill><DeliveryPill status={r.status} lang="en" /></div>
          <Mono>{fmtDate(r.createdAt, 'en', true)} EAT</Mono>
          <p className="font-body text-body-reading">{r.activity}: {r.changed}. Noticed: {r.noticed}.</p>
          {r.note && <p className="font-body text-body-reading text-on-surface-variant">“{r.note}”</p>}
        </li>
      ))}
    </ul>
  )
  const notes = reviews.filter((r) => r.decision)

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-step-5 xl:gap-step-6 items-start">
      <div className="xl:col-span-8 min-w-0 flex flex-col gap-step-5">
        <PageTitle sub="Recovery record · fictional demo patient">Neema K.</PageTitle>
        <div className="flex flex-wrap items-center gap-step-2" aria-live="polite">
          <Pill tone={confirmed ? 'teal' : 'warn'} icon={confirmed ? ShieldCheck : LockKeyhole}>{confirmed ? 'Identity confirmed' : 'Identity not confirmed'}</Pill>
          <Pill tone="teal" icon={ShieldCheck}>Access active until {fmtDate(sharing.reviewDate)}</Pill>
          {mode === 'readonly' && <Pill icon={FileLock2}>Read-only</Pill>}
        </div>

        {!confirmed ? (
          <Card className="flex flex-col gap-step-3">
            <RowTitle as="h2">Confirm identity before opening</RowTitle>
            <p className="font-body text-body-reading text-on-surface-variant">Check the patient’s name and one other identifier using your clinic’s procedure. The record stays closed until you confirm.</p>
            <Checkbox checked={confirmed} onChange={setConfirmed}>I have confirmed this patient’s identity</Checkbox>
          </Card>
        ) : (
          <>
            {mode === 'conflict' && (
              <Notice icon={GitCompareArrows} tone="warn" role="alert">
                <p>This record changed in another session while you had it open. Nothing you entered has been saved over it.</p>
                <Button variant="secondary" size="sm" icon={RotateCw} className="mt-step-2" onClick={() => setMode('normal')}>Load latest version</Button>
              </Notice>
            )}
            <Tabs label="Patient record" tabs={TABS} value={tab} onChange={setTab} />

            {tab === 'summary' && (
              <div className="flex flex-col gap-step-4">
                <Card className="flex flex-col gap-step-3">
                  <RowTitle as="h2">Consent scope</RowTitle>
                  <Meta>Shared with {sharing.recipient}. Patient reviews this on {fmtDate(sharing.reviewDate)}.</Meta>
                  <ul className="flex flex-wrap gap-step-2">{sharing.fields.map((f) => <li key={f}><Pill tone="teal">{f}</Pill></li>)}</ul>
                  <Meta>Anything not listed is not visible to the clinic.</Meta>
                </Card>
                <Card className="flex flex-col gap-step-2">
                  <RowTitle as="h2">Plan</RowTitle>
                  <span><Pill tone={st.tone} icon={st.icon}>{st.label.en}</Pill></span>
                  <Mono>Version {recovery.version} · updated {fmtDate(recovery.updated)} · next review {fmtDate(recovery.nextReview)}</Mono>
                </Card>
                <Card className="flex flex-col gap-step-3">
                  <RowTitle as="h2">Open requests</RowTitle>
                  {open.length ? <p className="font-body text-body-reading">{open.length} patient request{open.length === 1 ? '' : 's'} awaiting a decision.</p> : <Meta>No open requests.</Meta>}
                </Card>
              </div>
            )}
            {tab === 'plan' && (
              <Card className="flex flex-col gap-step-3">
                <Mono>Version {recovery.version} · assigned by {CLINIC.physio}</Mono>
                <ol className="flex flex-col divide-y divide-outline-variant">
                  {recovery.exercises.map((e, i) => (
                    <li key={e.id} className="py-step-3 flex flex-col gap-step-1">
                      <RowTitle>{i + 1}. {e.name}</RowTitle>
                      <Mono>{[e.minutes !== null ? `${e.minutes} min` : null, e.reps].filter(Boolean).join(' · ') || 'No dose entered'}</Mono>
                      <p className="font-body text-label-meta text-on-surface-variant">{e.instructions} {e.stop}</p>
                    </li>
                  ))}
                </ol>
                <Meta>Restrictions: {recovery.restrictions || 'None entered'}</Meta>
              </Card>
            )}
            {tab === 'checkins' && (reviews.length ? <Card>{reported}</Card> : <EmptyState icon={Inbox} title="No patient-reported entries" />)}
            {tab === 'messages' && (
              <div className="flex flex-col gap-step-4">
                <Card className="flex flex-col gap-step-3"><RowTitle as="h2">From the patient</RowTitle>{reviews.length ? reported : <Meta>No messages from the patient.</Meta>}</Card>
                <Card tone="teal" className="flex flex-col gap-step-3">
                  <RowTitle as="h2">Clinician notes</RowTitle>
                  {notes.length ? notes.map((r) => (
                    <div key={r.id} className="flex flex-col gap-step-1"><Mono>{r.owner ?? CLINIC.physio} · re: {r.activity}</Mono><p className="font-body text-body-reading">{r.decision}</p></div>
                  )) : <Meta>No clinician notes recorded.</Meta>}
                </Card>
              </div>
            )}
            {tab === 'history' && (
              <Card>
                <ol className="flex flex-col divide-y divide-outline-variant">
                  {[...recovery.history].reverse().map((h) => (
                    <li key={h.version} className="py-step-3 flex flex-col gap-step-1">
                      <div className="flex flex-wrap items-center gap-step-2"><RowTitle>Version {h.version}</RowTitle>{h.version === recovery.version ? <Pill tone="teal" icon={CircleCheck}>Current</Pill> : <Pill icon={Archive}>Retired</Pill>}</div>
                      <Mono>{fmtDate(h.date)} · {h.author}</Mono>
                      <p className="font-body text-body-reading text-on-surface-variant">{h.reason}</p>
                    </li>
                  ))}
                </ol>
              </Card>
            )}
          </>
        )}
      </div>

      <aside aria-label="Next action" className="xl:col-span-4 flex flex-col gap-step-5">
        <Card className="flex flex-col gap-step-3">
          <RowTitle as="h2">Next action</RowTitle>
          {!confirmed ? <Meta>Confirm the patient’s identity to continue.</Meta> : (
            <>
              <ButtonLink to="/clinic/programmes" icon={ClipboardList} full>Review plan</ButtonLink>
              <ButtonLink to="/clinic/reviews?tab=appointments" variant="secondary" icon={CalendarPlus} full>Request follow-up</ButtonLink>
              <Button variant="secondary" icon={FileCheck2} full disabled={locked || !open.length} onClick={() => setDialog(true)}>Record decision</Button>
              {(locked || !open.length) && <Meta>{why || 'No open request to decide on.'}</Meta>}
            </>
          )}
        </Card>
        <Card className="!p-step-4">
          <Field label="Prototype states" htmlFor="proto-state" hint="Preview how this record behaves in other access states.">
            <Select id="proto-state" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
              <option value="normal">Normal access</option>
              <option value="readonly">Read-only</option>
              <option value="conflict">Edit conflict</option>
            </Select>
          </Field>
        </Card>
      </aside>

      <Dialog open={dialog} onClose={() => setDialog(false)} title="Record decision"
        footer={<><Button variant="secondary" onClick={() => setDialog(false)}>Cancel</Button><Button disabled={!targetId} onClick={record}>Record decision</Button></>}>
        <Field label="Request" htmlFor="dec-target">
          <Select id="dec-target" value={targetId} onChange={(e) => setTarget(e.target.value)}>
            {open.map((r) => <option key={r.id} value={r.id}>{r.activity} · {r.changed}</option>)}
          </Select>
        </Field>
        <Field label="Decision note" htmlFor="dec-note" error={tried && !decision.trim() ? 'Write the decision before recording it.' : undefined} hint="The patient sees this note with the request. Write the decision yourself; nothing is suggested.">
          <Textarea id="dec-note" value={decision} onChange={(e) => setDecision(e.target.value)} />
        </Field>
      </Dialog>
    </div>
  )
}
