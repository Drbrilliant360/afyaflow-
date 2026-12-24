import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Box, Captions, CaptionsOff, CircleAlert, CircleHelp, EyeOff, Image, ListOrdered, Loader, Mic, MicOff, Pause, Play, Repeat, RotateCcw, ShieldAlert, SkipForward, Square, Volume2, VolumeX, WifiOff, X } from 'lucide-react'
import { useStore } from '../../store'
import { pick, useL, useT, type Bi } from '../../lib/i18n'
import { routineById } from '../../data/demo'
import { mmss, sessionTitle } from '../../lib/session'
import { music, type Mood } from '../../lib/music'
import { handoff, RATE, speaker, spokenLanguage, useVoices } from '../../lib/speech'
import { Listener, listenSupported, type ListenState } from '../../lib/listen'
import { normalise, parseCommand, type Intent } from '../../lib/voiceCommands'
import { ExerciseGuide } from '../../guide/ExerciseGuide'
import { CLIP_INFO, webglAvailable } from '../../guide/catalog'
import { Button, cn, Dialog, Marker, Meta, Mono, Notice, Photo, Pill, RowTitle, Segmented, Switch, TextButton } from '../../ui'
import { CommandTable, VoiceHelp, VoicePrivacy } from './VoiceHelp'

const MEDIA = 'w-full aspect-[4/3] md:aspect-video'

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
  const [loading, setLoading] = useState(true)
  const [stopOpen, setStopOpen] = useState(false)
  const [muted, setMuted] = useState(false)
  const [instructions, setInstructions] = useState(false)
  // Counts replays, so the guide starts its movement again with the step.
  const [restart, setRestart] = useState(0)
  const [tempo, setTempo] = useState(1)
  const [guideFailed, setGuideFailed] = useState(false)
  // Spoken instructions and voice control.
  const [said, setSaid] = useState('')
  const [voice, setVoice] = useState(false)
  const [intro, setIntro] = useState(false)
  const [help, setHelp] = useState(false)
  const [mic, setMic] = useState<ListenState>({ mic: 'off', english: false })
  const [micProblem, setMicProblem] = useState<'blocked' | 'failed' | null>(null)
  const [heard, setHeard] = useState('')
  const [safety, setSafety] = useState(false)
  const voices = useVoices()
  const finished = useRef(false)
  const quietUntil = useRef(0)
  const sayTimer = useRef(0)
  const heardTimer = useRef(0)

  let at = 0
  const chapters = routine.chapters.map((c, i) => {
    const start = at
    at = i === routine.chapters.length - 1 ? total : at + Math.round(c.share * total)
    return { ...c, start, end: at }
  })
  const found = chapters.findIndex((c) => elapsed < c.end)
  const step = found === -1 ? chapters.length - 1 : found
  const current = chapters[step], next = chapters[step + 1]
  // The animated guide is drawn on this device, so it is also what low data and offline use.
  // A photo is shown only when the person chose it and it can be loaded at full size.
  const wants3d = prefs.guidance === 'video' || prefs.lowData || (!online && !downloaded)
  const use3d = wants3d && webglAvailable() && !guideFailed
  const photo = !wants3d
  // Only a photo has anything to load.
  const buffering = photo && loading
  const running = !paused && !buffering && !stopOpen && elapsed < total
  const mood: Mood = step === 0 ? 'warm' : step === chapters.length - 1 ? 'cool' : 'main'
  const spoken = spokenLanguage(lang, prefs, voices)
  const speakIn = muted ? null : spoken.lang

  /** Says a line and shows the same words on screen. `onEnd` is told when it has been said to the end. */
  const say = (line: Bi, wait = 0, onEnd?: () => void) => {
    window.clearTimeout(sayTimer.current)
    if (!speakIn) return
    const text = pick(speakIn, line)
    const go = () => { setSaid(text); speaker.speak(text, speakIn, RATE[prefs.speechRate], onEnd) }
    if (wait) sayTimer.current = window.setTimeout(() => { if (live.current.running) go() }, wait)
    else go()
  }
  const stepLine = (): Bi => ({ en: `${current.title.en}. ${current.cue.en}`, sw: `${pick('sw', current.title)}. ${pick('sw', current.cue)}` })

  useEffect(() => {
    if (!photo) return
    setLoading(true)
    const id = setTimeout(() => setLoading(false), 1200)
    return () => clearTimeout(id)
  }, [online, photo])

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setElapsed((e) => Math.min(total, e + 1)), 1000)
    return () => clearInterval(id)
  }, [running, total])

  useEffect(() => {
    if (elapsed < total) return
    finished.current = true
    window.clearTimeout(sayTimer.current)
    speaker.cancel()
    handoff.savedAt = Date.now()
    completeSession(today.minutes)
    nav('/session/finish', { replace: true })
  }, [elapsed, total]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- music: starts with the session, pauses with it, and the audio device is closed on the way out ----
  useEffect(() => {
    const s = useStore.getState()
    if (s.urgent) return
    music.start({ mood: 'warm', volume: s.prefs.musicVolume, enabled: s.prefs.music })
    // The music steps back while an instruction is spoken.
    const off = speaker.onChange((on) => { music.duck(on); if (!on) quietUntil.current = Date.now() + 500 })
    return () => {
      off()
      window.clearTimeout(sayTimer.current); window.clearTimeout(heardTimer.current)
      speaker.cancel()
      listener.current.stop()
      music.stop(finished.current)
    }
  }, [])
  useEffect(() => { if (running) music.resume(); else music.pause() }, [running])
  useEffect(() => { music.setEnabled(prefs.music) }, [prefs.music])
  useEffect(() => { music.setVolume(prefs.musicVolume) }, [prefs.musicVolume])
  useEffect(() => { music.setMuted(muted); if (muted) speaker.cancel() }, [muted])
  useEffect(() => { music.setMood(mood) }, [mood])
  useEffect(() => { music.setTempo(tempo) }, [tempo])

  // ---- spoken instructions ----
  // Pausing, or opening the Stop window, cuts speech off. This runs before the step is read below,
  // so that coming back from a pause can read it again.
  const wasPaused = useRef(false)
  useEffect(() => {
    window.clearTimeout(sayTimer.current)
    speaker.cancel()
    if (paused && !wasPaused.current && !stopOpen && !safety) say({ en: 'Paused.', sw: 'Imesitishwa.' })
    wasPaused.current = paused
  }, [paused, stopOpen]) // eslint-disable-line react-hooks/exhaustive-deps
  // Each step is read once: its title and cue. If something cut that short (a pause, Mute, no voice
  // yet), it is read when the session is next running with a voice to read it.
  const stepKey = `${step}:${restart}`
  const reading = useRef<{ key: string | null; done: boolean }>({ key: null, done: false })
  useEffect(() => {
    const r = reading.current
    if (r.key !== stepKey) {
      const first = r.key === null
      r.key = stepKey; r.done = false
      window.clearTimeout(sayTimer.current)
      speaker.cancel()
      // A soft tick marks a new step; the instruction follows once it has rung.
      if (!first && running) music.tick()
    }
    if (running && speakIn && !r.done) say(stepLine(), 350, () => { r.done = true })
  }, [stepKey, running, speakIn]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!running) return
    const length = current.end - current.start, left = current.end - elapsed
    const withNext = (b: Bi): Bi => (next ? { en: `${b.en} Next up: ${next.title.en}.`.trim(), sw: `${b.sw} Inayofuata: ${pick('sw', next.title)}.`.trim() } : b)
    const line: Bi | null = length >= 60 && elapsed === current.start + Math.floor(length / 2) ? { en: 'Halfway through this step.', sw: 'Umefika nusu ya hatua hii.' }
      : length >= 40 && left === 10 ? withNext({ en: '10 seconds left.', sw: 'Zimebaki sekunde 10.' })
        : length < 40 && length >= 15 && left === 5 && next ? withNext({ en: '', sw: '' }) : null
    if (!line) return
    // By now the step itself has had its turn.
    reading.current.done = true
    say(line)
  }, [elapsed]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- voice control ----
  const live = useRef({ running, act: (_: Intent) => {} })
  const listener = useRef<Listener>(null as unknown as Listener)
  if (!listener.current) listener.current = new Listener((transcript) => {
    const intent = parseCommand(transcript)
    if (!intent) return
    // While the app itself is talking, the microphone may be hearing the app, so commands are dropped.
    // A call for help still counts, unless it is a sentence the app has just said.
    const talking = speaker.speaking || Date.now() < quietUntil.current
    if (talking && (intent !== 'safety' || normalise(speaker.text).includes(normalise(transcript)))) return
    live.current.act(intent)
  }, setMic)
  // The microphone is on only while there is a session to steer: not behind the Stop window, and not once the time is up.
  const listening = voice && !stopOpen && elapsed < total
  useEffect(() => { if (listening) listener.current.start(lang); else listener.current.stop() }, [listening, lang])
  useEffect(() => { if (mic.mic === 'blocked' || mic.mic === 'failed') { setMicProblem(mic.mic); setVoice(false) } }, [mic.mic])
  useEffect(() => {
    // The microphone never stays on in a tab nobody is looking at.
    const hide = () => { if (document.visibilityState === 'hidden') setVoice(false) }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])

  const stop = () => { setPaused(true); setStopOpen(true) }
  const replayStep = () => { setElapsed(current.start); setRestart((n) => n + 1) }
  const HEARD: Record<Intent, string> = {
    pause: l('pause'), resume: l('resume'), next: t('Next', 'Inayofuata'), repeat: t('Replay', 'Rudia'), stop: l('stop'), instructions: t('Instructions', 'Maelekezo'),
    louder: t('Louder', 'Ongeza sauti'), quieter: t('Quieter', 'Punguza sauti'), safety: t('Pain or help', 'Maumivu au msaada'),
  }
  const show = (text: string) => { setHeard(text); window.clearTimeout(heardTimer.current); heardTimer.current = window.setTimeout(() => setHeard(''), 5000) }
  live.current = {
    running,
    act: (intent) => {
      show(HEARD[intent])
      // Words of pain or a call for help pause at once and put the choice on screen. Nothing is sent or opened by voice.
      if (intent === 'safety') { speaker.cancel(); setPaused(true); setSafety(true); return }
      if (stopOpen) return
      if (intent === 'pause') setPaused(true)
      else if (intent === 'resume') { setSafety(false); setPaused(false) }
      // Skipping the last step would end and save the session, and that needs a choice on screen.
      else if (intent === 'next') { if (next) setElapsed(current.end); else show(t('Next: this is the last step. Say “stop” to finish.', 'Inayofuata: hii ni hatua ya mwisho. Sema “maliza” ili kumaliza.')) }
      else if (intent === 'repeat') replayStep()
      else if (intent === 'stop') stop()
      // The written instructions open too, so the command does something when nothing can be read aloud.
      else if (intent === 'instructions') { setInstructions(true); say(stepLine()) }
      else setPrefs({ musicVolume: Math.round(Math.max(0.05, Math.min(1, prefs.musicVolume + (intent === 'louder' ? 0.15 : -0.15))) * 100) / 100 })
    },
  }
  const turnOnVoice = () => { setMicProblem(null); setVoice(true) }
  const toggleVoice = (on: boolean) => { if (!on) setVoice(false); else if (prefs.voiceExplained) turnOnVoice(); else setIntro(true) }

  if (urgent) return <Navigate to="/recovery/help?urgent=1" replace />

  const title = sessionTitle(today, lang)
  const savePartial = () => { handoff.savedAt = Date.now(); completeSession(Math.round(elapsed / 60), true); nav('/session/finish', { replace: true }) }
  const discomfort = () => { updateToday({ status: 'paused' }); nav('/recovery/help') }
  const state = buffering ? t('Loading', 'Inapakia') : paused ? t('Paused', 'Imesitishwa') : t('Playing', 'Inaendelea')
  const stepLabel = t(`Step ${step + 1} of ${chapters.length}`, `Hatua ${step + 1} kati ya ${chapters.length}`)
  const volume = Math.round(prefs.musicVolume * 100)
  const stateChip = <Pill tone={running ? 'teal' : 'urgent'} icon={buffering ? Loader : paused ? Pause : Play}>{state}{muted ? ` · ${t('Sound off', 'Sauti imezimwa')}` : ''}</Pill>
  // Over a photo or the written steps, the state sits in the corner.
  const statePill = <span className="absolute bottom-step-2 left-step-2" role="status">{stateChip}</span>
  const steps = (
    <div className="relative">
      <div className={cn(MEDIA, 'rounded-media border border-outline-variant bg-surface flex flex-col items-center justify-center gap-step-2 p-step-4 text-center')}>
        <span className="w-14 h-14 rounded-full border-2 border-primary text-primary flex items-center justify-center font-mono tnum text-headline-section">{step + 1}</span>
        <RowTitle as="p">{pick(lang, current.title)}</RowTitle>
        <Meta>{t('Illustrated steps', 'Hatua kwa picha')}</Meta>
      </div>
      <span className="absolute top-step-2 left-step-2"><Pill icon={ListOrdered}>{t('Written steps', 'Hatua zilizoandikwa')}</Pill></span>
      {statePill}
    </div>
  )

  return (
    <div className="min-h-dvh flex flex-col bg-canvas">
      <header className="sticky top-0 z-30 h-[56px] md:h-[72px] shrink-0 border-b border-outline-variant bg-canvas px-step-4 md:px-step-8 flex items-center justify-between gap-step-3">
        <button type="button" onClick={stop} className="pressable inline-flex items-center gap-step-2 min-h-[44px] pr-step-2 font-label text-label-meta md:text-label-control rounded-control">
          <X className="w-5 h-5" strokeWidth={1.75} aria-hidden /><span>{t('Exit', 'Ondoka')}</span>
        </button>
        <h1 className="min-w-0 line-clamp-2 leading-tight text-center font-title text-title-row-mobile md:text-title-row">{title}</h1>
        <Mono as="span" className="shrink-0 !text-on-surface"><span className="sr-only">{t('Remaining', 'Zimebaki')} </span>{mmss(total - elapsed)}</Mono>
      </header>
      {voice && (
        <div className="sticky top-[56px] md:top-[72px] z-20 border-b border-outline-variant bg-primary-container text-on-primary-container px-step-4 md:px-step-8 py-step-1 flex flex-wrap items-center justify-between gap-x-step-3">
          <p role="status" className="flex items-center gap-step-2 min-w-0 font-label text-label-meta">
            {mic.mic === 'listening'
              ? <><Mic className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden /><span>{t('Listening for voice commands', 'Inasikiliza amri za sauti')}</span></>
              : <><MicOff className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden /><span>{stopOpen ? t('Microphone off while this window is open', 'Kipaza sauti kimezimwa dirisha hili likiwa wazi') : t('Microphone off', 'Kipaza sauti kimezimwa')}</span></>}
          </p>
          <TextButton icon={MicOff} onClick={() => setVoice(false)} className="!text-inherit">{t('Turn off microphone', 'Zima kipaza sauti')}</TextButton>
          <p aria-live="polite" data-heard className={cn('basis-full font-label text-label-meta', !heard && 'sr-only')}>{heard ? `${t('Heard:', 'Imesikika:')} ${heard}` : ''}</p>
        </div>
      )}
      {!online && (
        <div role="status" className="bg-ink text-on-ink px-step-4 py-step-2 flex items-center gap-step-2 font-label text-label-meta">
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden />
          {use3d ? t('You are offline. The animated guide is drawn on this device and keeps working.', 'Huna mtandao. Mwongozo wa michoro hai unachorwa kwenye kifaa hiki na unaendelea kufanya kazi.')
            : downloaded ? t('You are offline. Showing the copy saved on this device.', 'Huna mtandao. Inaonyesha nakala iliyohifadhiwa kwenye kifaa hiki.')
              : t('You are offline. Showing written steps.', 'Huna mtandao. Inaonyesha hatua zilizoandikwa.')}
        </div>
      )}

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-step-4 md:px-step-8 py-step-4 md:py-step-8 grid grid-cols-1 rail:grid-cols-12 gap-step-5 rail:gap-step-8 items-start">
        <div className="min-w-0 rail:col-span-8 flex flex-col gap-step-4">
          {safety && (
            <Notice tone="urgent" icon={ShieldAlert} role="alert" className="p-step-4">
              <p className="font-title text-title-row-mobile">{t('Session paused. It sounded like you are in pain or need help.', 'Mazoezi yamesitishwa. Ilisikika kama una maumivu au unahitaji msaada.')}</p>
              <p className="mt-step-1">{t('Nothing has been sent to anyone. Choose what you want to do.', 'Hakuna kilichotumwa kwa mtu yeyote. Chagua unachotaka kufanya.')}</p>
              <div className="mt-step-3 flex flex-wrap gap-step-2">
                <Button size="sm" variant="secondary" icon={CircleAlert} onClick={discomfort}>{t('Report discomfort', 'Ripoti usumbufu')}</Button>
                <Button size="sm" variant="ghost" className="!text-on-ink hover:!bg-ink-hover" onClick={() => { setSafety(false); setPaused(false) }}>{t('I am fine, continue', 'Niko sawa, endelea')}</Button>
              </div>
            </Notice>
          )}

          {wants3d ? (
            <ExerciseGuide clip={current.clip} playing={running} restart={restart} replay={false} onTempo={setTempo} onUnavailable={() => setGuideFailed(true)} className={MEDIA} fallback={steps}>
              <Pill icon={Box}>{t('Animated guide', 'Mwongozo wa michoro hai')}</Pill>
              <span role="status" className="flex">{stateChip}</span>
            </ExerciseGuide>
          ) : (
            <div className="relative">
              <Photo src={routine.image} alt={routine.alt} className={cn(MEDIA, 'rounded-media')} />
              <span className="absolute top-step-2 left-step-2"><Pill icon={Image}>{t('Photo and steps', 'Picha na hatua')}</Pill></span>
              {statePill}
            </div>
          )}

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
                {use3d && <p className="mt-step-2">{t('In the guide:', 'Kwenye mwongozo:')} {pick(lang, CLIP_INFO[current.clip].shows)}</p>}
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
            <Button full icon={paused ? Play : Pause} className="min-h-[56px]" disabled={buffering} onClick={() => { setSafety(false); setPaused(!paused) }}>{paused ? l('resume') : l('pause')}</Button>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-step-2">
              <Button variant="secondary" icon={RotateCcw} onClick={replayStep}>{t('Replay', 'Rudia')}</Button>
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

        <aside aria-label={t('Session steps', 'Hatua za mazoezi')} className="min-w-0 rail:col-span-4 flex flex-col gap-step-4">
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

          <section aria-labelledby="sound-heading" className="border-t border-outline-variant pt-step-3 flex flex-col">
            <div className="flex items-center justify-between gap-step-3">
              <h2 id="sound-heading" className="font-title text-title-row-mobile text-on-surface">{t('Sound and voice', 'Sauti na amri za sauti')}</h2>
              <TextButton icon={CircleHelp} onClick={() => setHelp(true)} className="!text-on-surface-variant">{t('Help', 'Msaada')}</TextButton>
            </div>

            <Switch checked={prefs.music} onChange={(v) => setPrefs({ music: v })} label={t('Background music', 'Muziki wa chinichini')} description={t('Made on this device, with soft cue sounds. Separate from Mute.', 'Hutengenezwa kwenye kifaa hiki, pamoja na milio laini ya ishara. Haihusiani na Zima sauti.')} />
            <label className={cn('flex items-center gap-step-3 min-h-[44px] pb-step-2', !prefs.music && 'opacity-50')}>
              <span className="font-label text-label-meta text-on-surface-variant shrink-0">{t('Music volume', 'Sauti ya muziki')}</span>
              <input type="range" min={0} max={100} step={5} value={volume} disabled={!prefs.music} onChange={(e) => setPrefs({ musicVolume: Number(e.target.value) / 100 })}
                className="flex-1 min-w-0 h-11 accent-primary" aria-valuetext={`${volume}%`} />
              <Mono as="span" className="w-10 text-right shrink-0">{volume}%</Mono>
            </label>

            <div className="border-t border-outline-variant">
              <Switch checked={prefs.speech} disabled={!voices.supported} onChange={(v) => { setPrefs({ speech: v }); if (!v) speaker.cancel() }} label={t('Spoken instructions', 'Maelekezo ya sauti')} description={t('Your device reads each step aloud. Separate from captions.', 'Kifaa chako husoma kila hatua kwa sauti. Hakihusiani na manukuu.')} />
              {!voices.supported && <Meta className="pb-step-2">{t('This browser cannot read text aloud. Instructions stay on screen.', 'Kivinjari hiki hakiwezi kusoma maandishi kwa sauti. Maelekezo yanabaki kwenye skrini.')}</Meta>}
              {voices.supported && prefs.speech && spoken.noSwahili && !prefs.speakEnglish && (
                <div role="status" className="pb-step-3 flex flex-col items-start gap-step-2">
                  <Meta>{t('No Kiswahili voice on this device — instructions stay on screen.', 'Hakuna sauti ya Kiswahili kwenye kifaa hiki — maelekezo yanabaki kwenye skrini.')}</Meta>
                  {voices.en && <Button variant="secondary" size="sm" onClick={() => setPrefs({ speakEnglish: true })}>{t('Speak in English instead', 'Soma kwa Kiingereza badala yake')}</Button>}
                </div>
              )}
              {voices.supported && prefs.speech && spoken.noSwahili && prefs.speakEnglish && spoken.lang && (
                <div className="flex flex-wrap items-center gap-x-step-3">
                  <Meta>{t('Speaking in English: this device has no Kiswahili voice.', 'Inasoma kwa Kiingereza: kifaa hiki hakina sauti ya Kiswahili.')}</Meta>
                  <TextButton onClick={() => { speaker.cancel(); setPrefs({ speakEnglish: false }) }}>{t('Stop speaking English', 'Acha kusoma kwa Kiingereza')}</TextButton>
                </div>
              )}
              {voices.supported && prefs.speech && !spoken.lang && !(spoken.noSwahili && !prefs.speakEnglish) && (
                <Meta className="pb-step-2">{t('No voice is installed for this language on this device — instructions stay on screen.', 'Hakuna sauti iliyosakinishwa kwa lugha hii kwenye kifaa hiki — maelekezo yanabaki kwenye skrini.')}</Meta>
              )}
              {prefs.speech && spoken.lang && (
                <div className="pb-step-3 flex flex-col gap-step-2">
                  <div className="flex flex-wrap items-center justify-between gap-step-2">
                    <Segmented label={t('Speaking rate', 'Kasi ya kusoma')} value={prefs.speechRate} onChange={(v) => setPrefs({ speechRate: v })} options={[{ id: 'slow', label: t('Slower', 'Polepole') }, { id: 'normal', label: t('Normal', 'Kawaida') }]} />
                    <Button variant="secondary" size="sm" icon={Repeat} disabled={muted} onClick={() => say(stepLine())}>{t('Repeat instruction', 'Rudia maelekezo')}</Button>
                  </div>
                  {muted && <Meta>{t('Mute is on, so nothing is spoken.', 'Sauti imezimwa, kwa hiyo hakuna kinachosemwa.')}</Meta>}
                  {said && <p className="font-body text-label-meta text-on-surface-variant"><span className="font-medium text-on-surface">{t('Spoken:', 'Imesemwa:')}</span> <span data-said>{said}</span></p>}
                </div>
              )}
            </div>

            <div className="border-t border-outline-variant">
              <Switch checked={voice} disabled={!listenSupported()} onChange={toggleVoice} label={t('Voice control', 'Amri za sauti')} description={t('Optional and off until you turn it on. Uses the microphone.', 'Si lazima, na zimezimwa hadi uziwashe. Hutumia kipaza sauti.')} />
              {!listenSupported() && <Meta className="pb-step-2">{t('This browser has no speech recognition, so voice control is not available here. Everything else works as usual.', 'Kivinjari hiki hakina utambuzi wa sauti, kwa hiyo amri za sauti hazipatikani hapa. Mengine yote yanafanya kazi kama kawaida.')}</Meta>}
              {micProblem === 'blocked' && <Meta className="pb-step-2">{t('The microphone is blocked for this site, so voice control was turned off. Allow it in your browser’s site settings to use it.', 'Kipaza sauti kimezuiwa kwa tovuti hii, kwa hiyo amri za sauti zimezimwa. Kiruhusu kwenye mipangilio ya kivinjari ili kuzitumia.')}</Meta>}
              {micProblem === 'failed' && <Meta className="pb-step-2">{t('Voice control stopped: the microphone or the speech service could not be reached.', 'Amri za sauti zimesimama: kipaza sauti au huduma ya utambuzi haikupatikana.')}</Meta>}
              {voice && mic.english && lang === 'sw' && <Meta className="pb-step-2">{t('This browser cannot listen in Kiswahili. Use the English commands.', 'Kivinjari hiki hakiwezi kusikiliza Kiswahili. Tumia amri za Kiingereza.')}</Meta>}
            </div>
          </section>

          <Notice icon={EyeOff}>{use3d
            ? t('Animated guide. Your movements are not being watched. It is an illustration and does not replace a demonstration from a health professional.', 'Mwongozo wa michoro hai. Mienendo yako haifuatiliwi. Ni mchoro tu na hauchukui nafasi ya maonyesho ya mtaalamu wa afya.')
            : photo ? t('Photo and written steps. Your movements are not being watched.', 'Picha na hatua zilizoandikwa. Mienendo yako haifuatiliwi.')
              : t('Written steps. Your movements are not being watched.', 'Hatua zilizoandikwa. Mienendo yako haifuatiliwi.')}</Notice>
        </aside>
      </main>

      <Dialog open={stopOpen} onClose={() => setStopOpen(false)} title={t('Session stopped', 'Mazoezi yamesimamishwa')}
        footer={<><Button variant="secondary" onClick={() => nav('/today')}>{t('Exit without saving', 'Ondoka bila kuhifadhi')}</Button><Button onClick={savePartial}>{t('Save partial session', 'Hifadhi sehemu ya mazoezi')}</Button></>}>
        <p className="font-body text-body-reading text-on-surface-variant">{t('The timer is stopped. Do you want to keep what you have done so far?', 'Kipima muda kimesimama. Ungependa kuhifadhi ulichofanya hadi sasa?')}</p>
        <Mono className="!text-on-surface">{mmss(elapsed)} {t('elapsed', 'zimepita')} · {stepLabel}</Mono>
        <Meta>{t('Close this window to go back; the session stays paused until you choose Continue.', 'Funga dirisha hili ili kurudi; mazoezi yatabaki yamesitishwa hadi uchague Endelea.')}</Meta>
      </Dialog>

      <Dialog open={intro} onClose={() => setIntro(false)} title={t('Before you turn on voice control', 'Kabla ya kuwasha amri za sauti')}
        footer={<><Button variant="secondary" onClick={() => setIntro(false)}>{l('cancel')}</Button><Button icon={Mic} onClick={() => { setPrefs({ voiceExplained: true }); setIntro(false); turnOnVoice() }}>{t('Turn on voice control', 'Washa amri za sauti')}</Button></>}>
        <p className="font-body text-body-reading">{t('Your browser will ask to use the microphone. While it is on you will see “Listening” at the top of the session, with a button to turn it off.', 'Kivinjari chako kitaomba kutumia kipaza sauti. Kikiwa kimewashwa utaona “Inasikiliza” juu ya mazoezi, pamoja na kitufe cha kukizima.')}</p>
        <VoicePrivacy />
        <CommandTable />
      </Dialog>
      <VoiceHelp open={help} onClose={() => setHelp(false)} />
    </div>
  )
}
