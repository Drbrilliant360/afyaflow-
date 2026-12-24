import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { CircleHelp, ClipboardList, Clock, CookingPot, Flag, History, LockKeyhole, PanelRightClose, PanelRightOpen, Plus, Send, ShieldAlert, Trash2, WifiOff, type LucideIcon } from 'lucide-react'
import { useStore, type ChatMessage } from '../../store'
import { useT } from '../../lib/i18n'
import { PHOTOS } from '../../lib/photos'
import { Button, ButtonLink, Card, Chip, cn, ConfirmDialog, Dialog, IconButton, Input, Meta, Notice, PageBanner, Pill, RowTitle, TextButton } from '../../ui'
import { ASK_PREFIX, EXAMPLE_QUESTION, respond, SOURCE_SEP, useAskHistory, type AskContext, type Conversation } from './responder'

type Kind = NonNullable<ChatMessage['kind']>
const URGENT_EN = 'Seek urgent medical care now. Do not wait for a message from the clinic.'
const URGENT_SW = 'Tafuta huduma ya dharura sasa. Usisubiri ujumbe kutoka kliniki.'

/** Ask: explains approved options and links to the screen where a change is confirmed. */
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
  const history = useAskHistory()
  const [text, setText] = useState('')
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
  useEffect(() => { if (count) endRef.current?.scrollIntoView({ block: 'nearest' }) }, [count])

  const ask = (raw: string) => {
    const q = raw.trim()
    if (!q || urgent) return
    const reply = respond(q, ctx)
    pushChat({ from: 'user', text: q })
    pushChat(reply)
    if (reply.kind === 'urgent') setUrgent(true)
    setPicked(null)
    setText('')
  }
  const submit = (e: FormEvent) => { e.preventDefault(); ask(text) }
  const act = (to: string) => (to.startsWith(ASK_PREFIX) ? ask(to.slice(ASK_PREFIX.length)) : nav(to))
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
      <Button variant="secondary" size="sm" icon={Plus} onClick={startNew} disabled={!chat.length || urgent}>{t('New conversation', 'Mazungumzo mapya')}</Button>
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
            <button type="button" disabled={urgent} onClick={() => open(c)} className="flex-1 min-w-0 min-h-[44px] text-left rounded-control font-label text-label-meta text-on-surface-variant hover:text-on-surface disabled:opacity-45">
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
        <PageBanner src={PHOTOS.beachWalk} position="object-[50%_52%]" sub={t('AfyaFlow can explain your plan. A clinician decides changes to treatment.', 'AfyaFlow inaweza kueleza ratiba yako. Mtaalamu wa afya ndiye anayeamua mabadiliko ya matibabu.')}>
          {chat.length ? t('Ask AfyaFlow', 'Uliza AfyaFlow') : t('What would help today?', 'Nini kitakusaidia leo?')}
        </PageBanner>
        <Button variant="secondary" size="sm" icon={History} className="xl:hidden self-start" aria-haspopup="dialog" onClick={() => setHistoryOpen(true)}>{t('Earlier conversations', 'Mazungumzo ya awali')}</Button>

        {!online && !urgent && (
          <Notice icon={WifiOff} role="status">{t('Offline. General education stays readable. Personalised guidance is withheld until you reconnect.', 'Huna mtandao. Elimu ya jumla inaendelea kusomeka. Ushauri unaokuhusu binafsi umesitishwa hadi urudi mtandaoni.')}</Notice>
        )}

        {chat.length > 0 && (
          <ol className="flex flex-col gap-step-4" aria-live="polite">
            {chat.map((m) => m.from === 'user'
              ? <li key={m.id} className="self-end max-w-[85%] rounded-panel rounded-br-tick bg-primary-container text-on-primary-container px-step-4 py-step-3 font-body text-body-reading"><span className="sr-only">{t('You asked:', 'Uliuliza:')} </span>{m.text}</li>
              : <Answer key={m.id} m={m} disabled={urgent && m.kind !== 'urgent'} onAct={act} selected={focused?.id === m.id}
                  onInspect={() => { setPicked(m.id); setInspector(true) }}
                  onReport={() => showToast(t('Report noted. This answer is flagged for review.', 'Taarifa imepokelewa. Jibu hili limewekwa alama ili lipitiwe.'))} />)}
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
            {!chat.length && (
              <div className="flex flex-col gap-step-3">
                <div className="flex flex-col gap-step-2" role="group" aria-label={t('Suggestions', 'Mapendekezo')}>
                  {suggestions.map((s) => (
                    <button key={s.text} type="button" onClick={() => ask(s.text)} className="pressable w-full min-h-[56px] px-step-4 rounded-control border border-outline-variant bg-surface text-left font-title text-title-row-mobile text-on-surface hover:bg-surface-container flex items-center gap-step-3"><s.icon className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><span className="min-w-0">{s.text}</span></button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-step-3">
                  <Meta>{t('New here?', 'Mgeni hapa?')}</Meta>
                  <TextButton onClick={() => ask(EXAMPLE_QUESTION)}>{t('Show example', 'Onyesha mfano')}</TextButton>
                </div>
              </div>
            )}
            <form onSubmit={submit} className="sticky bottom-[80px] rail:bottom-step-4 z-10 bg-canvas pt-step-2 flex flex-col gap-step-1">
              <div className="flex items-center gap-step-2">
                <label htmlFor="ask-input" className="sr-only">{t('Your question', 'Swali lako')}</label>
                <Input id="ask-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Ask in English or Kiswahili', 'Uliza kwa Kiingereza au Kiswahili')} autoComplete="off" maxLength={400} className="flex-1 min-w-0" />
                <Button type="submit" icon={Send} disabled={!text.trim()} className="shrink-0 !px-step-4">{t('Send', 'Tuma')}</Button>
              </div>
              <div className="flex items-center justify-between gap-step-3">
                <Meta>{t('Answers come from fixed, reviewed rules.', 'Majibu yanatokana na kanuni zilizopitiwa.')}</Meta>
                {chat.length > 0 && <TextButton icon={Trash2} onClick={() => setAsking('current')} className="shrink-0">{t('Clear conversation', 'Futa mazungumzo')}</TextButton>}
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
