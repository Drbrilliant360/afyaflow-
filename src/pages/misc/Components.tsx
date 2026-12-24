import { useState, type ReactNode } from 'react'
import { Activity, Bookmark, CalendarDays, ChartNoAxesCombined, CookingPot, HeartHandshake, MessagesSquare, Play, Settings2, SunMedium } from 'lucide-react'
import { tzs } from '../../lib/i18n'
import type { RecoveryStatus } from '../../store'
import { Button, Card, Checkbox, Chip, Field, Input, Logo, Marker, Meta, Mono, PageTitle, Pill, RemovableChip, SectionTitle, Switch, Tabs, TextButton, TextLink, type MarkerState } from '../../ui'

const TYPE: { cls: string; name: string; spec: string; sample: string }[] = [
  { cls: 'font-display text-display-public-mobile md:text-display-public', name: 'Display · Fraunces', spec: '68 / 74 · public pages only', sample: 'Everyday health' },
  { cls: 'font-headline text-headline-page-mobile md:text-headline-page', name: 'Headline page · Geist', spec: '36 / 43 · 600', sample: 'Habari, Asha' },
  { cls: 'font-headline text-headline-section-mobile md:text-headline-section', name: 'Headline section · Geist', spec: '24 / 31 · 600', sample: 'Morning mobility' },
  { cls: 'font-title text-title-row-mobile md:text-title-row', name: 'Title row · Geist', spec: '18 / 25 · 600', sample: 'Rice, beans and mchicha' },
  { cls: 'font-body text-body-reading', name: 'Body reading · Geist', spec: '16 / 25 · 400', sample: 'You chose mornings at home.' },
  { cls: 'font-label text-label-control', name: 'Label control · Geist', spec: '15 / 21 · 600', sample: 'Start session' },
  { cls: 'font-label text-label-meta', name: 'Label meta · Geist', spec: '14 / 20 · 500', sample: 'Only you can see this note.' },
  { cls: 'font-mono text-mono-data tnum', name: 'Mono data · Geist Mono', spec: '14 / 20 · 500', sample: '06:30 · 15 min · TZS 5,000' },
  { cls: 'font-mono text-mono-timer-mobile md:text-mono-timer tnum', name: 'Mono timer · Geist Mono', spec: '56 / 60 · 500', sample: '09:45' },
]
const COLOURS: { name: string; hex: string; cls: string }[] = [
  { name: 'primary', hex: '#10383A', cls: 'bg-primary' }, { name: 'primary-hover', hex: '#0E3133', cls: 'bg-primary-hover' },
  { name: 'primary-container', hex: '#E7EEEE', cls: 'bg-primary-container' }, { name: 'canvas', hex: '#FAFAFA', cls: 'bg-canvas' },
  { name: 'surface', hex: '#FFFFFF', cls: 'bg-surface' }, { name: 'surface-container', hex: '#F4F4F5', cls: 'bg-surface-container' },
  { name: 'on-surface / ink', hex: '#18181B', cls: 'bg-ink' }, { name: 'on-surface-variant', hex: '#52525B', cls: 'bg-on-surface-variant' },
  { name: 'outline', hex: '#71717A', cls: 'bg-outline' }, { name: 'outline-variant', hex: '#E4E4E7', cls: 'bg-outline-variant' },
  { name: 'leaf (logo only)', hex: '#2E7D32', cls: 'bg-leaf' }, { name: 'danger', hex: '#B42318', cls: 'bg-danger' },
]
const ICONS = [
  { icon: SunMedium, name: 'sun-medium', use: 'Today' }, { icon: Activity, name: 'activity', use: 'Move' }, { icon: CookingPot, name: 'cooking-pot', use: 'Eat' },
  { icon: MessagesSquare, name: 'messages-square', use: 'Ask' }, { icon: ChartNoAxesCombined, name: 'chart-no-axes-combined', use: 'Progress' },
  { icon: CalendarDays, name: 'calendar-days', use: 'Calendar' }, { icon: HeartHandshake, name: 'heart-handshake', use: 'Recovery' },
  { icon: Bookmark, name: 'bookmark', use: 'Saved' }, { icon: Settings2, name: 'settings-2', use: 'Settings' },
]
const MARKERS: { state: MarkerState; label: string }[] = [
  { state: 'done', label: 'Done' }, { state: 'next', label: 'Up next' }, { state: 'scheduled', label: 'Scheduled' },
  { state: 'rest', label: 'Rest' }, { state: 'skipped', label: 'Skipped' }, { state: 'unrecorded', label: 'Not recorded' },
]
const RECOVERY: { id: RecoveryStatus; label: string; tone: 'neutral' | 'teal' | 'warn' | 'done'; note: string }[] = [
  { id: 'none', label: 'No plan linked', tone: 'neutral', note: 'Offers "Connect a clinic".' },
  { id: 'awaiting', label: 'Awaiting review', tone: 'warn', note: 'A request was sent; the plan is unchanged.' },
  { id: 'ready', label: 'Ready', tone: 'done', note: 'The assigned plan can be followed.' },
  { id: 'paused', label: 'Paused', tone: 'neutral', note: 'Sessions are on hold.' },
  { id: 'overdue', label: 'Review overdue', tone: 'warn', note: 'The review date has passed.' },
]
const BUTTONS = ['primary', 'secondary', 'ghost', 'ink', 'danger'] as const

function Block({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <section className="flex flex-col gap-step-4 border-t border-outline-variant pt-step-6">
      <SectionTitle>{title}</SectionTitle>
      {note && <Meta>{note}</Meta>}
      {children}
    </section>
  )
}

/** Component reference frame. Lives outside the member app. */
export default function Components() {
  const [chip, setChip] = useState('15')
  const [tab, setTab] = useState<'week' | 'month' | 'milestones'>('week')
  const [email, setEmail] = useState('asha@')
  const [on, setOn] = useState(true)
  const [checked, setChecked] = useState(false)
  const [removed, setRemoved] = useState(false)
  const invalid = !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="bg-surface border-b border-outline-variant">
        <div className="max-w-[1200px] mx-auto h-[64px] px-step-4 md:px-step-8 flex items-center justify-between gap-step-4">
          <Logo to="/demo" size={32} />
          <TextLink to="/demo">Back to demo entry</TextLink>
        </div>
      </header>
      <main id="main-content" className="max-w-[1200px] mx-auto px-step-4 md:px-step-8 py-step-8 flex flex-col gap-step-8">
        <PageTitle sub="The shared building blocks behind every AfyaFlow screen.">Component reference</PageTitle>

        <Block title="Typography">
          <ul className="flex flex-col">
            {TYPE.map((x) => (
              <li key={x.name} className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-x-step-6 gap-y-step-1 py-step-3 border-b border-outline-variant last:border-0 items-baseline">
                <div><Meta>{x.name}</Meta><Mono>{x.spec}</Mono></div>
                <p className={`${x.cls} text-on-surface break-words min-w-0`}>{x.sample}</p>
              </li>
            ))}
          </ul>
        </Block>

        <Block title="Colour tokens">
          <ul className="grid grid-cols-2 md:grid-cols-4 gap-step-3">
            {COLOURS.map((c) => (
              <li key={c.name} className="flex flex-col gap-step-2">
                <span className={`${c.cls} h-16 rounded-control border border-outline-variant`} aria-hidden />
                <span className="font-label text-label-meta text-on-surface break-words">{c.name}</span>
                <Mono as="span">{c.hex}</Mono>
              </li>
            ))}
          </ul>
        </Block>

        <Block title="Navigation icons" note="Lucide outline, 1.75 stroke.">
          <ul className="grid grid-cols-3 md:grid-cols-9 gap-step-3">
            {ICONS.map((x) => (
              <li key={x.name} className="flex flex-col items-center text-center gap-step-1 p-step-2 rounded-control border border-outline-variant bg-surface">
                <x.icon className="w-6 h-6 text-on-surface" strokeWidth={1.75} aria-hidden />
                <span className="font-label text-label-meta text-on-surface">{x.use}</span>
                <span className="font-mono text-[11px] leading-4 text-on-surface-variant break-all">{x.name}</span>
              </li>
            ))}
          </ul>
        </Block>

        <Block title="Buttons" note="Press scales to 0.97 over 140 ms. Keyboard focus shows a visible ring. One primary action per view.">
          <div className="grid grid-cols-1 md:grid-cols-[120px_1fr_1fr] gap-step-3 items-center">
            {BUTTONS.map((v) => [
              <Meta key={`${v}-n`}>{v}</Meta>,
              <div key={`${v}-d`}><Button variant={v} icon={v === 'primary' ? Play : undefined}>Default</Button></div>,
              <div key={`${v}-x`}><Button variant={v} disabled>Disabled</Button></div>,
            ])}
          </div>
          <div className="flex flex-wrap items-center gap-step-4">
            <Button size="sm" variant="secondary">Small</Button>
            <TextButton>Text button</TextButton>
            <TextLink to="/components">Text link</TextLink>
          </div>
        </Block>

        <Block title="Chips and tabs">
          <div className="flex flex-wrap gap-step-2">
            {['10', '15', '20'].map((m) => <Chip key={m} selected={chip === m} onClick={() => setChip(m)}>{m} min</Chip>)}
            <Chip disabled>45 min</Chip>
            {removed ? <TextButton onClick={() => setRemoved(false)}>Restore chip</TextButton> : <RemovableChip onRemove={() => setRemoved(true)} removeLabel="Remove Rice">Rice</RemovableChip>}
          </div>
          <Tabs label="Example tabs" value={tab} onChange={setTab} tabs={[{ id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }, { id: 'milestones', label: 'Milestones' }]} />
        </Block>

        <Block title="Form validation">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-step-4 max-w-[760px]">
            <Field label="Email" htmlFor="ref-email" error={invalid ? 'Enter a full email address, for example name@example.com.' : undefined} hint="Looks good.">
              <Input id="ref-email" type="email" value={email} invalid={invalid} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Start time" htmlFor="ref-time" hint="24-hour East Africa Time">
              <Input id="ref-time" type="time" mono defaultValue="06:30" />
            </Field>
          </div>
        </Block>

        <Block title="Day-line markers" note="Shape carries the state, so it reads without colour.">
          <ul className="grid grid-cols-2 md:grid-cols-6 gap-step-3">
            {MARKERS.map((m) => <li key={m.state} className="flex items-center gap-step-2 font-label text-label-meta text-on-surface"><Marker state={m.state} />{m.label}</li>)}
          </ul>
        </Block>

        <Block title="Budget calculations" note="All prices are illustrative.">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-step-4">
            <Card className="flex flex-col gap-step-2">
              <Meta>Verified total</Meta>
              <dl className="grid grid-cols-[1fr_auto] gap-y-step-1 font-label text-label-meta">
                <dt>Meal limit</dt><dd className="font-mono tnum">{tzs(5000)}</dd>
                <dt>Cooked beans</dt><dd className="font-mono tnum">{tzs(1600)}</dd>
                <dt>Mchicha</dt><dd className="font-mono tnum">{tzs(800)}</dd>
                <dt>Tomato and onion</dt><dd className="font-mono tnum">{tzs(600)}</dd>
                <dt className="border-t border-outline-variant pt-step-2">To buy</dt><dd className="font-mono tnum border-t border-outline-variant pt-step-2">{tzs(3000)}</dd>
              </dl>
              <p className="font-title text-title-row text-on-surface"><span className="font-mono tnum">{tzs(5000)} − {tzs(3000)} = {tzs(2000)}</span> left</p>
            </Card>
            <Card className="flex flex-col gap-step-2">
              <Meta>Unverified total</Meta>
              <dl className="grid grid-cols-[1fr_auto] gap-y-step-1 font-label text-label-meta">
                <dt>Sukuma wiki</dt><dd className="font-mono tnum">{tzs(700)}</dd>
                <dt>Tomato and onion</dt><dd className="font-mono tnum">{tzs(600)}</dd>
                <dt>Maize flour</dt><dd>Price not known</dd>
                <dt>Dagaa</dt><dd>Price not known</dd>
                <dt className="border-t border-outline-variant pt-step-2">Known so far</dt><dd className="font-mono tnum border-t border-outline-variant pt-step-2">{tzs(1300)}</dd>
              </dl>
              <p className="font-title text-title-row text-on-surface">Price varies</p>
              <Meta>No remaining amount or affordability label is shown until every price is entered.</Meta>
            </Card>
          </div>
        </Block>

        <Block title="Privacy controls">
          <Card className="max-w-[560px] flex flex-col">
            <Switch checked={on} onChange={setOn} label="Clinic sharing" description={on ? 'Demo clinic receives the fields you choose' : 'Nothing is being shared'} />
            <Switch checked={false} onChange={() => {}} label="Research" description="Unavailable in this example" disabled />
            <Checkbox checked={checked} onChange={setChecked}>I agree to send this request to Demo clinic.</Checkbox>
          </Card>
        </Block>

        <Block title="Recovery statuses">
          <ul className="flex flex-col">
            {RECOVERY.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-step-4 gap-y-step-1 py-step-3 border-b border-outline-variant last:border-0">
                <span className="w-[160px]"><Pill tone={r.tone}>{r.label}</Pill></span>
                <Meta>{r.note}</Meta>
              </li>
            ))}
          </ul>
        </Block>
      </main>
    </div>
  )
}
