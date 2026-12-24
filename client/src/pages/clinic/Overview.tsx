import { useState } from 'react'
import { ChevronRight, CircleCheck, ClockAlert, Flag, Inbox, MoonStar, ShieldOff } from 'lucide-react'
import { useStore, type DeliveryStatus } from '../../store'
import { CLINIC, DEMO_NOW } from '../../data/demo'
import { PHOTOS } from '../../lib/photos'
import { ButtonLink, Card, Chip, EmptyState, Meta, Mono, Notice, PageBanner, Pill, RowTitle, SectionTitle, TextLink } from '../../ui'
import { DeliveryPill, fmtDate } from '../recovery/status'
import { NAMES, outOfHours } from './shared'

type Filter = 'needs' | 'overdue' | 'all'
interface Row { id: string; patient: string; reason: string; updated: string; owner: string | null; status: DeliveryStatus; urgent: boolean; overdue: boolean; to: string | null; blocked: string }

// Clearly fictional filler so the queue reads as a queue. No clinical detail.
const PLACEHOLDERS: Row[] = [
  { id: 'demo-b', patient: 'Demo patient B', reason: 'Asked to move an appointment', updated: '2026-12-23T15:10:00+03:00', owner: CLINIC.physio, status: 'delivered', urgent: false, overdue: false, to: null, blocked: 'Placeholder row' },
  { id: 'demo-c', patient: 'Demo patient C', reason: 'Follow-up form not returned', updated: '2026-12-18T09:00:00+03:00', owner: null, status: 'delivered', urgent: false, overdue: true, to: null, blocked: 'Placeholder row' },
]

export default function Overview() {
  const reviews = useStore((s) => s.reviews)
  const sharing = useStore((s) => s.sharing)
  const [filter, setFilter] = useState<Filter>('needs')

  const live: Row[] = reviews.filter((r) => r.status !== 'queued' && r.status !== 'failed').map((r) => ({
    id: r.id, patient: NAMES[r.patient], reason: `${r.changed} · ${r.activity}`, updated: r.createdAt, owner: r.owner, status: r.status, urgent: !!r.urgent, overdue: false,
    to: r.patient === 'neema' && sharing.active ? '/clinic/patients/neema' : null,
    blocked: r.patient === 'neema' ? 'Access revoked' : 'No shared record',
  }))
  const all = [...live, ...PLACEHOLDERS].sort((a, b) => Number(b.urgent) - Number(a.urgent) || Number(b.overdue) - Number(a.overdue) || b.updated.localeCompare(a.updated))
  const rows = all.filter((r) => (filter === 'all' ? true : filter === 'overdue' ? r.overdue : r.status !== 'reviewed'))
  const unassigned = all.filter((r) => !r.owner && r.status !== 'reviewed')
  const filters: { id: Filter; label: string }[] = [{ id: 'needs', label: 'Needs review' }, { id: 'overdue', label: 'Overdue' }, { id: 'all', label: 'All' }]

  const status = (r: Row) => (
    <span className="inline-flex flex-wrap gap-step-1">
      {r.urgent && <Pill tone="urgent" icon={Flag}>Urgent flag</Pill>}
      {r.overdue && <Pill tone="warn" icon={ClockAlert}>Overdue</Pill>}
      <DeliveryPill status={r.status} lang="en" />
    </span>
  )
  const action = (r: Row) => r.to
    ? <ButtonLink to={r.to} variant="secondary" size="sm" iconRight={ChevronRight}>Open review</ButtonLink>
    : <Meta className="inline-flex items-center gap-step-1"><ShieldOff className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden />{r.blocked}</Meta>

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-step-5 xl:gap-step-6 items-start">
      <div className="xl:col-span-9 min-w-0 flex flex-col gap-step-5">
        <PageBanner src={PHOTOS.doctor} position="object-[50%_35%]" className="md:!min-h-[160px]" sub={`Review queue · ${fmtDate(DEMO_NOW.date)}, ${DEMO_NOW.time} ${DEMO_NOW.tz}`}>{CLINIC.name}</PageBanner>
        <div className="flex flex-wrap gap-step-2" role="group" aria-label="Filter queue">
          {filters.map((f) => <Chip key={f.id} selected={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</Chip>)}
        </div>

        {rows.length === 0 ? <EmptyState icon={Inbox} title="Nothing in this view" /> : (
          <>
            <div className="hidden md:block bg-surface border border-outline-variant rounded-panel overflow-hidden">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-outline-variant">
                    {['Patient', 'Reason', 'Last update', 'Assigned to', 'Status', 'Action'].map((h) => <th key={h} scope="col" className="px-step-4 py-step-3 font-label text-label-meta font-semibold text-on-surface-variant">{h}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {rows.map((r) => (
                    <tr key={r.id} className="align-top">
                      <th scope="row" className="px-step-4 py-step-3 font-label text-label-control text-on-surface">{r.patient}</th>
                      <td className="px-step-4 py-step-3 font-body text-label-meta text-on-surface">{r.reason}</td>
                      <td className="px-step-4 py-step-3"><Mono as="span">{fmtDate(r.updated, 'en', true)}</Mono></td>
                      <td className="px-step-4 py-step-3 font-label text-label-meta">{r.owner ?? 'Unassigned'}</td>
                      <td className="px-step-4 py-step-3">{status(r)}</td>
                      <td className="px-step-4 py-step-3">{action(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="md:hidden flex flex-col gap-step-3">
              {rows.map((r) => (
                <li key={r.id} className="bg-surface border border-outline-variant rounded-panel p-step-4 flex flex-col gap-step-3">
                  <dl className="grid grid-cols-[104px_1fr] gap-x-step-3 gap-y-step-2 font-label text-label-meta">
                    <dt className="text-on-surface-variant">Patient</dt><dd className="font-semibold text-on-surface">{r.patient}</dd>
                    <dt className="text-on-surface-variant">Reason</dt><dd>{r.reason}</dd>
                    <dt className="text-on-surface-variant">Last update</dt><dd className="font-mono tnum">{fmtDate(r.updated, 'en', true)}</dd>
                    <dt className="text-on-surface-variant">Assigned to</dt><dd>{r.owner ?? 'Unassigned'}</dd>
                    <dt className="text-on-surface-variant">Status</dt><dd>{status(r)}</dd>
                  </dl>
                  {action(r)}
                </li>
              ))}
            </ul>
          </>
        )}
        <Meta>Rows named “Demo patient” are placeholders. All people in this workspace are fictional.</Meta>
      </div>

      <aside aria-label="Clinic status" className="xl:col-span-3 flex flex-col gap-step-5">
        <Card className="!p-step-4 flex flex-col gap-step-3">
          <RowTitle as="h2">Clinic hours</RowTitle>
          <Mono>{CLINIC.hours.en}</Mono>
          {outOfHours
            ? <Notice icon={MoonStar} role="status">Closed now ({DEMO_NOW.time}). Opens 08:00. Patients are told replies come during opening hours.</Notice>
            : <Notice tone="teal" icon={CircleCheck} role="status">Open now.</Notice>}
          <Meta>This inbox is not monitored for emergencies.</Meta>
        </Card>
        <Card className="!p-step-4 flex flex-col gap-step-3">
          <SectionTitle>Unassigned</SectionTitle>
          <p className="font-body text-body-reading text-on-surface-variant" aria-live="polite">{unassigned.length} follow-up{unassigned.length === 1 ? '' : 's'} without an owner</p>
          <ul className="flex flex-col divide-y divide-outline-variant">
            {unassigned.map((r) => <li key={r.id} className="py-step-2 font-label text-label-meta"><span className="font-semibold text-on-surface">{r.patient}</span> · {r.reason}</li>)}
          </ul>
          <TextLink to="/clinic/reviews" icon={Inbox}>Assign in Reviews</TextLink>
        </Card>
      </aside>
    </div>
  )
}
