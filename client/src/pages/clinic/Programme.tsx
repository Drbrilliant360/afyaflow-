import { useEffect, useRef, useState } from 'react'
import { Archive, ArrowDown, ArrowUp, BadgeCheck, Box, CircleAlert, CircleCheck, FilePen, ListChecks, LockKeyhole, Plus, Search, Trash2 } from 'lucide-react'
import { useStore, type PlanExercise } from '../../store'
import { CLINIC } from '../../data/demo'
import { Button, Card, Checkbox, cn, Dialog, Field, IconButton, Input, Meta, Mono, Notice, PageTitle, Pill, RowTitle, SectionTitle, Textarea } from '../../ui'
import { fmtDate } from '../recovery/status'
import { ExerciseGuide } from '../../guide/ExerciseGuide'
import { clipForExercise, webglAvailable } from '../../guide/catalog'

// Reviewed library entries are names only: the movement is shown by the animated guide. Dose and wording are the clinician's.
const LIBRARY = [
  { id: 'lib-knee-ext', name: 'Seated knee extension', area: 'Knee' },
  { id: 'lib-heel-raise', name: 'Supported heel raise', area: 'Ankle and calf' },
  { id: 'lib-walk', name: 'Short walk', area: 'General' },
  { id: 'lib-sit-stand', name: 'Sit to stand', area: 'Hip and knee' },
  { id: 'lib-shoulder-roll', name: 'Shoulder roll', area: 'Shoulder' },
  { id: 'lib-wall-press', name: 'Wall press', area: 'Shoulder and arm' },
  { id: 'lib-ankle-circle', name: 'Ankle circles', area: 'Ankle and calf' },
  { id: 'lib-side-reach', name: 'Standing side reach', area: 'Trunk' },
]
/** Stands in for the picture when the animated guide cannot be shown. It says so; it does not pretend to be a picture. */
const NoGuide = ({ name, why }: { name: string; why: string }) => (
  <div role="status" className="w-full aspect-[4/3] rounded-media border border-outline-variant bg-surface-container flex flex-col items-center justify-center gap-step-2 p-step-4 text-center">
    <Box className="w-6 h-6 text-on-surface-variant" strokeWidth={1.75} aria-hidden />
    <RowTitle as="p">{name}</RowTitle>
    <Meta>{why}</Meta>
  </div>
)
interface Draft { exercises: PlanExercise[]; restrictions: string; reviewDate: string; reason: string }
let savedDraft: Draft | null = null

const problems = (d: Draft) => {
  const out: string[] = []
  if (!d.exercises.length) out.push('Add at least one exercise.')
  d.exercises.forEach((e, i) => {
    if (!e.instructions.trim()) out.push(`${i + 1}. ${e.name}: instructions are required.`)
    if (!e.stop.trim()) out.push(`${i + 1}. ${e.name}: stop instructions are required.`)
    if (e.minutes === null && !e.reps?.trim()) out.push(`${i + 1}. ${e.name}: enter a duration or repetitions.`)
  })
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.reviewDate)) out.push('A review date is required.')
  else if (d.reviewDate <= '2026-12-24') out.push('The review date must be after today.')
  return out
}

export default function Programme() {
  const recovery = useStore((s) => s.recovery)
  const approvePlan = useStore((s) => s.approvePlan)
  const setRecovery = useStore((s) => s.setRecovery)
  const showToast = useStore((s) => s.showToast)
  const [draft, setDraft] = useState<Draft>(() => savedDraft ?? { exercises: recovery.exercises.map((e) => ({ ...e })), restrictions: recovery.restrictions, reviewDate: recovery.nextReview, reason: '' })
  const [query, setQuery] = useState('')
  const [preview, setPreview] = useState(LIBRARY[0].id)
  const [sel, setSel] = useState(0)
  const [checked, setChecked] = useState<string[] | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [agree, setAgree] = useState(false)
  const [noGuide, setNoGuide] = useState(false)

  // Unfinished edits survive leaving the page: they come back as the draft.
  const unsaved = useRef<Draft | null>(null)
  useEffect(() => { if (unsaved.current) unsaved.current = draft }, [draft])
  useEffect(() => () => { if (unsaved.current) savedDraft = unsaved.current }, [])
  const edit = (p: Partial<Draft>) => { unsaved.current ??= draft; setDraft((d) => ({ ...d, ...p })); setChecked(null) }
  const editEx = (i: number, p: Partial<PlanExercise>) => edit({ exercises: draft.exercises.map((e, k) => (k === i ? { ...e, ...p } : e)) })
  const move = (i: number, by: number) => {
    const next = [...draft.exercises]
    ;[next[i], next[i + by]] = [next[i + by], next[i]]
    edit({ exercises: next }); setSel(i + by)
  }
  const remove = (i: number) => {
    const gone = draft.exercises[i]
    showToast(`${gone.name} removed`, 'success', () => { setDraft((d) => (d.exercises.some((e) => e.id === gone.id) ? d : { ...d, exercises: [...d.exercises.slice(0, i), gone, ...d.exercises.slice(i)] })); setChecked(null) })
    edit({ exercises: draft.exercises.filter((_, k) => k !== i) }); setSel(Math.max(0, Math.min(sel, draft.exercises.length - 2)))
  }
  const shown = LIBRARY.filter((x) => `${x.name} ${x.area}`.toLowerCase().includes(query.trim().toLowerCase()))
  const lib = LIBRARY.find((x) => x.id === preview) ?? LIBRARY[0]
  const inPlan = draft.exercises.some((e) => e.name === lib.name)
  const libClip = clipForExercise(lib.name)
  // Whether the preview is the animated figure, or the plain panel that stands in for it.
  const shown3d = !!libClip && webglAvailable() && !noGuide
  const add = () => { edit({ exercises: [...draft.exercises, { id: `${lib.id}-${draft.exercises.length + 1}`, name: lib.name, minutes: null, reps: null, instructions: '', stop: '' }] }); setSel(draft.exercises.length) }
  const cur = draft.exercises[sel]
  const passed = checked !== null && checked.length === 0
  const canApprove = passed && !!draft.reason.trim()
  const approve = () => {
    setRecovery({ restrictions: draft.restrictions.trim() })
    approvePlan(draft.exercises, draft.reason.trim(), draft.reviewDate)
    savedDraft = null; unsaved.current = null
    setConfirm(false); setAgree(false); setChecked(null); setDraft((d) => ({ ...d, reason: '' }))
    showToast(`Version ${recovery.version + 1} assigned to Neema K.`)
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-step-5 xl:gap-step-6 items-start">
      <div className="xl:col-span-8 min-w-0 flex flex-col gap-step-5">
        <PageTitle sub={`Neema K. · editing from version ${recovery.version}. You write every instruction; nothing here is suggested for you.`}>Programme editor</PageTitle>

        <Card className="flex flex-col gap-step-4">
          <SectionTitle>Reviewed exercise library</SectionTitle>
          <Field label="Search library" htmlFor="lib-search">
            <div className="relative"><Search className="w-5 h-5 absolute left-step-3 top-1/2 -translate-y-1/2 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><Input id="lib-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-step-12" placeholder="Name or body area" /></div>
          </Field>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-step-4">
            <ul className="flex flex-col divide-y divide-outline-variant max-h-[264px] overflow-y-auto border-y border-outline-variant" aria-label="Library results">
              {shown.map((x) => (
                <li key={x.id}>
                  <button type="button" aria-pressed={preview === x.id} onClick={() => setPreview(x.id)} className={cn('w-full min-h-[52px] px-step-3 py-step-2 text-left flex flex-col', preview === x.id ? 'bg-primary-container text-on-primary-container' : 'hover:bg-surface-container')}>
                    <span className="font-label text-label-control">{x.name}</span><span className="font-label text-label-meta text-on-surface-variant">{x.area}</span>
                  </button>
                </li>
              ))}
              {!shown.length && <li className="p-step-3"><Meta>No library exercise matches “{query}”.</Meta></li>}
            </ul>
            <div className="flex flex-col gap-step-3">
              {libClip
                ? <ExerciseGuide key={lib.id} clip={libClip} className="w-full aspect-[4/3]" onUnavailable={() => setNoGuide(true)} fallback={<NoGuide name={lib.name} why="The animated guide is not available on this device." />} />
                : <NoGuide name={lib.name} why="There is no animated guide for this exercise." />}
              <div><RowTitle>{lib.name}</RowTitle><Meta>{lib.area} · {shown3d ? 'animated guide' : 'no animated guide'}</Meta></div>
              <Meta>{libClip
                ? 'The animation shows the general movement only. The patient follows the instructions you write, and sees a note saying so.'
                : 'The patient follows the instructions you write.'}</Meta>
              <Button variant="secondary" size="sm" icon={Plus} onClick={add} disabled={inPlan} className="self-start">Add to sequence</Button>
              {inPlan && <Meta>Already in the sequence.</Meta>}
            </div>
          </div>
        </Card>

        <Card className="flex flex-col gap-step-4">
          <SectionTitle>Sequence</SectionTitle>
          {!draft.exercises.length && <Meta>No exercises yet. Add one from the library.</Meta>}
          <ol className="flex flex-col gap-step-2">
            {draft.exercises.map((e, i) => (
              <li key={e.id} className={cn('rounded-control border flex flex-wrap sm:flex-nowrap items-center justify-end gap-step-2 p-step-2', sel === i ? 'border-primary bg-primary-container' : 'border-outline-variant')}>
                <button type="button" aria-pressed={sel === i} onClick={() => setSel(i)} className="basis-full sm:basis-0 flex-1 min-w-0 min-h-[44px] flex items-center gap-step-3 text-left rounded-control px-step-2">
                  <Mono as="span" className="w-5 shrink-0">{i + 1}</Mono><span className="font-label text-label-control line-clamp-2">{e.name}</span>
                </button>
                <IconButton icon={ArrowUp} label={`Move up: ${e.name}`} disabled={i === 0} className="disabled:opacity-40" onClick={() => move(i, -1)} />
                <IconButton icon={ArrowDown} label={`Move down: ${e.name}`} disabled={i === draft.exercises.length - 1} className="disabled:opacity-40" onClick={() => move(i, 1)} />
                <IconButton icon={Trash2} label={`Remove: ${e.name}`} onClick={() => remove(i)} />
              </li>
            ))}
          </ol>

          {cur && (
            <fieldset className="flex flex-col gap-step-4 border-t border-outline-variant pt-step-4">
              <legend className="font-title text-title-row-mobile md:text-title-row pt-step-4"><span className="flex items-center gap-step-2"><LockKeyhole className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><span className="min-w-0">{sel + 1}. {cur.name} · clinician-only fields</span></span></legend>
              <Field label="Instructions" htmlFor="ex-instr"><Textarea id="ex-instr" value={cur.instructions} onChange={(e) => editEx(sel, { instructions: e.target.value })} /></Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-step-4">
                <Field label="Duration (minutes)" htmlFor="ex-min" optional="or repetitions"><Input id="ex-min" type="number" inputMode="numeric" mono min={1} max={120} value={cur.minutes ?? ''} onChange={(e) => editEx(sel, { minutes: e.target.value === '' ? null : Math.max(1, Math.min(120, Number(e.target.value))) })} /></Field>
                <Field label="Repetitions" htmlFor="ex-reps" optional="or duration"><Input id="ex-reps" mono value={cur.reps ?? ''} placeholder="e.g. 2 × 10" onChange={(e) => editEx(sel, { reps: e.target.value || null })} /></Field>
              </div>
              <Field label="Stop instructions" htmlFor="ex-stop"><Textarea id="ex-stop" value={cur.stop} onChange={(e) => editEx(sel, { stop: e.target.value })} /></Field>
            </fieldset>
          )}
        </Card>

        <Card className="flex flex-col gap-step-4">
          <SectionTitle>Plan details</SectionTitle>
          <Field label="Restrictions" htmlFor="pl-restr" hint="Shown to the patient above the exercises."><Textarea id="pl-restr" value={draft.restrictions} onChange={(e) => edit({ restrictions: e.target.value })} /></Field>
          <Field label="Review date" htmlFor="pl-review"><Input id="pl-review" type="date" mono min="2026-12-25" value={draft.reviewDate} onChange={(e) => edit({ reviewDate: e.target.value })} className="max-w-[240px]" /></Field>
          <Field label="Reason for change" htmlFor="pl-reason" hint="Recorded in version history. Required to approve."><Input id="pl-reason" value={draft.reason} onChange={(e) => setDraft((d) => ({ ...d, reason: e.target.value }))} /></Field>

          <div aria-live="polite">
            {checked && checked.length > 0 && <Notice icon={CircleAlert} tone="warn" role="alert"><p className="font-semibold">Plan check found {checked.length} issue{checked.length === 1 ? '' : 's'}</p><ul className="list-disc pl-step-5 mt-step-1">{checked.map((c) => <li key={c}>{c}</li>)}</ul></Notice>}
            {passed && <Notice icon={CircleCheck} tone="teal" role="status">Plan check passed: required fields are complete. This checks completeness, not clinical suitability.</Notice>}
          </div>
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-step-2">
            <Button variant="secondary" icon={FilePen} onClick={() => { savedDraft = draft; showToast('Draft saved for this session. Not assigned.') }}>Save draft</Button>
            <Button variant="secondary" icon={ListChecks} onClick={() => setChecked(problems(draft))}>Check plan</Button>
            <Button icon={BadgeCheck} disabled={!canApprove} onClick={() => setConfirm(true)}>Approve and assign</Button>
          </div>
          {!canApprove && <Meta>{!passed ? 'Run “Check plan” with no issues before approving.' : 'Enter a reason for change to approve.'}</Meta>}
        </Card>

        <section aria-labelledby="versions" className="flex flex-col gap-step-3">
          <SectionTitle id="versions">Version history</SectionTitle>
          <ol className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant">
            {[...recovery.history].reverse().map((h) => (
              <li key={h.version} className="py-step-3 flex flex-wrap items-center justify-between gap-step-2">
                <div className="min-w-0"><p className="font-label text-label-control">Version {h.version} · {h.reason}</p><Mono>{fmtDate(h.date)} · {h.author}</Mono></div>
                {h.version === recovery.version ? <Pill tone="teal" icon={CircleCheck}>Current</Pill> : <Pill icon={Archive}>Retired</Pill>}
              </li>
            ))}
          </ol>
        </section>
      </div>

      <aside aria-label="Patient preview" className="xl:col-span-4 xl:sticky xl:top-step-8">
        <Card className="flex flex-col gap-step-3">
          <RowTitle as="h2">Patient preview</RowTitle>
          <Meta>What Neema K. will see after approval. Draft, not assigned.</Meta>
          <Mono>Next review {draft.reviewDate ? fmtDate(draft.reviewDate) : 'not set'}</Mono>
          {draft.restrictions.trim() && <Notice icon={LockKeyhole}>From your clinician: {draft.restrictions}</Notice>}
          <ol className="flex flex-col divide-y divide-outline-variant">
            {draft.exercises.map((e, i) => (
              <li key={e.id} className="py-step-3 flex flex-col gap-step-1">
                <p className="font-label text-label-control">{i + 1}. {e.name}</p>
                {(e.minutes !== null || e.reps) && <Mono>{[e.minutes !== null ? `${e.minutes} min` : null, e.reps].filter(Boolean).join(' · ')}</Mono>}
                <p className="font-body text-label-meta text-on-surface-variant">{e.instructions || 'No instructions entered.'}</p>
                {e.stop && <p className="font-body text-label-meta text-on-surface">{e.stop}</p>}
              </li>
            ))}
          </ol>
        </Card>
      </aside>

      <Dialog open={confirm} onClose={() => setConfirm(false)} title="Approve and assign?"
        footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button><Button disabled={!agree} onClick={approve}>Approve and assign</Button></>}>
        <p className="font-body text-body-reading">Version {recovery.version + 1} will replace version {recovery.version} for Neema K. The previous version is retired and her Recovery screen updates.</p>
        <Mono>{draft.exercises.length} exercises · next review {fmtDate(draft.reviewDate)} · {CLINIC.physio}</Mono>
        <p className="font-body text-body-reading text-on-surface-variant">Reason: {draft.reason}</p>
        <Checkbox checked={agree} onChange={setAgree}>I have reviewed this plan and take clinical responsibility for it.</Checkbox>
      </Dialog>
    </div>
  )
}
