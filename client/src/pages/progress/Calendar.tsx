import { useState, type DragEvent } from 'react'
import { Activity as ActivityIcon, Building2, CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardCheck, CookingPot, LockKeyhole, MessageSquareWarning, Moon, Plus, SkipForward, TriangleAlert, Undo2, type LucideIcon } from 'lucide-react'
import { useStore, type Activity } from '../../store'
import { useL, useT } from '../../lib/i18n'
import { DEMO_NOW } from '../../data/demo'
import { PHOTOS } from '../../lib/photos'
import { Button, ButtonLink, Checkbox, cn, Dialog, EmptyState, Field, FieldError, focusFirstInvalid, IconButton, Input, Marker, Meta, Mono, Notice, PageBanner, Pill, Segmented, Select, Time24, type MarkerState } from '../../ui'

type Slot = Activity['slot']
type Scope = 'one' | 'future'
const SLOTS: Slot[] = ['Morning', 'Afternoon', 'Evening']
const KINDS: Activity['kind'][] = ['move', 'meal', 'checkin', 'rest', 'clinic']
const KIND_ICON: Record<Activity['kind'], LucideIcon> = { move: ActivityIcon, meal: CookingPot, checkin: ClipboardCheck, rest: Moon, clinic: Building2 }
const RECUR: Activity['recurrence'][] = ['Once', 'Selected days', 'Every week', 'Every month']
const DAY = { en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], sw: ['Jtt', 'Jnn', 'Jtn', 'Alh', 'Iju', 'Jms', 'Jpl'] }
const MONTH = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], sw: ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ago', 'Sep', 'Okt', 'Nov', 'Des'] }
const TODAY = DEMO_NOW.date
/** Neema's clinician-set item. It is display-only here: changes go through a review request. */
const ASSIGNED: Activity = { id: 'assigned-care', title: 'Assigned recovery exercises', titleSw: 'Mazoezi ya urejeshaji uliyopangiwa', date: TODAY, slot: 'Afternoon', time: '16:00', kind: 'clinic', status: 'planned', locked: true, recurrence: 'Selected days' }

const parse = (iso: string) => new Date(`${iso}T00:00:00Z`)
const fmt = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (iso: string, n: number) => { const d = parse(iso); d.setUTCDate(d.getUTCDate() + n); return fmt(d) }
const weekday = (iso: string) => (parse(iso).getUTCDay() + 6) % 7
const mondayOf = (iso: string) => addDays(iso, -weekday(iso))
const addMonths = (iso: string, n: number) => { const d = parse(iso); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); return fmt(d) }
const stateOf = (a: Activity): MarkerState => (a.status === 'done' ? 'done' : a.status === 'skipped' ? 'skipped' : a.kind === 'rest' ? 'rest' : 'scheduled')
const byTime = (a: Activity, b: Activity) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || a.time.localeCompare(b.time)

export default function Calendar() {
  const t = useT(), l = useL()
  const lang = useStore((s) => s.lang)
  const account = useStore((s) => s.account)
  const stored = useStore((s) => s.calendar)
  const [view, setView] = useState<'week' | 'month'>('week')
  const [cursor, setCursor] = useState(TODAY)
  const [openId, setOpenId] = useState<string | null>(null)
  const [target, setTarget] = useState<{ date: string; slot: Slot } | null>(null)
  const [adding, setAdding] = useState(false)

  const items = account === 'neema' ? [...stored, ASSIGNED] : stored
  const title = (a: Activity) => (lang === 'sw' && a.titleSw ? a.titleSw : a.title)
  const slotLabel: Record<Slot, string> = { Morning: t('Morning', 'Asubuhi'), Afternoon: t('Afternoon', 'Mchana'), Evening: t('Evening', 'Jioni') }
  const short = (iso: string) => `${DAY[lang][weekday(iso)]} ${parse(iso).getUTCDate()} ${MONTH[lang][parse(iso).getUTCMonth()]}`
  const week = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(cursor), i))
  const weekItems = items.filter((a) => a.date >= week[0] && a.date <= week[6])
  const range = view === 'week'
    ? `${parse(week[0]).getUTCDate()} ${MONTH[lang][parse(week[0]).getUTCMonth()]} – ${parse(week[6]).getUTCDate()} ${MONTH[lang][parse(week[6]).getUTCMonth()]} ${parse(week[6]).getUTCFullYear()}`
    : `${MONTH[lang][parse(cursor).getUTCMonth()]} ${parse(cursor).getUTCFullYear()}`
  const step = (n: number) => setCursor(view === 'week' ? addDays(mondayOf(cursor), 7 * n) : addMonths(cursor, n))
  const monthStart = `${cursor.slice(0, 8)}01`
  const gridStart = mondayOf(monthStart)
  const monthDays = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)).filter((d, i) => i < 7 || mondayOf(d).slice(0, 7) === monthStart.slice(0, 7))
  const open = items.find((a) => a.id === openId) ?? null

  const drop = (e: DragEvent, date: string, slot: Slot) => {
    e.preventDefault()
    const a = items.find((x) => x.id === e.dataTransfer.getData('text/plain'))
    if (!a || a.locked || (a.date === date && a.slot === slot)) return
    setTarget({ date, slot }); setOpenId(a.id)
  }
  const chip = (a: Activity, compact?: boolean) => { const Kind = KIND_ICON[a.kind]; return (
    <button key={a.id} type="button" draggable={!a.locked && !compact} onDragStart={(e) => e.dataTransfer.setData('text/plain', a.id)} onClick={() => { setTarget(null); setOpenId(a.id) }}
      className={cn('pressable w-full text-left rounded-control border bg-surface hover:bg-surface-container flex gap-step-2', compact ? 'items-center min-h-[56px] px-step-3 py-step-2' : 'flex-col p-step-2 min-h-[44px]', a.date === TODAY && a.status === 'planned' ? 'border-primary' : 'border-outline-variant')}>
      <span className="flex items-center gap-step-1 shrink-0"><Marker state={stateOf(a)} /><Kind className="w-4 h-4 text-on-surface-variant" strokeWidth={1.75} aria-hidden />{a.locked && <LockKeyhole className="w-4 h-4 text-on-surface-variant" strokeWidth={1.75} aria-hidden />}</span>
      <span className="flex-1 min-w-0 flex flex-col">
        <span className={cn('font-label text-label-meta text-on-surface break-words', compact && 'text-label-control')}>{title(a)}</span>
        <span className="font-mono text-mono-data tnum text-on-surface-variant">{[compact ? slotLabel[a.slot] : '', a.time, a.status === 'done' ? l('done') : a.status === 'skipped' ? t('Skipped', 'Imerukwa') : ''].filter(Boolean).join(' · ')}</span>
      </span>
    </button>
  ) }

  return (
    <div className="flex flex-col gap-step-5">
      <PageBanner src={PHOTOS.sideReach} position="object-[50%_42%]" sub={t('Move, skip or add anything. Your other plans stay as they are.', 'Hamisha, ruka au ongeza chochote. Mipango yako mingine haibadiliki.')}>{l('calendar')}</PageBanner>
      <div className="flex flex-wrap items-center justify-between gap-step-3">
        <h2 className="font-headline text-headline-section-mobile md:text-headline-section" aria-live="polite">{range}</h2>
        <Button icon={Plus} onClick={() => setAdding(true)}>{t('Add activity', 'Ongeza shughuli')}</Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-step-2">
        <Segmented label={t('Calendar view', 'Mwonekano wa ratiba')} value={view} onChange={setView} options={[{ id: 'week', label: t('Week', 'Wiki') }, { id: 'month', label: t('Month', 'Mwezi') }]} />
        <div className="flex items-center gap-step-2">
        <IconButton icon={ChevronLeft} label={t('Previous', 'Iliyotangulia')} onClick={() => step(-1)} />
        <Button variant="secondary" size="sm" onClick={() => setCursor(TODAY)}>{l('today')}</Button>
        <IconButton icon={ChevronRight} label={t('Next', 'Inayofuata')} onClick={() => step(1)} />
        </div>
      </div>

      {view === 'week' && weekItems.length === 0 && (
        <EmptyState icon={CalendarDays} title={t('Nothing is planned for this week yet.', 'Hakuna kilichopangwa wiki hii bado.')}>
          <Button variant="secondary" size="sm" icon={Plus} onClick={() => setAdding(true)}>{t('Add activity', 'Ongeza shughuli')}</Button>
          <Button variant="ghost" size="sm" onClick={() => setCursor(TODAY)}>{t('Back to this week', 'Rudi wiki hii')}</Button>
        </EmptyState>
      )}

      {view === 'week' && weekItems.length > 0 && (
        <>
          <div className="hidden rail:grid grid-cols-[72px_repeat(7,minmax(0,1fr))] border border-outline-variant rounded-panel bg-surface overflow-hidden" role="grid" aria-label={range}>
            <div role="row" className="contents">
              <span role="columnheader" className="border-b border-outline-variant" />
              {week.map((d) => (
                <div key={d} role="columnheader" className={cn('px-step-2 py-step-3 border-b border-l border-outline-variant flex flex-col', d === TODAY && 'bg-primary-container')}>
                  <span className="font-label text-label-meta text-on-surface-variant">{DAY[lang][weekday(d)]}</span>
                  <span className="font-mono text-mono-data tnum text-on-surface">{parse(d).getUTCDate()}{d === TODAY ? ` · ${l('today')}` : ''}</span>
                </div>
              ))}
            </div>
            {SLOTS.map((slot) => (
              <div key={slot} role="row" className="contents">
                <div role="rowheader" className="p-step-2 border-b border-outline-variant font-label text-label-meta text-on-surface-variant [.contents:last-child>&]:border-b-0">{slotLabel[slot]}</div>
                {week.map((d) => (
                  <div key={d} role="gridcell" onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, d, slot)}
                    className="min-h-[104px] p-step-1 border-b border-l border-outline-variant flex flex-col gap-step-1 [.contents:last-child>&]:border-b-0">
                    {weekItems.filter((a) => a.date === d && a.slot === slot).sort(byTime).map((a) => chip(a))}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <Meta className="hidden rail:block">{t('Drag an item to another cell, or select it and choose "Move to date".', 'Buruta shughuli hadi kisanduku kingine, au ichague kisha utumie "Hamishia tarehe".')}</Meta>

          <ol className="rail:hidden flex flex-col gap-step-4">
            {week.filter((d) => weekItems.some((a) => a.date === d)).map((d) => (
              <li key={d} className="flex flex-col gap-step-2">
                <h2 className="flex items-center gap-step-2 font-label text-label-control text-on-surface border-b border-outline-variant pb-step-2">
                  <span className="font-mono tnum">{short(d)}</span>{d === TODAY && <Pill tone="teal">{l('today')}</Pill>}
                </h2>
                {weekItems.filter((a) => a.date === d).sort(byTime).map((a) => chip(a, true))}
              </li>
            ))}
          </ol>
        </>
      )}

      {view === 'month' && (
        <div className="grid grid-cols-7 gap-px bg-outline-variant border border-outline-variant rounded-panel overflow-hidden">
          {DAY[lang].map((d) => <span key={d} className="bg-surface-container py-step-2 text-center font-label text-label-small xs:text-label-meta text-on-surface-variant">{d}</span>)}
          {monthDays.map((d) => {
            const n = items.filter((a) => a.date === d).length, inMonth = d.slice(0, 7) === monthStart.slice(0, 7)
            return (
              <button key={d} type="button" onClick={() => { setCursor(d); setView('week') }}
                aria-label={`${short(d)}: ${n} ${t(n === 1 ? 'activity' : 'activities', 'shughuli')}`}
                className={cn('min-h-[56px] md:min-h-[80px] p-step-1 md:p-step-2 flex flex-col items-start gap-step-1 hover:bg-surface-container', d === TODAY ? 'bg-primary-container' : 'bg-surface', !inMonth && 'text-on-surface-variant/60')}>
                <span className={cn('font-mono text-mono-data tnum', d === TODAY && 'font-semibold text-on-primary-container')}>{parse(d).getUTCDate()}</span>
                {n > 0 && <span className="font-mono text-label-small tnum px-[6px] rounded-full border border-primary text-primary bg-surface">{n}</span>}
              </button>
            )
          })}
        </div>
      )}
      {view === 'month' && <Meta>{t('The number shows how many activities are planned that day. Select a day to open its week.', 'Namba inaonyesha shughuli zilizopangwa siku hiyo. Chagua siku kufungua wiki yake.')}</Meta>}

      <ItemDialog key={`${openId}-${target?.date}-${target?.slot}`} item={open} items={items} target={target} onClose={() => { setOpenId(null); setTarget(null) }} title={title} slotLabel={slotLabel} short={short} />
      <AddDialog key={String(adding)} open={adding} onClose={() => setAdding(false)} items={items} defaultDate={week.includes(TODAY) ? TODAY : week[0]} slotLabel={slotLabel} />
    </div>
  )
}

function useLabels() {
  const t = useT()
  return {
    kind: { move: t('Movement', 'Mazoezi'), meal: t('Meal', 'Mlo'), checkin: t('Check-in', 'Tathmini'), rest: t('Rest', 'Mapumziko'), clinic: t('Clinic review', 'Mapitio ya kliniki') } as Record<Activity['kind'], string>,
    recur: { Once: t('Once', 'Mara moja'), 'Selected days': t('Selected days', 'Siku zilizochaguliwa'), 'Every week': t('Every week', 'Kila wiki'), 'Every month': t('Every month', 'Kila mwezi') } as Record<Activity['recurrence'], string>,
  }
}
const DETAILS: Partial<Record<Activity['kind'], string>> = { move: '/move', meal: '/eat', checkin: '/check-in?when=evening', clinic: '/recovery' }

function ItemDialog({ item, items, target, onClose, title, slotLabel, short }: { item: Activity | null; items: Activity[]; target: { date: string; slot: Slot } | null; onClose: () => void; title: (a: Activity) => string; slotLabel: Record<Slot, string>; short: (iso: string) => string }) {
  const t = useT(), l = useL(), labels = useLabels()
  const updateActivity = useStore((s) => s.updateActivity)
  const completeSession = useStore((s) => s.completeSession)
  const hydrate = useStore((s) => s.hydrate)
  const updateToday = useStore((s) => s.updateToday)
  const showToast = useStore((s) => s.showToast)
  const today = useStore((s) => s.today)
  const week = useStore((s) => s.week)
  const [moving, setMoving] = useState(!!target)
  const [date, setDate] = useState(target?.date ?? item?.date ?? TODAY)
  const [slot, setSlot] = useState<Slot>(target?.slot ?? item?.slot ?? 'Morning')
  const [time, setTime] = useState(item?.time ?? '')
  const [scope, setScope] = useState<Scope | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [moveTried, setMoveTried] = useState(false)
  if (!item) return null

  const Kind = KIND_ICON[item.kind]
  const recurring = item.recurrence !== 'Once'
  const conflicts = items.filter((a) => a.id !== item.id && a.date === date && a.slot === slot)
  const changed = date !== item.date || slot !== item.slot || time !== item.time
  const canSave = !!date && changed && (!recurring || !!scope) && (conflicts.length === 0 || confirmed)
  const setStatus = (status: Activity['status']) => {
    updateActivity(item.id, { status })
    if (item.id === 'c4') {
      if (status === 'done') completeSession(today.minutes)
      else {
        hydrate({ week: week.map((d, i) => (i === 3 ? (status === 'skipped' ? 'skipped' : 'today') : d)) })
        if (status === 'planned') updateToday({ status: 'upnext', minutesDone: 0 })
      }
    }
    showToast(status === 'done' ? t('Marked as done', 'Imewekwa kuwa imekamilika') : status === 'skipped' ? t('Skipped. Your other plans are unchanged.', 'Imerukwa. Mipango mingine haijabadilika.') : t('Back on your plan', 'Imerudishwa kwenye ratiba'))
    onClose()
  }
  const blocked = !date ? t('Choose a new date.', 'Chagua tarehe mpya.')
    : !changed ? t('Choose a different date, part of the day or time.', 'Chagua tarehe, kipindi au muda tofauti.')
    : recurring && !scope ? t('Choose whether to move only this one or all future ones.', 'Chagua kama unahamisha hii tu au zote zijazo.')
    : conflicts.length > 0 && !confirmed ? t('Confirm that you want both activities at the same time of day.', 'Thibitisha kwamba unataka shughuli zote mbili katika kipindi hicho.') : ''
  const trySave = () => { if (canSave) saveMove(); else setMoveTried(true) }
  const saveMove = () => {
    updateActivity(item.id, { date, slot, time, ...(scope === 'one' ? { recurrence: 'Once' as const } : {}) })
    showToast(scope === 'future' ? t('This and future items moved', 'Hii na zijazo zimehamishwa') : t('Activity moved', 'Shughuli imehamishwa'))
    onClose()
  }

  return (
    <Dialog open onClose={onClose} title={moving ? t('Move to date', 'Hamishia tarehe') : title(item)}
      footer={moving
        ? <><Button variant="secondary" onClick={() => (target ? onClose() : setMoving(false))}>{l('cancel')}</Button><Button onClick={trySave}>{t('Save move', 'Hifadhi uhamisho')}</Button></>
        : item.locked ? <><Button variant="secondary" onClick={onClose}>{t('Close', 'Funga')}</Button><ButtonLink to="/recovery/review" icon={MessageSquareWarning}>{t('Request a change', 'Omba mabadiliko')}</ButtonLink></>
        : item.status === 'planned' ? <><Button variant="secondary" icon={SkipForward} onClick={() => setStatus('skipped')}>{t('Skip', 'Ruka')}</Button><Button icon={Check} onClick={() => setStatus('done')}>{t('Mark as done', 'Weka imekamilika')}</Button></>
        : <Button variant="secondary" icon={Undo2} onClick={() => setStatus('planned')}>{t('Put back on plan', 'Rudisha kwenye ratiba')}</Button>}>
      {moving ? (
        <>
          <Mono>{title(item)} · {short(item.date)} · {slotLabel[item.slot]}{item.time ? ` · ${item.time}` : ''}</Mono>
          <div className="grid grid-cols-1 xs:grid-cols-2 gap-step-3">
            <Field label={t('New date', 'Tarehe mpya')} htmlFor="mv-date"><Input id="mv-date" type="date" mono value={date} onChange={(e) => { setDate(e.target.value); setConfirmed(false) }} /></Field>
            <Field label={t('Part of day', 'Kipindi cha siku')} htmlFor="mv-slot"><Select id="mv-slot" value={slot} onChange={(e) => { setSlot(e.target.value as Slot); setConfirmed(false) }}>{SLOTS.map((s) => <option key={s} value={s}>{slotLabel[s]}</option>)}</Select></Field>
          </div>
          <Field label={t('Time', 'Muda')} htmlFor="mv-time" optional={t('optional', 'si lazima')} hint={t('24-hour East Africa Time', 'Saa 24, Saa za Afrika Mashariki')}><Time24 id="mv-time" label={t('Time', 'Muda')} value={time} onChange={(v) => setTime(v)} /></Field>
          {recurring && (
            <fieldset className="flex flex-col gap-step-2">
              <legend className="font-label text-label-meta font-semibold mb-step-2">{t('This activity repeats', 'Shughuli hii hujirudia')} · {labels.recur[item.recurrence]}</legend>
              <Segmented label={t('Apply the change to', 'Tumia mabadiliko kwa')} value={scope} onChange={setScope} options={[{ id: 'one', label: t('Only this one', 'Hii tu') }, { id: 'future', label: t('This and future items', 'Hii na zijazo') }]} />
            </fieldset>
          )}
          <div aria-live="polite" className="flex flex-col gap-step-2">
            {conflicts.length > 0 ? (
              <>
                <Notice tone="warn" icon={TriangleAlert}>
                  {t('Already planned at that time:', 'Tayari kuna mpango wakati huo:')} {conflicts.map((c) => `${title(c)}${c.time ? ` (${c.time})` : ''}`).join(', ')}
                </Notice>
                <Checkbox checked={confirmed} onChange={setConfirmed}>{t('Keep both in this part of the day', 'Weka zote mbili katika kipindi hiki')}</Checkbox>
              </>
            ) : changed && date ? <Notice>{t(`No conflicts on ${short(date)}, ${slotLabel[slot].toLowerCase()}.`, `Hakuna mgongano ${short(date)}, ${slotLabel[slot].toLowerCase()}.`)}</Notice> : null}
            {moveTried && blocked && <FieldError>{blocked}</FieldError>}
          </div>
        </>
      ) : (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-step-4 gap-y-step-2 font-label text-label-meta">
            <dt className="text-on-surface-variant">{t('When', 'Lini')}</dt><dd className="font-mono tnum text-on-surface">{short(item.date)} · {slotLabel[item.slot]}{item.time ? ` · ${item.time}` : ''}</dd>
            <dt className="text-on-surface-variant">{t('Type', 'Aina')}</dt><dd className="text-on-surface flex items-center gap-step-2"><Kind className="w-4 h-4 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden />{labels.kind[item.kind]}</dd>
            <dt className="text-on-surface-variant">{t('Repeats', 'Hujirudia')}</dt><dd className="text-on-surface">{labels.recur[item.recurrence]}</dd>
            <dt className="text-on-surface-variant">{t('Status', 'Hali')}</dt><dd className="text-on-surface flex items-center gap-step-1"><Marker state={stateOf(item)} />{item.status === 'done' ? l('done') : item.status === 'skipped' ? t('Skipped', 'Imerukwa') : t('Planned', 'Imepangwa')}</dd>
          </dl>
          {item.locked ? (
            <Notice icon={LockKeyhole}>{t('Your clinician set this activity. To move or change it, send a review request.', 'Shughuli hii imewekwa na mtaalamu wako. Ili kuihamisha au kuibadili, tuma ombi la mapitio.')}</Notice>
          ) : (
            <div className="flex flex-wrap gap-step-2">
              {DETAILS[item.kind] && <ButtonLink to={DETAILS[item.kind]!} variant="secondary" size="sm" iconRight={ChevronRight}>{t('View details', 'Angalia maelezo')}</ButtonLink>}
              <Button variant="secondary" size="sm" icon={CalendarDays} onClick={() => setMoving(true)}>{t('Move to date', 'Hamishia tarehe')}</Button>
            </div>
          )}
        </>
      )}
    </Dialog>
  )
}

function AddDialog({ open, onClose, items, defaultDate, slotLabel }: { open: boolean; onClose: () => void; items: Activity[]; defaultDate: string; slotLabel: Record<Slot, string> }) {
  const t = useT(), l = useL(), labels = useLabels()
  const addActivity = useStore((s) => s.addActivity)
  const showToast = useStore((s) => s.showToast)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(defaultDate)
  const [slot, setSlot] = useState<Slot>('Evening')
  const [time, setTime] = useState('18:00')
  const [kind, setKind] = useState<Activity['kind']>('move')
  const [recurrence, setRecurrence] = useState<Activity['recurrence']>('Once')
  const [tried, setTried] = useState(false)
  const clash = items.filter((a) => a.date === date && a.slot === slot)
  const save = () => {
    setTried(true)
    if (!title.trim() || !date) { focusFirstInvalid(); return }
    addActivity({ title: title.trim(), date, slot, time, kind, status: 'planned', recurrence })
    showToast(t('Activity added', 'Shughuli imeongezwa'))
    onClose()
  }
  return (
    <Dialog open={open} onClose={onClose} title={t('Add activity', 'Ongeza shughuli')}
      footer={<><Button variant="secondary" onClick={onClose}>{l('cancel')}</Button><Button icon={Plus} onClick={save}>{t('Add to calendar', 'Ongeza kwenye ratiba')}</Button></>}>
      <Field label={t('Title', 'Jina')} htmlFor="add-title" error={tried && !title.trim() ? t('Give the activity a short name.', 'Ipe shughuli jina fupi.') : undefined}>
        <Input id="add-title" value={title} maxLength={60} invalid={tried && !title.trim()} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <div className="grid grid-cols-1 xs:grid-cols-2 gap-step-3">
        <Field label={t('Date', 'Tarehe')} htmlFor="add-date" error={tried && !date ? t('Choose a date.', 'Chagua tarehe.') : undefined}><Input id="add-date" type="date" mono value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label={t('Part of day', 'Kipindi cha siku')} htmlFor="add-slot"><Select id="add-slot" value={slot} onChange={(e) => setSlot(e.target.value as Slot)}>{SLOTS.map((s) => <option key={s} value={s}>{slotLabel[s]}</option>)}</Select></Field>
        <Field label={t('Time', 'Muda')} htmlFor="add-time" optional={t('optional', 'si lazima')}><Time24 id="add-time" label={t('Time', 'Muda')} value={time} onChange={(v) => setTime(v)} /></Field>
        <Field label={t('Type', 'Aina')} htmlFor="add-kind"><Select id="add-kind" value={kind} onChange={(e) => setKind(e.target.value as Activity['kind'])}>{KINDS.map((k) => <option key={k} value={k}>{labels.kind[k]}</option>)}</Select></Field>
      </div>
      <Field label={t('Repeats', 'Hujirudia')} htmlFor="add-recur"><Select id="add-recur" value={recurrence} onChange={(e) => setRecurrence(e.target.value as Activity['recurrence'])}>{RECUR.map((r) => <option key={r} value={r}>{labels.recur[r]}</option>)}</Select></Field>
      {clash.length > 0 && <Notice tone="warn" icon={TriangleAlert} role="status">{t('Already planned in that part of the day:', 'Tayari kuna mpango katika kipindi hicho:')} {clash.map((c) => c.title).join(', ')}. {t('You can still add this.', 'Bado unaweza kuongeza hii.')}</Notice>}
    </Dialog>
  )
}
