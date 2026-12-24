import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { useStore } from '../../store'
import { pick, tzs, useL, useT } from '../../lib/i18n'
import { LanguageSwitch, Toast } from '../../shell/shells'
import { Button, cn, Logo, Meta, Mono, PageTitle, TextButton } from '../../ui'
import { blocked, DAYS, goalLabel, groupCount, relevant, safetyAnswered, stepBlocked, TOTAL, useAnswers, useDesktop, withheld, type Answers } from './setup/model'
import { GroupCtx } from './setup/parts'
import { StepAbout, StepFood, StepGoals, StepLanguage, StepMovement, StepSafety } from './setup/steps'
import { StepReview } from './setup/Review'

const clamp = (n: number) => (Number.isFinite(n) ? Math.min(TOTAL, Math.max(1, Math.round(n))) : 1)

/** O01–O07 · Set up my plan. The URL holds the step; answers persist in the store on every change. */
export default function Setup() {
  const t = useT(), l = useL(), nav = useNavigate()
  const params = useParams()
  const lang = useStore((s) => s.lang)
  const auth = useStore((s) => s.auth), setAuth = useStore((s) => s.setAuth)
  const consent = useStore((s) => s.consent)
  const updateToday = useStore((s) => s.updateToday), setBudget = useStore((s) => s.setBudget), setPantry = useStore((s) => s.setPantry)
  const setPrefs = useStore((s) => s.setPrefs), showToast = useStore((s) => s.showToast)
  const [a, set] = useAnswers()
  const desktop = useDesktop()
  const step = clamp(Number(params.step ?? auth.onboardingStep))
  const [pos, setPos] = useState({ step, group: 0 })
  const groups = groupCount(step, a)
  const group = desktop ? 0 : Math.min(pos.step === step ? pos.group : 0, groups - 1)
  const [tried, setTried] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => { setTried(false); top.current?.scrollIntoView({ block: 'start' }) }, [step, group])

  const titles = [
    t('Karibu AfyaFlow', 'Karibu AfyaFlow'),
    t('What would you like help with?', 'Ungependa msaada wa nini?'),
    t('What should we consider?', 'Tuzingatie nini?'),
    t('Are there restrictions we should know about?', 'Je, kuna vikwazo tunavyopaswa kujua?'),
    t('When and how do you want to move?', 'Unataka kufanya mazoezi lini na vipi?'),
    t('How do you shop and cook?', 'Unanunua na kupika vipi?'),
    t('Here’s your first week', 'Hii ni wiki yako ya kwanza'),
  ]
  const subs = [
    t('A few questions so your plan fits your day. About three minutes.', 'Maswali machache ili mpango uendane na siku yako. Takribani dakika tatu.'),
    undefined,
    t('Only what changes your plan. Optional fields are marked.', 'Yale tu yanayobadilisha mpango wako. Sehemu zisizo za lazima zimewekwa alama.'),
    t('These answers decide what is safe to suggest. They are never shown in summaries.', 'Majibu haya huamua kipi ni salama kupendekeza. Hayaonyeshwi kamwe kwenye muhtasari.'),
    undefined,
    undefined,
    t('Check it, change anything, then start.', 'Kagua, badili chochote, kisha anza.'),
  ]
  const names = [t('Language and choices', 'Lugha na chaguo'), t('Goals', 'Malengo'), t('About you', 'Kuhusu wewe'), t('Safety', 'Usalama'), t('Movement', 'Mazoezi'), t('Food', 'Chakula'), t('Review', 'Mapitio')]

  const reason = desktop ? stepBlocked(step, a) : blocked(step, group, a)
  const go = (s: number, g = 0) => { setPos({ step: s, group: g }); setAuth({ onboardingStep: s }); nav(`/setup/${s}`) }
  const next = () => {
    if (reason) { setTried(true); return }
    if (!desktop && group < groups - 1) { setPos({ step, group: group + 1 }); return }
    let s = step + 1
    while (s < TOTAL && !relevant(s, a)) s++
    go(s)
  }
  const back = () => {
    if (!desktop && group > 0) { setPos({ step, group: group - 1 }); return }
    if (step === 1) { nav('/'); return }
    let s = step - 1
    while (s > 1 && !relevant(s, a)) s--
    go(s, desktop ? 0 : groupCount(s, a) - 1)
  }
  const saveExit = () => { setAuth({ onboardingStep: step }); nav('/') }
  const usePlan = () => {
    const pending = [1, 2, 3, 4].map((s) => (s === 4 && !safetyAnswered(a) ? { en: 'Answer the safety questions first.', sw: 'Jibu maswali ya usalama kwanza.' } : stepBlocked(s, a)))
    const first = pending.findIndex((r) => r !== null)
    if (first >= 0) { showToast(pick(lang, pending[first]!), 'error'); go(first + 1); return }
    if (relevant(5, a)) updateToday(withheld(a) ? { status: 'paused' } : { start: a.start, minutes: a.minutes, place: a.facility, status: 'upnext' })
    if (relevant(6, a)) { setBudget({ amount: a.amount, people: a.household, period: a.period }); setPantry(a.pantry) }
    // The 3D guide needs no download, so the choice of guidance no longer switches low data mode; that stays in Settings.
    setPrefs({ guidance: a.guidance })
    setAuth({ signedIn: true, onboarded: true, onboardingStep: TOTAL })
    nav('/today')
  }

  const summary = (s: number, x: Answers): string => {
    if (s === 1) return x.adult && x.terms ? (lang === 'sw' ? 'Kiswahili' : 'English') : ''
    if (s === 2) return x.goals.map((g) => pick(lang, goalLabel(g))).join(', ')
    if (s === 3) return [x.ageBand, x.region].filter(Boolean).join(' · ')
    if (s === 4) return safetyAnswered(x) ? t('Answered', 'Yamejibiwa') : ''
    if (s === 5) return relevant(5, x) ? `${x.days.map((d) => pick(lang, DAYS[d].short)).join(', ')} · ${x.start} · ${x.minutes} ${lang === 'sw' ? 'dak' : 'min'}` : t('Not needed for your goals', 'Haihitajiki kwa malengo yako')
    if (s === 6) return relevant(6, x) ? tzs(x.amount) : t('Not needed for your goals', 'Haihitajiki kwa malengo yako')
    return consent.reminders ? t('Reminders on', 'Vikumbusho vimewashwa') : t('Reminders off', 'Vikumbusho vimezimwa')
  }
  // Which way the last move went, so the new step enters from that side. 0 on first load: no entrance.
  const [trail, setTrail] = useState({ step, dir: 0 })
  if (trail.step !== step) setTrail({ step, dir: step > trail.step ? 1 : -1 })
  const stepLabel = t(`Step ${step} of ${TOTAL}`, `Hatua ${step} kati ya ${TOTAL}`)

  return (
    <div className="min-h-dvh flex flex-col bg-canvas">
      <header className="sticky top-0 z-30 bg-surface border-b border-outline-variant">
        <div className="h-[56px] md:h-[72px] px-step-4 md:px-step-8 flex items-center justify-between gap-step-2">
          <Logo to="/" />
          <div className="flex items-center gap-step-2 md:gap-step-4">
            <TextButton onClick={saveExit} className="no-underline">{t('Save and exit', 'Hifadhi na uondoke')}</TextButton>
            <LanguageSwitch compact />
          </div>
        </div>
        <div role="progressbar" aria-label={t('Setup progress', 'Maendeleo ya maandalizi')} aria-valuemin={1} aria-valuemax={TOTAL} aria-valuenow={step} aria-valuetext={stepLabel} className="h-[3px] bg-outline-variant">
          <div className="grow-x h-full bg-primary" style={{ transform: `scaleX(${step / TOTAL})` }} />
        </div>
      </header>

      <div ref={top} className="scroll-mt-[76px] flex-1 w-full max-w-[960px] mx-auto px-step-4 md:px-step-8 rail:py-step-12 grid grid-cols-1 rail:grid-cols-[248px_minmax(0,600px)] rail:gap-step-12 items-start">
        <aside aria-label={t('Your answers so far', 'Majibu yako hadi sasa')} className="hidden rail:block sticky top-[124px]">
          <ol className="flex flex-col border-l border-outline-variant">
            {names.map((n, i) => {
              const s = i + 1, cur = s === step, text = summary(s, a)
              return (
                <li key={n}>
                  <Link to={`/setup/${s}`} aria-current={cur ? 'step' : undefined} className={cn('-ml-px pl-step-4 py-step-2 min-h-[44px] flex flex-col justify-center border-l-2 rounded-r-control hover:bg-surface-container', cur ? 'border-primary' : 'border-transparent')}>
                    <span className={cn('font-label', cur ? 'text-label-control text-primary' : 'text-label-meta text-on-surface')}>{n}</span>
                    {text && !cur && <span className="font-label text-label-small text-on-surface-variant line-clamp-2">{text}</span>}
                  </Link>
                </li>
              )
            })}
          </ol>
        </aside>

        <main className="min-w-0 flex flex-col">
          <div key={step} className={cn('py-step-5 rail:py-0 flex flex-col gap-step-6', trail.dir !== 0 && 'step-in')} style={{ '--from': `${trail.dir * 14}px` } as CSSProperties}>
            <div className="flex flex-col gap-step-3">
              <Mono>{stepLabel}{!desktop && groups > 1 && ` · ${group + 1}/${groups}`}</Mono>
              <PageTitle sub={subs[step - 1]}>{titles[step - 1]}</PageTitle>
            </div>
            <GroupCtx.Provider value={{ active: group, all: desktop }}>
              {step === 1 && <StepLanguage a={a} set={set} />}
              {step === 2 && <StepGoals a={a} set={set} />}
              {step === 3 && <StepAbout a={a} set={set} />}
              {step === 4 && <StepSafety a={a} set={set} />}
              {step === 5 && <StepMovement a={a} set={set} />}
              {step === 6 && <StepFood a={a} set={set} />}
              {step === 7 && <StepReview a={a} />}
            </GroupCtx.Provider>
            {(step === 5 || step === 6) && !relevant(step, a) && <Meta>{t('This step is optional for the goals you chose. Anything you add here is still used.', 'Hatua hii si ya lazima kwa malengo uliyochagua. Chochote utakachoongeza hapa bado kitatumika.')}</Meta>}
          </div>

          <div className="sticky bottom-0 rail:static -mx-step-4 md:-mx-step-8 rail:mx-0 rail:mt-step-8 bg-canvas border-t border-outline-variant safe-b">
            <div className="px-step-4 md:px-step-8 rail:px-0 py-step-3 rail:pt-step-5 flex flex-col gap-step-2">
              <p role="status" className={cn('font-label text-label-meta text-danger', !(tried && reason) && 'sr-only')}>{tried && reason ? pick(lang, reason) : ''}</p>
              <div className="flex items-center justify-between gap-step-3">
                <Button variant="secondary" icon={ArrowLeft} onClick={back}>{l('back')}</Button>
                {step === TOTAL
                  ? <Button icon={Check} onClick={usePlan} className="flex-1 sm:flex-none">{t('Use this plan', 'Tumia mpango huu')}</Button>
                  : <Button iconRight={ArrowRight} onClick={next} aria-disabled={!!reason} className={cn('flex-1 sm:flex-none', reason && 'opacity-45')}>{l('continue')}</Button>}
              </div>
            </div>
          </div>
        </main>
      </div>
      <Toast />
    </div>
  )
}
