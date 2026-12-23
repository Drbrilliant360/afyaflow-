import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import './index.css'
import { useStore } from './store'
import { api } from './lib/api'
import { AppShell, ClinicShell, PublicShell } from './shell/shells'
import Home from './pages/public/Home'
import HowItWorks from './pages/public/HowItWorks'
import SignIn from './pages/public/SignIn'
import Setup from './pages/public/Setup'
import Today from './pages/today/Today'
import CheckIn from './pages/today/CheckIn'
import Move from './pages/move/Move'
import SessionPreview from './pages/move/SessionPreview'
import Player from './pages/move/Player'
import Finish from './pages/move/Finish'
import Eat from './pages/eat/Eat'
import RecipeCost from './pages/eat/RecipeCost'
import Swap from './pages/eat/Swap'
import Ask from './pages/ask/Ask'
import Recovery from './pages/recovery/Recovery'
import Help from './pages/recovery/Help'
import RequestReview from './pages/recovery/RequestReview'
import Progress from './pages/progress/Progress'
import Calendar from './pages/progress/Calendar'
import Recap from './pages/progress/Recap'
import Reminders from './pages/progress/Reminders'
import Saved from './pages/settings/Saved'
import Settings from './pages/settings/Settings'
import Privacy from './pages/settings/Privacy'
import Overview from './pages/clinic/Overview'
import Patient from './pages/clinic/Patient'
import Programme from './pages/clinic/Programme'
import Reviews from './pages/clinic/Reviews'
import Demo from './pages/misc/Demo'
import Components from './pages/misc/Components'

function Effects() {
  const { pathname, hash } = useLocation()
  const lang = useStore((s) => s.lang)
  const reduced = useStore((s) => s.prefs.reducedMotion)
  const lowData = useStore((s) => s.prefs.lowData)
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pathname, hash])
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  useEffect(() => {
    document.documentElement.dataset.reducedMotion = String(reduced)
    document.documentElement.dataset.lowData = String(lowData)
  }, [reduced, lowData])
  // Pull the saved record from Neon when the API is reachable; otherwise stay on local data.
  useEffect(() => {
    const s = useStore.getState()
    api.get<Record<string, unknown>>(`/bootstrap?account=${s.account}`).then((d) => s.hydrate(d)).catch(() => {})
  }, [])
  return null
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Effects />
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
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
