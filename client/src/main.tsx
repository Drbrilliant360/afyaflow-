import { lazy, StrictMode, Suspense, useEffect, useLayoutEffect, useRef, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import './index.css'
import { loadSession, useStore } from './store'
import { pick } from './lib/i18n'
import { track } from './lib/pending'
import { pageTitle } from './lib/titles'
import { ErrorBoundary, PageSkeleton, TopProgress } from './ui/feedback'
import { motionReduced } from './ui/motion'
import { useQuietHours } from './pages/progress/quietHours'
import { AppShell, ClinicShell, PublicShell } from './shell/shells'
/** A page in its own file. The top bar shows while its code downloads. */
const page = (load: () => Promise<{ default: ComponentType<any> }>) => lazy(() => track(load()))
const Home = page(() => import('./pages/public/Home'))
const HowItWorks = page(() => import('./pages/public/HowItWorks'))
const SignIn = page(() => import('./pages/public/SignIn'))
const Setup = page(() => import('./pages/public/Setup'))
const Today = page(() => import('./pages/today/Today'))
const CheckIn = page(() => import('./pages/today/CheckIn'))
const Move = page(() => import('./pages/move/Move'))
const SessionPreview = page(() => import('./pages/move/SessionPreview'))
const Player = page(() => import('./pages/move/Player'))
const Finish = page(() => import('./pages/move/Finish'))
const Eat = page(() => import('./pages/eat/Eat'))
const RecipeCost = page(() => import('./pages/eat/RecipeCost'))
const Swap = page(() => import('./pages/eat/Swap'))
const Ask = page(() => import('./pages/ask/Ask'))
const Recovery = page(() => import('./pages/recovery/Recovery'))
const Help = page(() => import('./pages/recovery/Help'))
const RequestReview = page(() => import('./pages/recovery/RequestReview'))
const Progress = page(() => import('./pages/progress/Progress'))
const Calendar = page(() => import('./pages/progress/Calendar'))
const Recap = page(() => import('./pages/progress/Recap'))
const Reminders = page(() => import('./pages/progress/Reminders'))
const Saved = page(() => import('./pages/settings/Saved'))
const Settings = page(() => import('./pages/settings/Settings'))
const Privacy = page(() => import('./pages/settings/Privacy'))
const Overview = page(() => import('./pages/clinic/Overview'))
const Patient = page(() => import('./pages/clinic/Patient'))
const Programme = page(() => import('./pages/clinic/Programme'))
const Reviews = page(() => import('./pages/clinic/Reviews'))
const Demo = page(() => import('./pages/misc/Demo'))
const Components = page(() => import('./pages/misc/Components'))
const NotFound = page(() => import('./pages/misc/NotFound'))

function Effects() {
  const { pathname, hash } = useLocation()
  const lang = useStore((s) => s.lang)
  const reduced = useStore((s) => s.prefs.reducedMotion)
  const lowData = useStore((s) => s.prefs.lowData)
  // A new page starts at its top (or its section) at once; a link within the page glides there.
  // Layout effect: the position must be set before a shared photo is measured.
  const lastPath = useRef<string | null>(null)
  useLayoutEffect(() => {
    const behavior = lastPath.current === pathname && !motionReduced() ? 'smooth' : 'instant'
    lastPath.current = pathname
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior })
    else window.scrollTo({ top: 0, behavior })
  }, [pathname, hash])
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const title = pick(lang, pageTitle(pathname))
  useEffect(() => { document.title = `${title} · AfyaFlow` }, [title])
  useEffect(() => {
    document.documentElement.dataset.reducedMotion = String(reduced)
    document.documentElement.dataset.lowData = String(lowData)
  }, [reduced, lowData])
  // Load the signed-in account's record when the API is reachable; otherwise stay on local data.
  useEffect(() => { track(loadSession()).catch(() => {}) }, [])
  // Quiet hours live in the Reminders screen's own store: keep it and the server copy in step.
  useEffect(() => {
    const fromServer = useStore.subscribe((s, prev) => {
      if (s.quietHours !== prev.quietHours) { const q = useQuietHours.getState(); if (q.from !== s.quietHours.from || q.to !== s.quietHours.to) q.setQuiet(s.quietHours) }
    })
    const fromScreen = useQuietHours.subscribe((q) => {
      const cur = useStore.getState().quietHours
      if (q.from !== cur.from || q.to !== cur.to) useStore.getState().setQuietHours({ from: q.from, to: q.to })
    })
    return () => { fromServer(); fromScreen() }
  }, [])
  // Tells screen readers that the page changed.
  return <p className="sr-only" aria-live="polite">{title}</p>
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Effects />
      <TopProgress />
      <ErrorBoundary>
      <Suspense fallback={<PageSkeleton />}>
      <Routes>
        <Route element={<PublicShell />}>
          <Route path="/" element={<Home />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
        </Route>
        <Route path="/sign-in" element={<SignIn />} />
        <Route path="/setup" element={<Setup />} />
        <Route path="/setup/:step" element={<Setup />} />

        <Route element={<AppShell />}>
          <Route path="/today" element={<Today />} />
          <Route path="/today/edit" element={<Today edit />} />
          <Route path="/move" element={<Move />} />
          <Route path="/move/:id" element={<SessionPreview />} />
          <Route path="/eat" element={<Eat />} />
          <Route path="/eat/list" element={<Eat tab="list" />} />
          <Route path="/eat/kitchen" element={<Eat tab="kitchen" />} />
          <Route path="/eat/:id" element={<RecipeCost />} />
          <Route path="/eat/:id/swap/:ingredient" element={<Swap />} />
          <Route path="/ask" element={<Ask />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/progress/recap" element={<Recap />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/reminders" element={<Reminders />} />
          <Route path="/recovery" element={<Recovery />} />
          <Route path="/recovery/review" element={<RequestReview />} />
          <Route path="/saved" element={<Saved />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/privacy" element={<Privacy />} />
        </Route>

        {/* Focused flows render their own FocusShell */}
        <Route path="/check-in" element={<CheckIn />} />
        <Route path="/session/active" element={<Player />} />
        <Route path="/session/finish" element={<Finish />} />
        <Route path="/recovery/help" element={<Help />} />

        <Route element={<ClinicShell />}>
          <Route path="/clinic" element={<Overview />} />
          <Route path="/clinic/patients/:id" element={<Patient />} />
          <Route path="/clinic/programmes" element={<Programme />} />
          <Route path="/clinic/reviews" element={<Reviews />} />
        </Route>

        <Route path="/demo" element={<Demo />} />
        <Route path="/components" element={<Components />} />
        <Route element={<PublicShell />}><Route path="*" element={<NotFound />} /></Route>
      </Routes>
      </Suspense>
      </ErrorBoundary>
    </BrowserRouter>
  </StrictMode>,
)
