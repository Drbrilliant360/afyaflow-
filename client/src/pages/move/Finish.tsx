import { useEffect } from 'react'
import { ArrowLeft, CircleAlert, CircleCheck, Frown, Gauge, Smile, type LucideIcon } from 'lucide-react'
import { useStore, type TodaySession } from '../../store'
import { useL, useT } from '../../lib/i18n'
import { handoff, RATE, speaker, spokenLanguage, useVoices } from '../../lib/speech'
import { sessionTitle } from '../../lib/session'
import { FocusShell } from '../../shell/shells'
import { ExerciseGuide } from '../../guide/ExerciseGuide'
import { ButtonLink, EmptyState, Meta, Mono, Notice, OptionCard, PageTitle, SectionTitle, TextLink } from '../../ui'

type Feedback = NonNullable<TodaySession['feedback']>

export default function Finish() {
  const t = useT(), l = useL()
  const lang = useStore((s) => s.lang)
  const today = useStore((s) => s.today)
  const updateToday = useStore((s) => s.updateToday)
  const prefs = useStore((s) => s.prefs)
  const voices = useVoices()
  const partial = today.status === 'partial'
  const title = sessionTitle(today, lang)
  // A whole session ends with the figure from the guide lifting its arms, once. Only where the 3D guide is what the
  // session used, so nothing extra is downloaded for it; with reduced motion it is a still pose.
  const cheer = today.status === 'done' && (prefs.guidance === 'video' || prefs.lowData)

  // Arriving straight from the player, the heading is also spoken, once the finishing chime has rung.
  const speakIn = spokenLanguage(lang, prefs, voices).lang
  useEffect(() => {
    if (!speakIn || Date.now() - handoff.savedAt > 8000) return
    const id = window.setTimeout(() => {
      handoff.savedAt = 0
      speaker.speak(speakIn === 'sw' ? 'Mazoezi yamehifadhiwa.' : 'Session saved.', speakIn, RATE[prefs.speechRate])
    }, 1900)
    return () => window.clearTimeout(id)
  }, [speakIn]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => speaker.cancel(), [])

  if (today.status !== 'done' && !partial) {
    return (
      <FocusShell backTo="/today" backLabel={l('today')}>
        <PageTitle>{t('Session', 'Mazoezi')}</PageTitle>
        <EmptyState icon={CircleCheck} title={t('No session has been saved yet today.', 'Hakuna mazoezi yaliyohifadhiwa leo bado.')}>
          <ButtonLink to="/today" icon={ArrowLeft}>{t('Back to today', 'Rudi kwenye leo')}</ButtonLink>
        </EmptyState>
      </FocusShell>
    )
  }

  const options: { id: Feedback; icon: LucideIcon; title: string }[] = [
    { id: 'easier', icon: Smile, title: t('Easier than expected', 'Rahisi kuliko nilivyotarajia') },
    { id: 'right', icon: Gauge, title: t('About right', 'Inafaa') },
    { id: 'hard', icon: Frown, title: t('Too hard', 'Ngumu mno') },
    { id: 'pain', icon: CircleAlert, title: t('Pain or discomfort', 'Maumivu au usumbufu') },
  ]

  return (
    <FocusShell backTo="/today" backLabel={l('today')} center={<Mono as="span">{title}</Mono>}>
      <div className="flex flex-col gap-step-3">
        <div className="flex items-end justify-between md:justify-start gap-step-4 md:gap-step-8">
          <svg className="tick-badge w-14 h-14 shrink-0" viewBox="0 0 56 56" fill="none" aria-hidden>
            <circle cx="28" cy="28" r="28" className="fill-primary" />
            <path className="tick-path" pathLength={1} d="M17.5 29L25 36.5L39 21" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {cheer && <ExerciseGuide clip="cheer" bare once className="w-[112px] h-[140px] md:w-[136px] md:h-[170px] shrink-0" fallback={null} />}
        </div>
        <PageTitle>{t('Session saved', 'Mazoezi yamehifadhiwa')}</PageTitle>
        <p className="flex items-baseline gap-step-2">
          <span className="font-mono tnum text-mono-timer-mobile md:text-mono-timer text-on-surface">{today.minutesDone}</span>
          <span className="font-body text-body-reading text-on-surface-variant">
            {partial
              ? t(`min completed of ${today.minutes} planned`, `dak zimekamilika kati ya ${today.minutes} zilizopangwa`)
              : t('min completed', 'dak zimekamilika')}
          </span>
        </p>
        {partial && <Meta>{t('Saved as a partial session. It stays on your record as it happened.', 'Imehifadhiwa kama mazoezi ya sehemu. Inabaki kwenye kumbukumbu yako kama ilivyofanyika.')}</Meta>}
      </div>

      <section aria-labelledby="feel" className="flex flex-col gap-step-3">
        <SectionTitle id="feel">{t('How did that feel?', 'Ulijisikiaje?')}</SectionTitle>
        <div role="group" aria-labelledby="feel" className="grid grid-cols-1 md:grid-cols-2 gap-step-3">
          {options.map((o) => <OptionCard key={o.id} icon={o.icon} title={o.title} selected={today.feedback === o.id} onClick={() => updateToday({ feedback: o.id })} />)}
        </div>
        <div aria-live="polite">
          {today.feedback === 'pain' && (
            <Notice tone="warn" icon={CircleAlert} className="enter">
              {t('Thank you for telling us. You can open reviewed support options now.', 'Asante kwa kutuambia. Unaweza kufungua msaada uliopitiwa sasa.')}{' '}
              <TextLink to="/recovery/help" className="!text-inherit">{t('Get support', 'Pata msaada')}</TextLink>
            </Notice>
          )}
          {today.feedback && today.feedback !== 'pain' && <Meta>{t('Feedback saved.', 'Maoni yamehifadhiwa.')}</Meta>}
        </div>
        <Meta>{t('Your feedback helps you reflect on the session. It never changes a plan a clinician has prescribed.', 'Maoni yako hukusaidia kutafakari mazoezi. Hayabadilishi kamwe mpango ulioandikwa na mtaalamu.')}</Meta>
      </section>

      <div className="flex flex-col sm:flex-row sm:items-center gap-step-2 sm:gap-step-5">
        <ButtonLink to="/today" icon={ArrowLeft}>{t('Back to today', 'Rudi kwenye leo')}</ButtonLink>
        {!today.feedback && <TextLink to="/today">{t('Skip feedback', 'Ruka maoni')}</TextLink>}
      </div>
    </FocusShell>
  )
}
