import { useState } from 'react'
import { Activity, AlarmClock, AlarmClockOff, BellOff, BellRing, Building2, CalendarDays, Check, CookingPot, Minus, MoonStar, Pencil, Plus, ShieldAlert, Trash2, type LucideIcon } from 'lucide-react'
import { useStore, type Reminder } from '../../store'
import { useL, useT } from '../../lib/i18n'
import { DEMO_NOW } from '../../data/demo'
import { Button, ButtonLink, Card, Chip, ConfirmDialog, Dialog, Emblem, EmptyState, Field, FieldError, Meta, Mono, Notice, PageTitle, Pill, RowTitle, Select, Switch, Tabs, Time24 } from '../../ui'
import { isQuiet, useQuietHours } from './quietHours'

type Tab = 'upcoming' | 'history'
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const DAYS_SW: Record<string, string> = { Mon: 'Jtt', Tue: 'Jnn', Wed: 'Jtn', Thu: 'Alh', Fri: 'Iju', Sat: 'Jms', Sun: 'Jpl' }
const KINDS: Reminder['kind'][] = ['workout', 'meal', 'clinic', 'planning']
const KIND_ICON: Record<Reminder['kind'], LucideIcon> = { workout: Activity, meal: CookingPot, clinic: Building2, planning: CalendarDays }
const HISTORY = [
  { id: 'h1', when: 'Wed 23 Dec · 06:20', label: 'Morning mobility', sw: 'Mazoezi mepesi ya asubuhi', opened: true },
  { id: 'h2', when: 'Mon 21 Dec · 06:20', label: 'Morning mobility', sw: 'Mazoezi mepesi ya asubuhi', opened: true },
  { id: 'h3', when: 'Sun 20 Dec · 17:00', label: 'Plan next week', sw: 'Panga wiki ijayo', opened: false },
]
const plus10 = (time: string) => { const [h, m] = time.split(':').map(Number); const n = (h * 60 + m + 10) % 1440; return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}` }

export default function Reminders() {
  const t = useT(), l = useL()
  const lang = useStore((s) => s.lang)
  const reminders = useStore((s) => s.reminders)
  const urgent = useStore((s) => s.urgent)
  const permission = useStore((s) => s.notifications)
  const { updateReminder, removeReminder, setNotifications, showToast } = useStore.getState()
  const quiet = useQuietHours()
  const [tab, setTab] = useState<Tab>('upcoming')
  const [editing, setEditing] = useState<Reminder | 'new' | null>(null)
  const [removing, setRemoving] = useState<Reminder | null>(null)

  const kindLabel: Record<Reminder['kind'], string> = { workout: t('Workout', 'Mazoezi'), meal: t('Meal', 'Mlo'), clinic: t('Clinic review', 'Mapitio ya kliniki'), planning: t('Weekly planning', 'Mpango wa wiki') }
  const day = (d: string) => (lang === 'sw' ? DAYS_SW[d] ?? d : d)
  const allow = async () => {
    if (typeof Notification === 'undefined') {
      setNotifications('denied')
      showToast(t('This browser cannot show notifications. Your in-app schedule still works.', 'Kivinjari hiki hakiwezi kuonyesha arifa. Ratiba yako ndani ya programu bado inafanya kazi.'), 'error')
      return
    }
    const result = await Notification.requestPermission()
    setNotifications(result)
    if (result === 'granted') showToast(t('Notifications are on for this device', 'Arifa zimewashwa kwenye kifaa hiki'))
    else if (result === 'denied') showToast(t('Notifications are blocked. You can allow them in your browser settings for this site.', 'Arifa zimezuiwa. Unaweza kuziruhusu kwenye mipangilio ya kivinjari chako kwa tovuti hii.'), 'error')
  }

  return (
    <div className="grid grid-cols-1 rail:grid-cols-12 gap-step-5 rail:gap-step-6 items-start">
      <div className="rail:col-span-8 flex flex-col gap-step-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-step-4">
          <PageTitle sub={t('Gentle prompts at times you choose. Each reminder is sent once.', 'Vikumbusho vya upole kwa nyakati unazochagua. Kila kikumbusho hutumwa mara moja.')}>{l('reminders')}</PageTitle>
          <Button icon={Plus} onClick={() => setEditing('new')} disabled={urgent} className="self-start md:self-auto shrink-0">{t('Add reminder', 'Ongeza kikumbusho')}</Button>
        </div>
        <Tabs label={l('reminders')} value={tab} onChange={setTab} tabs={[{ id: 'upcoming', label: t('Upcoming', 'Vijavyo') }, { id: 'history', label: t('History', 'Historia') }]} />

        {urgent && (
          <Notice tone="urgent" icon={ShieldAlert} role="alert" className="p-step-5">
            <p className="font-title text-title-row">{t('Reminders are held.', 'Vikumbusho vimesimamishwa.')}</p>
            <p className="mt-step-1">{t('A warning sign is active, so no reminders are sent and new ones cannot be added. Seek urgent medical care now. Do not wait for a message from the clinic.', 'Kuna dalili ya tahadhari, kwa hiyo hakuna kikumbusho kinachotumwa wala kuongezwa. Tafuta huduma ya dharura sasa. Usisubiri ujumbe kutoka kliniki.')}</p>
            <ButtonLink to="/recovery/help?urgent=1" variant="secondary" size="sm" className="mt-step-3">{t('View emergency options', 'Angalia msaada wa dharura')}</ButtonLink>
          </Notice>
        )}

        {tab === 'upcoming' && !urgent && (reminders.length === 0 ? (
          <EmptyState icon={BellOff} title={t('No reminders yet.', 'Hakuna vikumbusho bado.')}>
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => setEditing('new')}>{t('Add reminder', 'Ongeza kikumbusho')}</Button>
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-step-3">
            {reminders.map((r) => {
              const held = r.on && isQuiet(r.time, quiet.from, quiet.to)
              const Kind = KIND_ICON[r.kind]
              return (
                <Card as="article" key={r.id} className="flex flex-col gap-step-2 !py-step-3">
                  <div className="flex items-center gap-step-3">
                    <Kind className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden />
                    <div className="flex-1 min-w-0"><Switch checked={r.on} onChange={(on) => updateReminder(r.id, { on, snoozedUntil: undefined })} label={r.label} description={kindLabel[r.kind]} /></div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-step-3 gap-y-step-1">
                    <Mono as="span" className="!text-on-surface">{r.time} · {r.days.map(day).join(', ')}</Mono>
                    {r.on && r.snoozedUntil && <Pill tone="teal" icon={AlarmClock}>{t('Snoozed until', 'Kimeahirishwa hadi')} <span className="font-mono tnum">{r.snoozedUntil}</span></Pill>}
                    {!r.on && <Pill icon={BellOff}>{t('Off', 'Kimezimwa')}</Pill>}
                    {held && <Pill icon={MoonStar}>{t('In quiet hours · held until', 'Saa za utulivu · kitasubiri hadi')} <span className="font-mono tnum">{quiet.to}</span></Pill>}
                  </div>
                  <div className="flex flex-wrap gap-step-2 border-t border-outline-variant pt-step-3">
                    {r.on && (r.snoozedUntil
                      ? <Button variant="secondary" size="sm" icon={AlarmClockOff} onClick={() => updateReminder(r.id, { snoozedUntil: undefined })}>{t('Cancel snooze', 'Ondoa kuahirisha')}</Button>
                      : <Button variant="secondary" size="sm" icon={AlarmClock} onClick={() => updateReminder(r.id, { snoozedUntil: plus10(r.time > DEMO_NOW.time ? r.time : DEMO_NOW.time) })}>{t('Snooze 10 min', 'Ahirisha dak 10')}</Button>)}
                    <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditing(r)}>{t('Reschedule', 'Panga upya')}</Button>
                    {r.on
                      ? <Button variant="ghost" size="sm" icon={BellOff} onClick={() => updateReminder(r.id, { on: false, snoozedUntil: undefined })}>{t('Turn off', 'Zima')}</Button>
                      : <Button variant="ghost" size="sm" icon={Trash2} onClick={() => setRemoving(r)}>{t('Remove', 'Ondoa')}</Button>}
                  </div>
                </Card>
              )
            })}
          </div>
        ))}

        {tab === 'history' && (
          <Card className="!py-step-2">
            <ul className="flex flex-col">
              {HISTORY.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-x-step-4 gap-y-step-1 py-step-3 border-b border-outline-variant last:border-0">
                  <div className="flex flex-col min-w-0">
                    <RowTitle as="p">{lang === 'sw' ? h.sw : h.label}</RowTitle>
                    <Mono>{h.when}</Mono>
                  </div>
                  <Meta className="inline-flex items-center gap-step-1">{h.opened ? <Check className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden /> : <Minus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden />}{h.opened ? t('Shown in app · opened', 'Kilionyeshwa ndani ya programu · kilifunguliwa') : t('Shown in app · not opened', 'Kilionyeshwa ndani ya programu · hakikufunguliwa')}</Meta>
                </li>
              ))}
            </ul>
            <Meta className="py-step-2">{t('Sample history for this prototype.', 'Historia ya mfano kwa kielelezo hiki.')}</Meta>
          </Card>
        )}
      </div>

      <aside className="rail:col-span-4 flex flex-col gap-step-5" aria-label={t('Reminder settings', 'Mipangilio ya vikumbusho')}>
        <Card className="flex flex-col gap-step-3">
          <RowTitle as="h2">{t('Quiet hours', 'Saa za utulivu')}</RowTitle>
          <div className="flex flex-wrap gap-x-step-6 gap-y-step-3">
            <Field label={t('From', 'Kuanzia')} htmlFor="quiet-from"><Time24 id="quiet-from" label={t('From', 'Kuanzia')} value={quiet.from} onChange={(v) => quiet.setQuiet({ from: v })} /></Field>
            <Field label={t('Until', 'Hadi')} htmlFor="quiet-to"><Time24 id="quiet-to" label={t('Until', 'Hadi')} value={quiet.to} onChange={(v) => quiet.setQuiet({ to: v })} /></Field>
          </div>
          <Meta>{t('Reminders inside these hours wait until quiet hours end. Local time, 24-hour clock.', 'Vikumbusho ndani ya saa hizi husubiri hadi saa za utulivu ziishe. Saa za hapa, mfumo wa saa 24.')}</Meta>
        </Card>

        <Card className="flex flex-col gap-step-3" aria-live="polite">
          <RowTitle as="h2">{t('Notification permission', 'Ruhusa ya arifa')}</RowTitle>
          {permission === 'default' && <>
            <p className="font-body text-label-meta text-on-surface-variant">{t('Allow notifications to see reminders when AfyaFlow is closed. This is separate from anything shared with a clinic.', 'Ruhusu arifa ili uone vikumbusho AfyaFlow ikiwa imefungwa. Hii haihusiani na chochote kinachoshirikiwa na kliniki.')}</p>
            <Button variant="secondary" size="sm" icon={BellRing} className="self-start" onClick={() => void allow()}>{t('Allow notifications', 'Ruhusu arifa')}</Button>
          </>}
          {permission === 'granted' && <Notice tone="teal" icon={BellRing}>{t('Notifications are allowed on this device.', 'Arifa zimeruhusiwa kwenye kifaa hiki.')}</Notice>}
          {permission === 'denied' && <Notice icon={BellOff}>{t('Notifications are off for this browser. Your in-app schedule keeps working: reminders appear here and on Today. You can change this in your browser settings.', 'Arifa zimezimwa kwenye kivinjari hiki. Ratiba yako ndani ya programu inaendelea kufanya kazi: vikumbusho vinaonekana hapa na kwenye Leo. Unaweza kubadili hili kwenye mipangilio ya kivinjari.')}</Notice>}
        </Card>

        <Card className="flex flex-col gap-step-3">
          <RowTitle as="h2">{t('Lock-screen preview', 'Onyesho la skrini iliyofungwa')}</RowTitle>
          <div className="rounded-media border border-outline-variant bg-surface-container p-step-3 flex items-start gap-step-3">
            <span className="w-9 h-9 rounded-control bg-surface border border-outline-variant flex items-center justify-center shrink-0"><Emblem size={24} /></span>
            <div className="min-w-0 flex flex-col">
              <span className="flex items-center justify-between gap-step-2 font-label text-label-meta text-on-surface-variant"><span>AfyaFlow</span><span className="font-mono tnum">06:20</span></span>
              <span className="font-label text-label-control text-on-surface">Your AfyaFlow reminder is ready.</span>
            </div>
          </div>
          <Meta>{t('The lock screen never shows what the reminder is about.', 'Skrini iliyofungwa haionyeshi kamwe kikumbusho kinahusu nini.')}</Meta>
        </Card>
      </aside>

      <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} title={t('Remove this reminder?', 'Ondoa kikumbusho hiki?')} confirm={t('Remove reminder', 'Ondoa kikumbusho')} cancel={t('Keep it', 'Kiache')}
        onConfirm={() => { if (removing) { removeReminder(removing.id); showToast(t('Reminder removed', 'Kikumbusho kimeondolewa')) } }}>
        {removing ? `${removing.label} · ${removing.time}` : ''}
      </ConfirmDialog>
      <ReminderDialog key={editing === null ? 'closed' : editing === 'new' ? 'new' : editing.id} editing={editing} onClose={() => setEditing(null)} kindLabel={kindLabel} day={day} />
    </div>
  )
}

function ReminderDialog({ editing, onClose, kindLabel, day }: { editing: Reminder | 'new' | null; onClose: () => void; kindLabel: Record<Reminder['kind'], string>; day: (d: string) => string }) {
  const t = useT(), l = useL()
  const reminders = useStore((s) => s.reminders)
  const { addReminder, updateReminder, showToast } = useStore.getState()
  const current = editing && editing !== 'new' ? editing : null
  const [kind, setKind] = useState<Reminder['kind']>(current?.kind ?? 'workout')
  const [time, setTime] = useState(current?.time ?? '06:20')
  const [days, setDays] = useState<string[]>(current?.days ?? ['Mon', 'Wed', 'Fri'])
  if (!editing) return null

  const sorted = DAYS.filter((d) => days.includes(d))
  const duplicate = reminders.find((r) => r.id !== current?.id && r.kind === kind && r.time === time && r.days.length === sorted.length && sorted.every((d) => r.days.includes(d)))
  const unchanged = !!current && current.time === time && current.days.length === sorted.length && sorted.every((d) => current.days.includes(d))
  const error = !time ? t('Choose a time.', 'Chagua muda.')
    : sorted.length === 0 ? t('Choose at least one day.', 'Chagua angalau siku moja.')
    : duplicate ? t(`You already have this reminder ("${duplicate.label}"). A second one would prompt you twice.`, `Tayari una kikumbusho hiki ("${duplicate.label}"). Cha pili kingekukumbusha mara mbili.`)
    : undefined
  const save = () => {
    if (current) { updateReminder(current.id, { time, days: sorted, snoozedUntil: undefined }); showToast(t('Reminder rescheduled', 'Kikumbusho kimepangwa upya')) }
    else { addReminder({ kind, label: kindLabel[kind], time, days: sorted, on: true }); showToast(t('Reminder added', 'Kikumbusho kimeongezwa')) }
    onClose()
  }

  return (
    <Dialog open onClose={onClose} title={current ? t('Reschedule', 'Panga upya') : t('Add reminder', 'Ongeza kikumbusho')}
      footer={<><Button variant="secondary" onClick={onClose}>{l('cancel')}</Button><Button onClick={save} disabled={!!error || unchanged}>{current ? l('saveChanges') : t('Add reminder', 'Ongeza kikumbusho')}</Button></>}>
      {current
        ? <Mono>{current.label} · {kindLabel[current.kind]}</Mono>
        : <Field label={t('Remind me about', 'Nikumbushe kuhusu')} htmlFor="rem-kind"><Select id="rem-kind" value={kind} onChange={(e) => setKind(e.target.value as Reminder['kind'])}>{KINDS.map((k) => <option key={k} value={k}>{kindLabel[k]}</option>)}</Select></Field>}
      <Field label={t('Time', 'Muda')} htmlFor="rem-time" hint={t('Local time, 24-hour clock', 'Saa za hapa, mfumo wa saa 24')}><Time24 id="rem-time" label={t('Time', 'Muda')} value={time} onChange={(v) => setTime(v)} /></Field>
      <fieldset className="flex flex-col gap-step-2">
        <legend className="font-label text-label-meta font-semibold mb-step-2">{t('Days', 'Siku')}</legend>
        <div className="flex flex-wrap gap-step-2">
          {DAYS.map((d) => <Chip key={d} selected={days.includes(d)} onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>{day(d)}</Chip>)}
        </div>
      </fieldset>
      {error ? <FieldError>{error}</FieldError> : unchanged && <Meta>{t('Change the time or the days to save.', 'Badili muda au siku ili kuhifadhi.')}</Meta>}
    </Dialog>
  )
}
