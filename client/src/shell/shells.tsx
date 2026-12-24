import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Activity, ArrowLeft, CircleAlert, CircleCheck, Info, Bell, Bookmark, CalendarDays, ChartNoAxesCombined, ChevronsUpDown, ClipboardList, CookingPot, HeartHandshake, Inbox, Languages, LayoutDashboard, LogOut, Menu, MessagesSquare, Settings2, SunMedium, Users, WifiOff, X, CalendarClock, MessageSquare, type LucideIcon } from 'lucide-react'
import { useStore } from '../store'
import { L, pick, useT, type Bi } from '../lib/i18n'
import { DEMO_DATE_LABEL, DEMO_NOW } from '../data/demo'
import { UnsavedBar } from '../ui/feedback'
import { ButtonLink, cn, Dialog, Emblem, IconButton, Logo, LogoFull, Mono, Segmented } from '../ui'

const PRIMARY: { to: string; label: Bi; icon: LucideIcon }[] = [
  { to: '/today', label: L.today, icon: SunMedium },
  { to: '/move', label: L.move, icon: Activity },
  { to: '/eat', label: L.eat, icon: CookingPot },
  { to: '/ask', label: L.ask, icon: MessagesSquare },
  { to: '/progress', label: L.progress, icon: ChartNoAxesCombined },
]
const SECONDARY: { to: string; label: Bi; icon: LucideIcon }[] = [
  { to: '/calendar', label: L.calendar, icon: CalendarDays },
  { to: '/recovery', label: L.recovery, icon: HeartHandshake },
  { to: '/saved', label: L.saved, icon: Bookmark },
]
const PEOPLE = { asha: { name: 'Asha M.', initials: 'AM', place: 'Dar es Salaam' }, neema: { name: 'Neema K.', initials: 'NK', place: 'Dar es Salaam' } }
export const usePerson = () => PEOPLE[useStore((s) => s.account)]

const railLink = ({ isActive }: { isActive: boolean }) => cn('flex items-center gap-step-2 min-h-[44px] px-step-3 rounded-control font-label', isActive ? 'bg-primary-container text-on-primary-container text-label-control' : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface text-label-meta')

export function LanguageSwitch({ compact }: { compact?: boolean }) {
  const lang = useStore((s) => s.lang), setLang = useStore((s) => s.setLang)
  if (compact) {
    return (
      <button type="button" onClick={() => setLang(lang === 'en' ? 'sw' : 'en')} aria-label={lang === 'en' ? 'Badili lugha kuwa Kiswahili' : 'Switch language to English'}
        className="pressable min-h-[44px] px-step-3 rounded-control border border-outline-variant bg-surface text-on-surface font-label text-label-meta flex items-center gap-step-1 hover:bg-surface-container">
        <Languages className="w-4 h-4" strokeWidth={1.75} aria-hidden />
        <span><span className={lang === 'en' ? 'font-semibold' : 'text-on-surface-variant'}>EN</span> / <span className={lang === 'sw' ? 'font-semibold' : 'text-on-surface-variant'}>SW</span></span>
      </button>
    )
  }
  return <Segmented label="Language" value={lang} onChange={setLang} options={[{ id: 'en', label: 'English' }, { id: 'sw', label: 'Kiswahili' }]} />
}

function OfflineBar() {
  const online = useStore((s) => s.online), t = useT()
  if (online) return <UnsavedBar />
  return (
    <div role="status" className="bg-ink text-on-ink px-step-4 py-step-2 flex items-center gap-step-2 font-label text-label-meta">
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden />
      {t('You are offline. Changes are kept on this device and sync when you reconnect.', 'Huna mtandao. Mabadiliko yanahifadhiwa kwenye kifaa hiki na yatatumwa ukirudi mtandaoni.')}
    </div>
  )
}
const TOAST = { success: { icon: CircleCheck, cls: 'bg-ink text-on-ink', mark: 'text-success-on-ink' }, info: { icon: Info, cls: 'bg-ink text-on-ink', mark: 'text-on-ink' }, error: { icon: CircleAlert, cls: 'bg-danger text-white', mark: 'text-white' } }
/** Result of an action. Successes leave on their own; errors stay longer and can be closed. */
export function Toast() {
  const t = useT()
  const toast = useStore((s) => s.toast), hide = useStore((s) => s.hideToast)
  useEffect(() => { if (!toast) return; const id = setTimeout(hide, toast.tone === 'error' ? 10_000 : toast.undo ? 7000 : 3200); return () => clearTimeout(id) }, [toast, hide])
  // Keep the last message mounted while it leaves.
  const [shown, setShown] = useState(toast)
  if (toast && toast !== shown) setShown(toast)
  // Top layer, re-entered for each message, so it is never hidden behind an open dialog.
  const layer = useRef<HTMLDivElement>(null)
  const id = shown?.id
  useEffect(() => {
    const el = layer.current
    if (!el?.showPopover) return
    if (el.matches(':popover-open')) el.hidePopover()
    if (id) el.showPopover()
  }, [id])
  const k = TOAST[shown?.tone ?? 'success']
  const box = shown && (
    <div key={shown.id} data-open={!!toast} onTransitionEnd={() => { if (!toast) setShown(null) }} className={cn('toast pointer-events-auto rounded-control pl-step-4 pr-step-4 py-step-3 font-label text-label-meta shadow-panel flex items-start gap-step-2 max-w-[560px]', k.cls)}>
      <k.icon className={cn('w-5 h-5 shrink-0', k.mark)} strokeWidth={2} aria-hidden />
      <span>{shown.text}</span>
      {shown.undo && <button type="button" onClick={() => { if (!toast) return; shown.undo!(); hide() }} className="-my-step-3 -mr-step-4 min-h-[44px] px-step-4 shrink-0 font-label text-label-control underline underline-offset-4 rounded-control">{t('Undo', 'Tendua')}</button>}
      {shown.tone === 'error' && <button type="button" onClick={hide} aria-label={t('Close message', 'Funga ujumbe')} className="-my-step-3 -mr-step-3 w-[44px] h-[44px] shrink-0 inline-flex items-center justify-center rounded-control"><X className="w-4 h-4" aria-hidden /></button>}
    </div>
  )
  return (
    <div ref={layer} popover="manual" className="fixed inset-auto left-0 bottom-[96px] rail:bottom-step-8 m-0 w-full max-w-none border-0 bg-transparent px-step-4 py-0 overflow-visible pointer-events-none">
      <div role="status" className="flex justify-center">{shown?.tone !== 'error' && box}</div>
      <div role="alert" className="flex justify-center">{shown?.tone === 'error' && box}</div>
    </div>
  )
}

/** Authenticated member shell: 228px rail + 72px top bar on desktop, header + five fixed tabs on phones. */
export function AppShell() {
  const t = useT(), lang = useStore((s) => s.lang)
  const person = usePerson()
  const [menu, setMenu] = useState(false)
  const loc = useLocation()
  useEffect(() => setMenu(false), [loc.pathname])
  const mobileMenu = [...SECONDARY, { to: '/reminders', label: L.reminders, icon: Bell }, { to: '/settings', label: L.settings, icon: Settings2 }]

  return (
    <div className="min-h-dvh flex bg-canvas">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-step-4 focus:left-step-4 focus:z-50 focus:bg-primary focus:text-on-primary focus:px-step-4 focus:py-step-2 focus:rounded-control font-label text-label-control">{t('Skip to content', 'Ruka hadi maudhui')}</a>

      <aside aria-label={t('Primary navigation', 'Urambazaji mkuu')} className="hidden rail:flex w-[228px] shrink-0 sticky top-0 h-dvh overflow-y-auto bg-canvas border-r border-outline-variant flex-col justify-between gap-step-4 p-step-4">
        <div className="flex flex-col gap-step-6 [@media(max-height:700px)]:gap-step-3">
          <Logo className="px-step-2 py-step-2" />
          <nav aria-label={t('Main sections', 'Sehemu kuu')} className="flex flex-col gap-step-1">
            {PRIMARY.map((n) => (
              <NavLink key={n.to} to={n.to} className={railLink}>
                {({ isActive }) => (<><n.icon className="w-6 h-6 shrink-0" strokeWidth={isActive ? 2 : 1.75} aria-hidden /><span>{pick(lang, n.label)}</span></>)}
              </NavLink>
            ))}
          </nav>
          <hr className="border-outline-variant" />
          <nav aria-label={t('Planning and care', 'Mipango na huduma')} className="flex flex-col gap-step-1">
            {SECONDARY.map((n) => (
              <NavLink key={n.to} to={n.to} className={railLink}><n.icon className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden /><span>{pick(lang, n.label)}</span></NavLink>
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-step-2 pt-step-4 border-t border-outline-variant">
          <NavLink to="/settings" className={railLink}><Settings2 className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden /><span>{pick(lang, L.settings)}</span></NavLink>
          <Link to="/settings" className="pressable flex items-center justify-between gap-step-2 min-h-[48px] px-step-2 py-step-2 rounded-control hover:bg-surface-container text-left">
            <span className="flex items-center gap-step-2">
              <span className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container font-label text-label-meta flex items-center justify-center shrink-0">{person.initials}</span>
              <span className="flex flex-col"><span className="font-label text-label-meta text-on-surface leading-tight">{person.name}</span><span className="font-label text-label-meta text-on-surface-variant leading-tight">{person.place}</span></span>
            </span>
            <ChevronsUpDown className="w-4 h-4 text-on-surface-variant shrink-0" strokeWidth={1.75} aria-hidden />
          </Link>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop top bar */}
        <header className="hidden rail:flex h-[72px] shrink-0 sticky top-0 z-30 border-b border-outline-variant bg-canvas px-step-8 items-center justify-between">
          <div className="flex items-center gap-step-3">
            <span className="font-label text-label-meta text-on-surface">{pick(lang, DEMO_DATE_LABEL)}</span>
            <span className="text-outline-variant" aria-hidden>·</span>
            <Mono as="span">{DEMO_NOW.time} {DEMO_NOW.tz}</Mono>
          </div>
          <div className="flex items-center gap-step-3">
            <LanguageSwitch />
            <NavLink to="/reminders" className={({ isActive }) => cn('pressable inline-flex items-center gap-step-2 min-h-[44px] px-step-3 rounded-control border font-label text-label-meta', isActive ? 'bg-primary-container text-on-primary-container border-primary' : 'bg-surface text-on-surface border-outline-variant hover:bg-surface-container')}>
              <Bell className="w-5 h-5" strokeWidth={1.75} aria-hidden /><span>{pick(lang, L.reminders)}</span>
            </NavLink>
            <Link to="/settings" aria-label={`${person.name} · ${pick(lang, L.settings)}`} className="pressable w-[44px] h-[44px] rounded-full bg-primary text-on-primary font-label text-label-meta flex items-center justify-center hover:bg-primary-hover">{person.initials}</Link>
          </div>
        </header>
        {/* Phone header */}
        <header className="rail:hidden sticky top-0 z-30 h-[56px] bg-canvas border-b border-outline-variant px-step-4 flex items-center justify-between">
          <Link to="/today" aria-label="AfyaFlow" className="rounded-control"><Emblem size={36} /></Link>
          <div className="flex items-center gap-step-2">
            <LanguageSwitch compact />
            <Link to="/reminders" aria-label={pick(lang, L.reminders)} className="pressable w-[44px] h-[44px] rounded-control border border-outline-variant bg-surface flex items-center justify-center"><Bell className="w-5 h-5" strokeWidth={1.75} aria-hidden /></Link>
            <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog" className="pressable min-h-[44px] px-step-3 rounded-control border border-outline-variant bg-surface font-label text-label-meta flex items-center gap-step-1"><Menu className="w-5 h-5" strokeWidth={1.75} aria-hidden />{t('Menu', 'Menyu')}</button>
          </div>
        </header>
        <OfflineBar />

        <main id="main-content" className="flex-1 w-full max-w-[1360px] px-step-4 pt-step-4 pb-[104px] rail:p-step-8">
          <Outlet />
        </main>

        {/* Five fixed destinations; order never changes. */}
        <nav aria-label={t('Bottom navigation', 'Urambazaji wa chini')} className="rail:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-outline-variant safe-b">
          <div className="h-[72px] px-step-2 flex items-center justify-around">
            {PRIMARY.map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => cn('flex flex-col items-center justify-center gap-step-1 min-w-[60px] min-h-[52px] px-step-2 rounded-control font-label text-xs', isActive ? 'bg-primary-container text-on-primary-container font-semibold' : 'text-on-surface-variant font-medium')}>
                {({ isActive }) => (<><n.icon className="w-5 h-5" strokeWidth={isActive ? 2 : 1.75} aria-hidden /><span>{pick(lang, n.label)}</span></>)}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>

      <Dialog open={menu} onClose={() => setMenu(false)} title={person.name}>
        <p className="font-label text-label-meta text-on-surface-variant -mt-step-2">{person.place}</p>
        <nav aria-label={t('Secondary destinations', 'Sehemu nyingine')} className="grid grid-cols-2 gap-step-2">
          {mobileMenu.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => cn('pressable flex items-center gap-step-2 min-h-[52px] px-step-3 rounded-control border font-label', isActive ? 'border-primary bg-primary-container text-on-primary-container text-label-control' : 'border-outline-variant text-on-surface text-label-meta')}>
              <n.icon className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden /><span>{pick(lang, n.label)}</span>
            </NavLink>
          ))}
        </nav>
      </Dialog>
      <Toast />
    </div>
  )
}

/** Focused task flow (check-in, player, help): no app navigation, one way out. */
export function FocusShell({ backTo, backLabel, center, right, max = 720, children, onBack }: { backTo?: string; backLabel: string; center?: ReactNode; right?: ReactNode; max?: number; children: ReactNode; onBack?: () => void }) {
  const nav = useNavigate()
  return (
    <div className="min-h-dvh flex flex-col bg-canvas">
      <header className="sticky top-0 z-30 h-[56px] md:h-[72px] shrink-0 border-b border-outline-variant bg-canvas px-step-4 md:px-step-8 flex items-center justify-between gap-step-3">
        <button type="button" onClick={() => (onBack ? onBack() : backTo ? nav(backTo) : nav(-1))} className="pressable inline-flex items-center gap-step-2 min-h-[44px] pr-step-2 text-on-surface font-label text-label-meta md:text-label-control rounded-control">
          <ArrowLeft className="w-5 h-5" strokeWidth={1.75} aria-hidden /><span>{backLabel}</span>
        </button>
        {center && <div className="min-w-0 text-center line-clamp-2">{center}</div>}
        <div className="flex items-center gap-step-2 min-w-[44px] justify-end">{right}</div>
      </header>
      <OfflineBar />
      <main className="flex-1 w-full mx-auto px-step-4 md:px-step-8 py-step-5 md:py-step-12 flex flex-col gap-step-5 md:gap-step-8" style={{ maxWidth: max }}>{children}</main>
      <Toast />
    </div>
  )
}

/** Public website shell. */
export function PublicShell() {
  const t = useT()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc])
  const links = [
    { to: '/how-it-works', label: t('How it works', 'Inavyofanya kazi') },
    { to: '/#movement', label: t('Movement', 'Mazoezi') },
    { to: '/#food', label: t('Food', 'Chakula') },
    { to: '/#recovery', label: t('Recovery', 'Urejeshaji wa afya') },
  ]
  return (
    <div className="min-h-dvh flex flex-col bg-surface">
      <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur border-b border-outline-variant">
        <div className="max-w-[1200px] mx-auto h-[64px] md:h-[72px] px-step-4 md:px-step-8 flex items-center justify-between gap-step-4">
          <Logo to="/" />
          <nav aria-label={t('Site', 'Tovuti')} className="hidden md:flex items-center gap-step-6">
            {links.map((l) => <Link key={l.to} to={l.to} className="min-h-[44px] inline-flex items-center font-label text-label-meta text-on-surface-variant hover:text-on-surface rounded-control">{l.label}</Link>)}
          </nav>
          <div className="flex items-center gap-step-2">
            <LanguageSwitch compact />
            <ButtonLink to="/sign-in" variant="secondary" size="sm" className="hidden md:inline-flex">{t('Sign in', 'Ingia')}</ButtonLink>
            <IconButton icon={open ? X : Menu} label={t('Menu', 'Menyu')} aria-expanded={open} onClick={() => setOpen(!open)} className="md:hidden" />
          </div>
        </div>
        {open && (
          <nav aria-label={t('Site', 'Tovuti')} className="menu-down md:hidden border-t border-outline-variant px-step-4 py-step-3 flex flex-col">
            {[...links, { to: '/sign-in', label: t('Sign in', 'Ingia') }].map((l) => <Link key={l.to} to={l.to} className="min-h-[48px] flex items-center font-label text-label-control text-on-surface border-b border-outline-variant last:border-0">{l.label}</Link>)}
          </nav>
        )}
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="relative isolate border-t border-outline-variant">
        <span className="diamonds absolute inset-0 -z-10 opacity-60 [mask-image:linear-gradient(90deg,transparent_40%,#000)]" aria-hidden />
        <div className="max-w-[1200px] mx-auto px-step-4 md:px-step-8 py-step-8 flex flex-col md:flex-row md:items-center justify-between gap-step-4">
          <Link to="/" className="rounded-control self-start"><LogoFull width={168} /></Link>
          <nav aria-label={t('Footer', 'Chini ya ukurasa')} className="flex flex-wrap gap-x-step-6 gap-y-step-1">
            {[['/#privacy', t('Privacy', 'Faragha')], ['/#accessibility', t('Accessibility', 'Ufikivu')], ['/#contact', t('Contact', 'Mawasiliano')], ['/sign-in', t('Sign in', 'Ingia')]].map(([to, label]) => <Link key={to} to={to} className="min-h-[44px] inline-flex items-center font-label text-label-meta text-on-surface-variant hover:text-on-surface underline-offset-4 hover:underline">{label}</Link>)}
          </nav>
        </div>
      </footer>
      <Toast />
    </div>
  )
}

/** Separate authorised clinician layout. No consumer navigation. */
export function ClinicShell() {
  const role = useStore((s) => s.role), setAccount = useStore((s) => s.setAccount)
  const nav = useNavigate()
  const [menu, setMenu] = useState(false)
  const at = useLocation()
  useEffect(() => setMenu(false), [at])
  const items: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
    { to: '/clinic', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/clinic/patients/neema', label: 'Patients', icon: Users },
    { to: '/clinic/programmes', label: 'Programmes', icon: ClipboardList },
    { to: '/clinic/reviews', label: 'Reviews', icon: Inbox },
    { to: '/clinic/reviews?tab=appointments', label: 'Appointments', icon: CalendarClock },
    { to: '/clinic/reviews?tab=messages', label: 'Messages', icon: MessageSquare },
  ]
  if (role !== 'clinician') {
    // No clinical details on unauthorised screens.
    return (
      <div className="min-h-dvh flex items-center justify-center bg-canvas p-step-4">
        <div className="max-w-[420px] bg-surface border border-outline-variant rounded-panel p-step-8 flex flex-col gap-step-4 text-center items-center">
          <Emblem />
          <h1 className="font-headline text-headline-section">Clinic workspace</h1>
          <p className="font-body text-body-reading text-on-surface-variant">This area is for authorised clinic staff. Sign in with a clinic account to continue.</p>
          <ButtonLink to="/demo" variant="secondary">Open prototype demo entry</ButtonLink>
        </div>
      </div>
    )
  }
  const signOut = () => { setAccount('asha', 'member'); nav('/demo') }
  const links = items.map((n) => {
    const [path, q] = n.to.split('?')
    return <ClinicLink key={n.to} to={n.to} path={path} q={q} end={n.end} icon={n.icon}>{n.label}</ClinicLink>
  })
  const leave = <button type="button" onClick={signOut} className="pressable w-full flex items-center gap-step-2 min-h-[44px] px-step-3 rounded-control text-on-surface-variant hover:bg-surface-container font-label text-label-meta"><LogOut className="w-5 h-5" strokeWidth={1.75} aria-hidden /><span>Sign out</span></button>
  return (
    <div className="min-h-dvh flex flex-col rail:flex-row bg-canvas">
      <header className="rail:hidden sticky top-0 z-30 h-[56px] bg-canvas border-b border-outline-variant px-step-4 flex items-center justify-between gap-step-3">
        <Link to="/clinic" className="flex items-center gap-step-2 min-w-0 min-h-[44px] rounded-control"><Emblem size={34} /><span className="font-label text-label-control text-on-surface truncate">Demo clinic</span></Link>
        <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog" className="pressable min-h-[44px] px-step-3 rounded-control border border-outline-variant bg-surface font-label text-label-meta flex items-center gap-step-1"><Menu className="w-5 h-5" strokeWidth={1.75} aria-hidden />Menu</button>
      </header>
      <aside aria-label="Clinic navigation" className="hidden rail:flex w-[228px] shrink-0 sticky top-0 h-dvh overflow-y-auto bg-canvas border-r border-outline-variant flex-col justify-between p-step-4 gap-step-4">
        <div className="flex flex-col gap-step-6">
          <Link to="/clinic" className="flex items-center gap-step-2 px-step-2 py-step-2 rounded-control"><Emblem size={34} /><span className="flex flex-col"><span className="font-headline font-bold text-[18px] leading-tight">AfyaFlow</span><span className="font-label text-label-meta text-on-surface-variant leading-tight">Demo clinic</span></span></Link>
          <nav aria-label="Clinic sections" className="flex flex-col gap-step-1">{links}</nav>
        </div>
        {leave}
      </aside>
      <Dialog open={menu} onClose={() => setMenu(false)} title="Demo clinic">
        <nav aria-label="Clinic sections" className="flex flex-col gap-step-1">{links}</nav>
        <div className="border-t border-outline-variant pt-step-3">{leave}</div>
      </Dialog>
      <main id="main-content" className="flex-1 min-w-0 w-full max-w-[1360px] p-step-4 rail:p-step-8"><Outlet /></main>
      <Toast />
    </div>
  )
}
function ClinicLink({ to, path, q, end, icon: I, children }: { to: string; path: string; q?: string; end?: boolean; icon: LucideIcon; children: ReactNode }) {
  const loc = useLocation()
  const samePath = end ? loc.pathname === path : loc.pathname.startsWith(path)
  const active = samePath && (q ? loc.search === `?${q}` : !loc.search)
  return <Link to={to} aria-current={active ? 'page' : undefined} className={cn(railLink({ isActive: active }), 'whitespace-nowrap')}><I className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden /><span>{children}</span></Link>
}
