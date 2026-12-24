import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Captions, CaptionsOff, CircleAlert, EyeOff, Loader, Pause, Play, RotateCcw, SkipForward, Square, Volume2, VolumeX, WifiOff, X } from 'lucide-react'
import { useStore } from '../../store'
import { pick, useL, useT } from '../../lib/i18n'
import { routineById } from '../../data/demo'
import { mmss, sessionTitle } from '../../lib/session'
import { Button, cn, Dialog, Marker, Meta, Mono, Notice, Photo, Pill, RowTitle, Switch, TextButton } from '../../ui'

export default function Player() {
  const t = useT(), l = useL(), nav = useNavigate()
  const lang = useStore((s) => s.lang)
  const today = useStore((s) => s.today)
  const prefs = useStore((s) => s.prefs), setPrefs = useStore((s) => s.setPrefs)
  const online = useStore((s) => s.online)
  const urgent = useStore((s) => s.urgent)
  const downloaded = useStore((s) => s.offlineIds.includes(s.today.routineId))
  const updateToday = useStore((s) => s.updateToday), completeSession = useStore((s) => s.completeSession)

  const routine = routineById(today.routineId)
  const total = today.minutes * 60
  const [elapsed, setElapsed] = useState(0)
  const [paused, setPaused] = useState(false)
  const [buffering, setBuffering] = useState(true)
  const [stopOpen, setStopOpen] = useState(false)
  const [muted, setMuted] = useState(false)
  const [voice, setVoice] = useState(false)
  const [instructions, setInstructions] = useState(false)

  let at = 0
  const chapters = routine.chapters.map((c, i) => {
    const start = at
    at = i === routine.chapters.length - 1 ? total : at + Math.round(c.share * total)
    return { ...c, start, end: at }
  })
  const found = chapters.findIndex((c) => elapsed < c.end)
  const step = found === -1 ? chapters.length - 1 : found
  const current = chapters[step], next = chapters[step + 1]
  const illustrated = prefs.guidance === 'illustrated' || prefs.lowData || (!online && !downloaded)
  const running = !paused && !buffering && !stopOpen && elapsed < total

  // Loading on start, and again whenever the connection changes.
  useEffect(() => {
    setBuffering(true)
    const id = setTimeout(() => setBuffering(false), 1200)
    return () => clearTimeout(id)
  }, [online])

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setElapsed((e) => Math.min(total, e + 1)), 1000)
    return () => clearInterval(id)
  }, [running, total])

  useEffect(() => {
    if (elapsed < total) return
    completeSession(today.minutes)
    nav('/session/finish', { replace: true })
  }, [elapsed, total]) // eslint-disable-line react-hooks/exhaustive-deps

  if (urgent) return <Navigate to="/recovery/help?urgent=1" replace />

  const title = sessionTitle(today, lang)
  const stop = () => { setPaused(true); setStopOpen(true) }
  const savePartial = () => { completeSession(Math.round(elapsed / 60), true); nav('/session/finish', { replace: true }) }
  const discomfort = () => { updateToday({ status: 'paused' }); nav('/recovery/help') }
  const state = buffering ? t('Loading', 'Inapakia') : paused ? t('Paused', 'Imesitishwa') : t('Playing', 'Inaendelea')
  const stepLabel = t(`Step ${step + 1} of ${chapters.length}`, `Hatua ${step + 1} kati ya ${chapters.length}`)

  return (
    <div className="min-h-dvh flex flex-col bg-canvas">
      <header className="sticky top-0 z-30 h-[56px] md:h-[72px] shrink-0 border-b border-outline-variant bg-canvas px-step-4 md:px-step-8 flex items-center justify-between gap-step-3">
        <button type="button" onClick={stop} className="pressable inline-flex items-center gap-step-2 min-h-[44px] pr-step-2 font-label text-label-meta md:text-label-control rounded-control">
          <X className="w-5 h-5" strokeWidth={1.75} aria-hidden /><span>{t('Exit', 'Ondoka')}</span>
        </button>
        <h1 className="min-w-0 line-clamp-2 leading-tight text-center font-title text-title-row-mobile md:text-title-row">{title}</h1>
        <Mono as="span" className="shrink-0 !text-on-surface"><span className="sr-only">{t('Remaining', 'Zimebaki')} </span>{mmss(total - elapsed)}</Mono>
      </header>
      {!online && (
        <div role="status" className="bg-ink text-on-ink px-step-4 py-step-2 flex items-center gap-step-2 font-label text-label-meta">
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden />
          {downloaded ? t('You are offline. Playing the copy saved on this device.', 'Huna mtandao. Inatumia nakala iliyohifadhiwa kwenye kifaa hiki.') : t('You are offline. Showing illustrated steps instead of video.', 'Huna mtandao. Inaonyesha hatua kwa picha badala ya video.')}
        </div>
      )}

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-step-4 md:px-step-8 py-step-4 md:py-step-8 grid grid-cols-1 rail:grid-cols-12 gap-step-5 rail:gap-step-8 items-start">
        <div className="rail:col-span-8 flex flex-col gap-step-4">
          <div className="relative">
            {illustrated ? (
              <div className="w-full aspect-video rounded-media border border-outline-variant bg-surface flex flex-col items-center justify-center gap-step-2 p-step-4 text-center">
                <span className="w-14 h-14 rounded-full border-2 border-primary text-primary flex items-center justify-center font-mono tnum text-headline-section">{step + 1}</span>
                <RowTitle as="p">{pick(lang, current.title)}</RowTitle>
                <Meta>{t('Illustrated steps', 'Hatua kwa picha')}</Meta>
              </div>
            ) : (
              <Photo src={routine.image} alt={routine.alt} className="w-full aspect-video rounded-media" />
            )}
            <span className="absolute top-step-2 left-step-2"><Pill icon={EyeOff}>{t('Recorded demonstration', 'Maonyesho yaliyorekodiwa')}</Pill></span>
            <span className="absolute bottom-step-2 left-step-2" role="status">
              <Pill tone={running ? 'teal' : 'urgent'} icon={buffering ? Loader : paused ? Pause : Play}>{state}{muted ? ` · ${t('Sound off', 'Sauti imezimwa')}` : ''}</Pill>
            </span>
          </div>

          <section aria-live="polite" aria-label={t('Current step', 'Hatua ya sasa')} className="flex flex-col gap-step-1">
            <Mono>{stepLabel}</Mono>
            <h2 className="font-headline text-headline-section-mobile md:text-headline-section">{pick(lang, current.title)}</h2>
            {prefs.captions
              ? <p className="font-body text-body-reading text-on-surface">{pick(lang, current.cue)}</p>
              : <Meta>{t('Captions are off.', 'Manukuu yamezimwa.')}</Meta>}
            <TextButton aria-expanded={instructions} aria-controls="step-instructions" onClick={() => setInstructions(!instructions)} className="self-start">
              {instructions ? t('Hide instructions', 'Ficha maelekezo') : t('Show instructions', 'Onyesha maelekezo')}
            </TextButton>
            {instructions && (
              <div id="step-instructions" className="enter p-step-3 rounded-control bg-surface-container font-body text-body-reading text-on-surface-variant">
                <p>{pick(lang, current.cue)}</p>
                <p className="mt-step-2">{t('Move slowly and stay within a comfortable range. Stop if you feel new or sharp pain, dizziness or chest discomfort.', 'Fanya polepole ndani ya kiwango kinachokufaa. Acha ukihisi maumivu mapya au makali, kizunguzungu au usumbufu kifuani.')}</p>
              </div>
            )}
          </section>

          <div className="grid grid-cols-2 gap-step-4 border-y border-outline-variant py-step-4">
            <div>
              <p className="font-mono tnum text-mono-timer-mobile md:text-mono-timer text-on-surface">{mmss(elapsed)}</p>
              <Meta>{t('elapsed', 'zimepita')}</Meta>
            </div>
            <div>
              <p className="font-mono tnum text-mono-timer-mobile md:text-mono-timer text-on-surface">{mmss(total - elapsed)}</p>
              <Meta>{t('remaining', 'zimebaki')}</Meta>
            </div>
          </div>

          <div className="flex flex-col gap-step-3">
            <Button full icon={paused ? Play : Pause} className="min-h-[56px]" disabled={buffering} onClick={() => setPaused(!paused)}>{paused ? l('resume') : l('pause')}</Button>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-step-2">
              <Button variant="secondary" icon={RotateCcw} onClick={() => setElapsed(current.start)}>{t('Replay', 'Rudia')}</Button>
              <Button variant="secondary" icon={prefs.captions ? Captions : CaptionsOff} aria-pressed={prefs.captions} onClick={() => setPrefs({ captions: !prefs.captions })}>{t('Captions', 'Manukuu')}</Button>
              <Button variant="secondary" icon={muted ? VolumeX : Volume2} aria-pressed={muted} onClick={() => setMuted(!muted)}>{muted ? t('Unmute', 'Washa sauti') : t('Mute', 'Zima sauti')}</Button>
              <Button variant="secondary" icon={Square} onClick={stop}>{l('stop')}</Button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-step-4">
              <TextButton icon={CircleAlert} onClick={discomfort}>{t('Report discomfort', 'Ripoti usumbufu')}</TextButton>
              <TextButton icon={SkipForward} onClick={() => setElapsed(current.end)} className="!text-on-surface-variant">{t('Skip to end of step', 'Ruka hadi mwisho wa hatua')}</TextButton>
            </div>
          </div>
        </div>

        <aside aria-label={t('Session steps', 'Hatua za mazoezi')} className="rail:col-span-4 flex flex-col gap-step-4">
          {next && (
            <div className="p-step-4 rounded-panel border border-outline-variant bg-surface flex flex-col gap-step-1">
              <Meta>{t('Next up', 'Inayofuata')}</Meta>
              <RowTitle as="p">{pick(lang, next.title)}</RowTitle>
              <Mono>{mmss(next.end - next.start)}</Mono>
            </div>
          )}
          <ol className="border-t border-outline-variant divide-y divide-outline-variant">
            {chapters.map((c, i) => (
              <li key={i} aria-current={i === step ? 'step' : undefined} className={cn('flex items-center gap-step-3 min-h-[56px] py-step-2 px-step-2', i === step && 'bg-primary-container')}>
                <Marker state={i < step ? 'done' : i === step ? 'next' : 'scheduled'} />
                <span className={cn('flex-1 min-w-0 font-label', i === step ? 'text-label-control text-on-primary-container' : 'text-label-meta text-on-surface')}>
                  {pick(lang, c.title)}
                  <span className="sr-only"> · {i < step ? l('done') : i === step ? t('Now', 'Sasa') : l('scheduled')}</span>
                </span>
                <Mono as="span" className={cn(i === step && '!text-on-primary-container')}>{mmss(c.end - c.start)}</Mono>
              </li>
            ))}
          </ol>
          <div className="border-t border-outline-variant">
            <Switch checked={voice} onChange={setVoice} label={t('Voice controls', 'Amri za sauti')} description={t('Optional. Off by default and separate from captions.', 'Si lazima. Zimezimwa kwa kawaida na hazihusiani na manukuu.')} />
            {voice && <Meta>{t('Preview only: voice commands are not connected in this prototype, and the microphone stays off.', 'Onyesho tu: amri za sauti hazijaunganishwa kwenye mfano huu, na kipaza sauti kinabaki kimezimwa.')}</Meta>}
          </div>
          <Notice icon={EyeOff}>{t('Recorded demonstration. Your movements are not being watched.', 'Maonyesho yaliyorekodiwa. Mienendo yako haifuatiliwi.')}</Notice>
        </aside>
      </main>

      <Dialog open={stopOpen} onClose={() => setStopOpen(false)} title={t('Session stopped', 'Mazoezi yamesimamishwa')}
        footer={<><Button variant="secondary" onClick={() => nav('/today')}>{t('Exit without saving', 'Ondoka bila kuhifadhi')}</Button><Button onClick={savePartial}>{t('Save partial session', 'Hifadhi sehemu ya mazoezi')}</Button></>}>
        <p className="font-body text-body-reading text-on-surface-variant">{t('The timer is stopped. Do you want to keep what you have done so far?', 'Kipima muda kimesimama. Ungependa kuhifadhi ulichofanya hadi sasa?')}</p>
        <Mono className="!text-on-surface">{mmss(elapsed)} {t('elapsed', 'zimepita')} · {stepLabel}</Mono>
        <Meta>{t('Close this window to go back; the session stays paused until you choose Continue.', 'Funga dirisha hili ili kurudi; mazoezi yatabaki yamesitishwa hadi uchague Endelea.')}</Meta>
      </Dialog>
    </div>
  )
}
