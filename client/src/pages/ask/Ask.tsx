import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { CircleHelp, ClipboardList, Clock, CookingPot, Flag, History, ImagePlus, Info, LockKeyhole, Mic, PanelRightClose, PanelRightOpen, Plus, Send, ShieldAlert, Square, Trash2, TriangleAlert, WifiOff, X, type LucideIcon } from 'lucide-react'
import { useStore, type ChatMessage } from '../../store'
import { useT } from '../../lib/i18n'
import { PHOTOS } from '../../lib/photos'
import { ask as askApi, isApiError } from '../../lib/api'
import { canRecord, shrinkPhoto, toBase64 } from '../../lib/media'
import { mmss } from '../../lib/session'
import { Button, ButtonLink, Card, Chip, cn, ConfirmDialog, Dialog, IconButton, Input, Meta, Notice, PageBanner, Pill, RowTitle, Spinner, TextButton } from '../../ui'
import { ASK_PREFIX, EXAMPLE_QUESTION, respond, safetyReply, SOURCE_SEP, useAskHistory, type AskContext, type Conversation, type Reply } from './responder'
import { useVoiceNote, type VoiceNote } from './useVoiceNote'

type Kind = NonNullable<ChatMessage['kind']>
const URGENT_EN = 'Seek urgent medical care now. Do not wait for a message from the clinic.'
const URGENT_SW = 'Tafuta huduma ya dharura sasa. Usisubiri ujumbe kutoka kliniki.'
/** Longest side of a photo sent with a question, and the limits the Ask route enforces. */
const PHOTO_SIDE = 1280
const MAX_MEDIA_BYTES = 1_500_000
const MAX_VOICE_SECONDS = 30
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
interface Photo { blob: Blob; url: string }

/** The browser's own view of the connection. The store's `online` is the prototype's "simulate offline" switch. */
function useConnected() {
  const [connected, setConnected] = useState(() => navigator.onLine)
  useEffect(() => {
    const up = () => setConnected(true), down = () => setConnected(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [])
  return connected
}

/**
 * Ask: explains approved options and links to the screen where a change is confirmed.
 * The fixed rules in responder.ts always answer first. Only what they cannot place, and anything with a
 * photo or a voice note, goes to the AI route (prototype: Google Gemini's free tier), online and signed in.
 */
export default function Ask() {
  const t = useT(), nav = useNavigate()
  const lang = useStore((s) => s.lang)
  const chat = useStore((s) => s.chat)
  const online = useStore((s) => s.online)
  const urgent = useStore((s) => s.urgent)
  const account = useStore((s) => s.account)
  const assignedToday = useStore((s) => s.today.assigned)
  const recovery = useStore((s) => s.recovery)
  const pushChat = useStore((s) => s.pushChat)
  const clearChat = useStore((s) => s.clearChat)
  const setUrgent = useStore((s) => s.setUrgent)
  const hydrate = useStore((s) => s.hydrate)
  const showToast = useStore((s) => s.showToast)
  const member = useStore((s) => s.sessionUser?.role === 'member')
  const history = useAskHistory()
  const [text, setText] = useState('')
  /** Whether this server offers AI answers. Asked once per sign-in and connection; `off` hides the controls. */
  const [ai, setAi] = useState<'unknown' | 'on' | 'off'>('unknown')
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [voice, setVoice] = useState<VoiceNote | null>(null)
  const [preparing, setPreparing] = useState(false)
  /** The question on its way to the AI route, shown until its answer arrives. */
  const [pending, setPending] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const alive = useRef(true)
  const recorder = useVoiceNote(MAX_VOICE_SECONDS, (v) => { setVoice((old) => { if (old) URL.revokeObjectURL(old.url); return v }); setNote(null) })
  const [historyOpen, setHistoryOpen] = useState(false)
  const [inspector, setInspector] = useState(true)
  const [picked, setPicked] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const planLinked = account === 'neema' && recovery.status !== 'none'
  const ctx: AskContext = {
    lang, online, planLinked,
    assigned: planLinked || assignedToday,
    exerciseCount: recovery.exercises.length,
    nextReview: planLinked ? recovery.nextReview || null : null,
  }
  const answers = chat.filter((m) => m.from === 'afya')
  const focused = answers.find((m) => m.id === picked) ?? answers[answers.length - 1]
  const count = chat.length
  useEffect(() => { if (count || pending) endRef.current?.scrollIntoView({ block: 'nearest' }) }, [count, pending])

  const connected = useConnected()
  const reachable = online && connected && member
  useEffect(() => {
    if (!reachable) { setAi('unknown'); return }
    let current = true
    askApi.status().then((s) => { if (current) setAi(s.available ? 'on' : 'off') }).catch(() => { if (current) setAi('off') })
    return () => { current = false }
  }, [reachable])
  const aiOn = reachable && ai === 'on'
  const recording = recorder.state.is === 'recording'
  const busy = pending !== null

  const dropPhoto = () => setPhoto((p) => { if (p) URL.revokeObjectURL(p.url); return null })
  const dropVoice = () => setVoice((v) => { if (v) URL.revokeObjectURL(v.url); return null })
  // Attachments never outlive the screen, a lost connection or a warning sign.
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => { if (!aiOn || urgent) { dropPhoto(); dropVoice(); if (recording) recorder.stop() } }, [aiOn, urgent])
  const urls = useRef<string[]>([])
  urls.current = [photo?.url, voice?.url].filter((x): x is string => !!x)
  useEffect(() => () => { urls.current.forEach((x) => URL.revokeObjectURL(x)) }, [])

  const pickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setNote(null)
    if (!file.type.startsWith('image/')) { setNote(t('Choose a photo.', 'Chagua picha.')); return }
    setPreparing(true)
    let blob = await shrinkPhoto(file, PHOTO_SIDE, 0.8)
    if (blob.size > MAX_MEDIA_BYTES) blob = await shrinkPhoto(file, PHOTO_SIDE, 0.55)
    if (!alive.current) return
    setPreparing(false)
    if (!PHOTO_TYPES.includes(blob.type) || blob.size > MAX_MEDIA_BYTES) { setNote(t('This photo could not be prepared. Try a JPEG or PNG photo.', 'Picha hii haikuweza kuandaliwa. Jaribu picha ya JPEG au PNG.')); return }
    setPhoto((old) => { if (old) URL.revokeObjectURL(old.url); return { blob, url: URL.createObjectURL(blob) } })
  }

  const finish = (asked: string, reply: Reply) => {
    pushChat({ from: 'user', text: asked })
    pushChat(reply)
    if (reply.kind === 'urgent') setUrgent(true)
    setPicked(null)
  }

  const ask = async (raw: string) => {
    const q = raw.trim()
    const withPhoto = aiOn ? photo : null, withVoice = aiOn ? voice : null
    if ((!q && !withPhoto && !withVoice) || urgent || busy || recording) return
    setNote(null)
    // The fixed rules always go first: a warning sign, a change to prescribed care, the offline
    // answer and the scripted answers never leave this device.
    const rules = q ? respond(q, ctx) : null
    const ruled = rules !== null && rules.kind !== 'clarify'
    const safety = rules?.kind === 'urgent' || rules?.kind === 'restricted' || rules?.kind === 'offline'
    if (rules && (safety || !aiOn || (ruled && !withPhoto && !withVoice))) {
      finish(q, rules)
      setText('')
      dropPhoto(); dropVoice()
      return
    }
    if (!aiOn) return

    const photoTag = t('Photo attached', 'Picha imeambatishwa'), voiceTag = t('Voice note', 'Ujumbe wa sauti')
    const asked = (heard?: string) => [q, heard ?? (withVoice ? voiceTag : ''), withPhoto ? (q || withVoice ? `(${photoTag.toLowerCase()})` : photoTag) : ''].filter(Boolean).join(' ')
    setPending(asked())
    setText('')
    try {
      const r = await askApi.send({
        lang,
        ...(q ? { text: q } : {}),
        ...(withPhoto ? { image: { mime: withPhoto.blob.type, data: await toBase64(withPhoto.blob) } } : {}),
        ...(withVoice ? { audio: { mime: 'audio/wav', data: await toBase64(withVoice.wav) } } : {}),
      })
      // Urgent and restricted come back in fixed wording (shared/safety.ts) and look like the rules' own.
      const reply: Reply = r.kind === 'urgent' ? safetyReply('urgent', r.lang === 'sw', ctx)
        : r.kind === 'restricted' ? { ...safetyReply('restricted', r.lang === 'sw', ctx), text: r.text }
        : { from: 'afya', kind: r.kind, text: r.text, source: r.by === 'model' ? [t('AI-generated general information', 'Taarifa za jumla zilizotengenezwa na AI'), t('Gemini (prototype)', 'Gemini (majaribio)'), t('not reviewed by a clinician', 'hazijapitiwa na mtaalamu wa afya')].join(SOURCE_SEP) : undefined }
      // A voice note is shown as the words that were heard.
      finish(asked(withVoice ? r.transcript : undefined), reply)
      dropPhoto(); dropVoice()
    } catch (e) {
      const limited = isApiError(e) && e.status === 429
      if (isApiError(e) && e.code === 'ai_unavailable') setAi('off')
      const busyNote = t('AI answers are busy; try again in a minute.', 'Majibu ya AI yana shughuli nyingi; jaribu tena baada ya dakika moja.')
      if (withPhoto || withVoice) {
        // Nothing was answered: the question and its attachment stay in the composer to send again.
        if (alive.current) {
          setText(q)
          setNote(limited ? busyNote : isApiError(e) && e.status === 400
            ? t('That photo or voice note was not accepted. Remove it and try another.', 'Picha au ujumbe huo wa sauti haukukubaliwa. Uondoe kisha ujaribu mwingine.')
            : t('Not sent: the AI service could not be reached. Try again.', 'Haijatumwa: huduma ya AI haikupatikana. Jaribu tena.'))
        }
      } else if (rules) {
        // Typed questions fall back to the rules' own answer, quietly.
        finish(q, rules)
        if (limited && alive.current) setNote(busyNote)
      }
    } finally {
      if (alive.current) setPending(null)
    }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); void ask(text) }
  const act = (to: string) => { if (to.startsWith(ASK_PREFIX)) void ask(to.slice(ASK_PREFIX.length)); else void nav(to) }
  /** Waiting for a yes before deleting: the open conversation, or an earlier one by id. */
  const [asking, setAsking] = useState<string | null>(null)
  const startNew = () => { history.archive(chat); clearChat(); setPicked(null); setHistoryOpen(false) }
  const open = (c: Conversation) => { history.archive(chat); hydrate({ chat: c.messages }); setPicked(null); setHistoryOpen(false) }
  const suggestions: { text: string; icon: LucideIcon }[] = [
    { text: t('I only have ten minutes', 'Nina dakika kumi tu'), icon: Clock },
    { text: t('What can I cook with rice?', 'Naweza kupika nini kwa wali?'), icon: CookingPot },
    { text: t('Show my assigned exercises', 'Onyesha mazoezi niliyopangiwa'), icon: ClipboardList },
  ]

  const historyList = (
    <div className="flex flex-col gap-step-2">
      <Button variant="secondary" size="sm" icon={Plus} onClick={startNew} disabled={!chat.length || urgent || busy}>{t('New conversation', 'Mazungumzo mapya')}</Button>
      {!chat.length && !history.items.length && <Meta>{t('Conversations you start are listed here, on this device only.', 'Mazungumzo unayoanzisha yataorodheshwa hapa, kwenye kifaa hiki tu.')}</Meta>}
      <ul className="flex flex-col divide-y divide-outline-variant">
        {chat.length > 0 && (
          <li className="py-step-3 flex flex-col gap-step-1" aria-current="true">
            <Pill tone="teal">{t('Open now', 'Yamefunguliwa sasa')}</Pill>
            <p className="font-label text-label-meta text-on-surface line-clamp-2">{chat.find((m) => m.from === 'user')?.text}</p>
          </li>
        )}
        {history.items.filter((c) => c.id !== chat[0]?.id).map((c) => (
          <li key={c.id} className="py-step-1 flex items-center gap-step-1">
            <button type="button" disabled={urgent || busy} onClick={() => open(c)} className="flex-1 min-w-0 min-h-[44px] text-left rounded-control font-label text-label-meta text-on-surface-variant hover:text-on-surface disabled:opacity-45">
              <span className="line-clamp-2">{c.title}</span>
            </button>
            <IconButton icon={Trash2} label={t('Delete conversation', 'Futa mazungumzo')} className="border-0 bg-transparent" onClick={() => setAsking(c.id)} />
          </li>
        ))}
      </ul>
    </div>
  )

  return (
    <div className={cn('grid grid-cols-1 gap-step-5 xl:gap-step-6 items-start', inspector ? 'xl:grid-cols-[208px_minmax(0,720px)_248px]' : 'xl:grid-cols-[208px_minmax(0,720px)_44px]')}>
      <aside aria-label={t('Conversation history', 'Historia ya mazungumzo')} className="hidden xl:flex flex-col gap-step-3 sticky top-[104px]">
        <RowTitle as="h2">{t('History', 'Historia')}</RowTitle>
        {historyList}
      </aside>

      <section aria-label={t('Conversation', 'Mazungumzo')} className="w-full max-w-form mx-auto xl:mx-0 flex flex-col gap-step-5">
        <PageBanner src={PHOTOS.beachWalk} position="object-[50%_43%]" sub={t('AfyaFlow can explain your plan. A clinician decides changes to treatment.', 'AfyaFlow inaweza kueleza ratiba yako. Mtaalamu wa afya ndiye anayeamua mabadiliko ya matibabu.')}>
          {chat.length ? t('Ask AfyaFlow', 'Uliza AfyaFlow') : t('What would help today?', 'Nini kitakusaidia leo?')}
        </PageBanner>
        <Button variant="secondary" size="sm" icon={History} className="xl:hidden self-start" aria-haspopup="dialog" onClick={() => setHistoryOpen(true)}>{t('Earlier conversations', 'Mazungumzo ya awali')}</Button>

        {!online && !urgent && (
          <Notice icon={WifiOff} role="status">{t('Offline. General education stays readable. Personalised guidance is withheld until you reconnect.', 'Huna mtandao. Elimu ya jumla inaendelea kusomeka. Ushauri unaokuhusu binafsi umesitishwa hadi urudi mtandaoni.')}</Notice>
        )}

        {aiOn && !urgent && (
          <Notice icon={Info}>
            <p>{t('Prototype: AI answers use Google Gemini\'s free tier. Do not enter real health details — messages may be reviewed to improve Google\'s services.', 'Majaribio: majibu ya AI yanatumia kiwango cha bure cha Google Gemini. Usiandike taarifa halisi za afya — ujumbe unaweza kupitiwa ili kuboresha huduma za Google.')}</p>
            <p className="mt-step-1">{t('Fixed, reviewed rules still answer first. AfyaFlow does not keep your photo or recording.', 'Kanuni zilizopitiwa bado hujibu kwanza. AfyaFlow haihifadhi picha wala rekodi yako.')}</p>
          </Notice>
        )}

        {(chat.length > 0 || pending !== null) && (
          <ol className="flex flex-col gap-step-4" aria-live="polite">
            {chat.map((m) => m.from === 'user'
              ? <li key={m.id} className="self-end max-w-[85%] rounded-panel rounded-br-tick bg-primary-container text-on-primary-container px-step-4 py-step-3 font-body text-body-reading"><span className="sr-only">{t('You asked:', 'Uliuliza:')} </span>{m.text}</li>
              : <Answer key={m.id} m={m} disabled={urgent && m.kind !== 'urgent'} onAct={act} selected={focused?.id === m.id}
                  onInspect={() => { setPicked(m.id); setInspector(true) }}
                  onReport={() => showToast(t('Report noted. This answer is flagged for review.', 'Taarifa imepokelewa. Jibu hili limewekwa alama ili lipitiwe.'))} />)}
            {pending !== null && (
              <>
                <li className="self-end max-w-[85%] rounded-panel rounded-br-tick bg-primary-container text-on-primary-container px-step-4 py-step-3 font-body text-body-reading break-words"><span className="sr-only">{t('You asked:', 'Uliuliza:')} </span>{pending}</li>
                <li role="status" className="self-start rounded-panel rounded-bl-tick border border-outline-variant bg-surface px-step-4 py-step-3 flex items-center gap-step-2 font-label text-label-meta text-on-surface-variant"><Spinner className="!w-4 !h-4" />{t('Preparing an answer…', 'Jibu linaandaliwa…')}</li>
              </>
            )}
          </ol>
        )}
        <div ref={endRef} />

        {urgent ? (
          <Notice tone="urgent" icon={ShieldAlert} role="alert" className="p-step-5">
            <p className="font-title text-title-row-mobile md:text-title-row">{t(URGENT_EN, URGENT_SW)}</p>
            <p className="mt-step-2">{t('Ask is paused while a warning sign is active. It cannot assess symptoms.', 'Uliza imesitishwa wakati dalili ya hatari ipo. Haiwezi kutathmini dalili.')}</p>
            <ButtonLink to="/recovery/help?urgent=1" variant="secondary" size="sm" className="mt-step-3">{t('View emergency options', 'Angalia msaada wa dharura')}</ButtonLink>
          </Notice>
        ) : (
          <>
            {!chat.length && pending === null && (
              <div className="flex flex-col gap-step-3">
                <div className="flex flex-col gap-step-2" role="group" aria-label={t('Suggestions', 'Mapendekezo')}>
                  {suggestions.map((s) => (
                    <button key={s.text} type="button" onClick={() => void ask(s.text)} className="pressable w-full min-h-[56px] px-step-4 rounded-control border border-outline-variant bg-surface text-left font-title text-title-row-mobile text-on-surface hover:bg-surface-container flex items-center gap-step-3"><s.icon className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><span className="min-w-0">{s.text}</span></button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-step-3">
                  <Meta>{t('New here?', 'Mgeni hapa?')}</Meta>
                  <TextButton onClick={() => void ask(EXAMPLE_QUESTION)}>{t('Show example', 'Onyesha mfano')}</TextButton>
                </div>
              </div>
            )}
            <form onSubmit={submit} className="sticky bottom-[80px] rail:bottom-step-4 z-10 bg-canvas pt-step-2 flex flex-col gap-step-2">
              {note && <p role="status" className="flex items-start gap-step-2 font-label text-label-meta text-warn"><TriangleAlert className="w-4 h-4 shrink-0 mt-[2px]" strokeWidth={1.75} aria-hidden /><span className="min-w-0">{note}</span></p>}
              {aiOn && (photo || voice) && (
                <ul className="flex flex-col gap-step-2" aria-label={t('Attached to your question', 'Vilivyoambatishwa kwenye swali lako')}>
                  {photo && (
                    <li className="flex items-center gap-step-3 rounded-control border border-outline-variant bg-surface p-step-2">
                      <img src={photo.url} alt={t('The photo you attached', 'Picha uliyoambatisha')} className="w-[56px] h-[56px] shrink-0 rounded-control object-cover" />
                      <Meta className="flex-1 min-w-0">{t('Photo ready to send', 'Picha iko tayari kutumwa')}</Meta>
                      <IconButton icon={X} label={t('Remove photo', 'Ondoa picha')} disabled={busy} onClick={dropPhoto} />
                    </li>
                  )}
                  {voice && (
                    <li className="flex items-center gap-step-2 rounded-control border border-outline-variant bg-surface p-step-2">
                      <audio controls src={voice.url} aria-label={t(`Your voice note, ${Math.round(voice.seconds)} seconds`, `Ujumbe wako wa sauti, sekunde ${Math.round(voice.seconds)}`)} className="flex-1 min-w-0 w-full h-[44px]" />
                      <IconButton icon={X} label={t('Remove voice note', 'Ondoa ujumbe wa sauti')} disabled={busy} onClick={dropVoice} />
                    </li>
                  )}
                </ul>
              )}
              <div className="flex items-center gap-step-2">
                <label htmlFor="ask-input" className="sr-only">{t('Your question', 'Swali lako')}</label>
                <Input id="ask-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Ask in English or Kiswahili', 'Uliza kwa Kiingereza au Kiswahili')} autoComplete="off" maxLength={400} className="flex-1 min-w-0" />
                <Button type="submit" icon={Send} busy={busy} disabled={recording || preparing || (!text.trim() && !(aiOn && (photo || voice)))} className="shrink-0 !px-step-4">{t('Send', 'Tuma')}</Button>
              </div>
              {aiOn && (
                <div className="flex flex-wrap items-center gap-step-2">
                  <input ref={fileInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void pickPhoto(e)} />
                  <Button size="sm" variant="secondary" icon={ImagePlus} busy={preparing} disabled={busy || recording} onClick={() => fileInput.current?.click()}>{photo ? t('Change photo', 'Badili picha') : t('Add photo', 'Ongeza picha')}</Button>
                  {/* Busy, not disabled, while the browser asks for the microphone: the button keeps focus, so the same key stops the recording. */}
                  {canRecord() && (
                    <Button size="sm" variant="secondary" icon={recording ? Square : Mic} aria-pressed={recording} busy={recorder.state.is === 'asking' || recorder.state.is === 'preparing'} disabled={busy || preparing}
                      onClick={() => { setNote(null); if (recording) recorder.stop(); else void recorder.start() }}>
                      {recording ? t('Stop recording', 'Acha kurekodi') : voice ? t('Record again', 'Rekodi tena') : t('Voice note', 'Ujumbe wa sauti')}
                    </Button>
                  )}
                  {recorder.state.is === 'recording' && (
                    <p className="inline-flex items-center gap-step-2 font-mono text-mono-data tnum text-on-surface">
                      <span className="w-2.5 h-2.5 rounded-full bg-danger" aria-hidden />
                      <span className="sr-only">{t('Recording.', 'Inarekodi.')} </span>
                      <span role="timer">{mmss(recorder.state.seconds)} / {mmss(MAX_VOICE_SECONDS)}</span>
                    </p>
                  )}
                </div>
              )}
              <p className="sr-only" role="status">{recording ? t(`Recording started. It stops by itself after ${MAX_VOICE_SECONDS} seconds.`, `Kurekodi kumeanza. Kutaacha kwenyewe baada ya sekunde ${MAX_VOICE_SECONDS}.`) : voice ? t('Voice note ready to send.', 'Ujumbe wa sauti uko tayari kutumwa.') : ''}</p>
              {aiOn && (recorder.state.is === 'denied' || recorder.state.is === 'nomic' || recorder.state.is === 'failed') && (
                <p role="alert" className="flex items-start gap-step-2 font-label text-label-meta text-danger"><TriangleAlert className="w-4 h-4 shrink-0 mt-[2px]" strokeWidth={1.75} aria-hidden />
                  <span className="min-w-0">
                    {recorder.state.is === 'denied' ? t('The microphone is blocked for this site. Allow it in your browser settings, or type your question.', 'Kipaza sauti kimezuiwa kwa tovuti hii. Kiruhusu kwenye mipangilio ya kivinjari chako, au andika swali lako.')
                      : recorder.state.is === 'nomic' ? t('No microphone was found on this device. Type your question instead.', 'Hakuna kipaza sauti kilichopatikana kwenye kifaa hiki. Andika swali lako badala yake.')
                        : t('That recording could not be used. Try again, or type your question.', 'Rekodi hiyo haikuweza kutumika. Jaribu tena, au andika swali lako.')}
                  </span>
                </p>
              )}
              {!aiOn && (!online || !connected || !member || ai === 'off') && (
                <Meta>
                  {!online || !connected ? t('Photos, voice notes and AI answers are off while you are offline.', 'Picha, ujumbe wa sauti na majibu ya AI vimezimwa ukiwa huna mtandao.')
                    : !member ? t('Sign in to add a photo or a voice note and to get AI answers.', 'Ingia ili kuongeza picha au ujumbe wa sauti na kupata majibu ya AI.')
                      : t('Photos, voice notes and AI answers are not available on this server.', 'Picha, ujumbe wa sauti na majibu ya AI havipatikani kwenye seva hii.')}
                </Meta>
              )}
              <div className="flex items-center justify-between gap-step-3">
                <Meta>{aiOn ? t('Rules answer first, then Gemini (prototype).', 'Kanuni hujibu kwanza, kisha Gemini (majaribio).') : t('Answers come from fixed, reviewed rules.', 'Majibu yanatokana na kanuni zilizopitiwa.')}</Meta>
                {chat.length > 0 && <TextButton icon={Trash2} disabled={busy} onClick={() => setAsking('current')} className="shrink-0">{t('Clear conversation', 'Futa mazungumzo')}</TextButton>}
              </div>
            </form>
          </>
        )}
      </section>

      <aside aria-label={t('Used for this answer', 'Vilivyotumika kwa jibu hili')} className="hidden xl:flex flex-col gap-step-3 sticky top-[104px]">
        <IconButton icon={inspector ? PanelRightClose : PanelRightOpen} label={inspector ? t('Hide sources', 'Ficha vyanzo') : t('Used for this answer', 'Vilivyotumika kwa jibu hili')} aria-expanded={inspector} onClick={() => setInspector(!inspector)} className="self-end" />
        {inspector && (
          <Card className="!p-step-4 flex flex-col gap-step-3">
            <RowTitle as="h2">{t('Used for this answer', 'Vilivyotumika kwa jibu hili')}</RowTitle>
            {focused ? <Sources m={focused} /> : <Meta>{t('Sources appear here after an answer.', 'Vyanzo vitaonekana hapa baada ya jibu.')}</Meta>}
          </Card>
        )}
      </aside>

      <Dialog side open={historyOpen} onClose={() => setHistoryOpen(false)} title={t('Conversation history', 'Historia ya mazungumzo')}>{historyList}</Dialog>
      <ConfirmDialog open={!!asking} onClose={() => setAsking(null)} title={t('Delete this conversation?', 'Futa mazungumzo haya?')} confirm={t('Delete conversation', 'Futa mazungumzo')} cancel={t('Keep it', 'Yaache')}
        onConfirm={() => { if (asking === 'current') { clearChat(); setPicked(null) } else if (asking) history.remove(asking); showToast(t('Conversation deleted', 'Mazungumzo yamefutwa')) }}>
        {t('The questions and answers are removed and cannot be brought back.', 'Maswali na majibu yataondolewa na hayawezi kurejeshwa.')}
      </ConfirmDialog>
    </div>
  )
}

function Sources({ m }: { m: ChatMessage }) {
  const t = useT()
  if (!m.source) return <Meta>{t('No personal data or catalogue entry was used for this answer.', 'Hakuna taarifa binafsi wala orodha iliyotumika kwa jibu hili.')}</Meta>
  return (
    <ul className="flex flex-col gap-step-1 font-label text-label-meta text-on-surface-variant list-disc pl-step-5">
      {m.source.split(SOURCE_SEP).map((s) => <li key={s}>{s}</li>)}
    </ul>
  )
}

function Answer({ m, onAct, onReport, onInspect, selected, disabled }: { m: ChatMessage; onAct: (to: string) => void; onReport: () => void; onInspect: () => void; selected: boolean; disabled: boolean }) {
  const t = useT()
  const kind: Kind = m.kind ?? 'answer'
  const label: Record<Exclude<Kind, 'answer'>, { icon: LucideIcon; text: string }> = {
    clarify: { icon: CircleHelp, text: t('One question first', 'Swali moja kwanza') },
    restricted: { icon: LockKeyhole, text: t('Clinician review needed', 'Mapitio ya mtaalamu yanahitajika') },
    urgent: { icon: ShieldAlert, text: t('Warning sign', 'Dalili ya hatari') },
    offline: { icon: WifiOff, text: t('Offline', 'Bila mtandao') },
  }
  const tag = kind === 'answer' ? null : label[kind]
  const isUrgent = kind === 'urgent'
  return (
    <li className={cn('enter self-start w-full md:max-w-[92%] rounded-panel rounded-bl-[6px] border p-step-4 flex flex-col gap-step-3', isUrgent ? 'bg-ink border-ink text-on-ink' : cn('bg-surface', selected ? 'xl:border-primary border-outline-variant' : 'border-outline-variant'))}>
      <span className="sr-only">AfyaFlow: </span>
      {tag && <span className="self-start"><Pill tone={kind === 'restricted' ? 'warn' : 'neutral'} icon={tag.icon}>{tag.text}</Pill></span>}
      <p className={cn('font-body text-body-reading', isUrgent && 'font-semibold')}>{m.text}</p>
      {m.actions && m.actions.length > 0 && (
        <div className="flex flex-wrap gap-step-2">
          {m.actions.map((a) => kind === 'clarify'
            ? <Chip key={a.label} disabled={disabled} onClick={() => onAct(a.to)}>{a.label}</Chip>
            : <Button key={a.label} size="sm" variant="secondary" disabled={disabled} onClick={() => onAct(a.to)}>{a.label}</Button>)}
        </div>
      )}
      {kind === 'answer' && m.actions?.some((a) => a.to === '/today/edit') && <Meta>{t('Nothing changes until you confirm on the next screen.', 'Hakuna kinachobadilika hadi uthibitishe kwenye ukurasa unaofuata.')}</Meta>}
      {!isUrgent && (
        <div className="flex flex-wrap items-start justify-between gap-x-step-4 border-t border-outline-variant pt-step-1">
          <details className="xl:hidden min-w-0">
            <summary className="min-h-[44px] inline-flex items-center cursor-pointer font-label text-label-meta text-primary underline underline-offset-4 rounded-control">{t('Used for this answer', 'Vilivyotumika kwa jibu hili')}</summary>
            <div className="pb-step-2"><Sources m={m} /></div>
          </details>
          <TextButton className="hidden xl:inline-flex" aria-pressed={selected} onClick={onInspect}>{t('Used for this answer', 'Vilivyotumika kwa jibu hili')}</TextButton>
          <TextButton icon={Flag} onClick={onReport}>{t('Report an issue', 'Ripoti tatizo')}</TextButton>
        </div>
      )}
    </li>
  )
}
