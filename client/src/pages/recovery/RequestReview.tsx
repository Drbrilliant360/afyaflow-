import { useState, type FormEvent } from 'react'
import { ArrowLeft, Building2, ClipboardList, RotateCw, Send, ShieldAlert, WifiOff } from 'lucide-react'
import { useStore } from '../../store'
import { pick, useT } from '../../lib/i18n'
import { CLINIC } from '../../data/demo'
import { sessionTitle } from '../../lib/session'
import { Button, ButtonLink, Card, Checkbox, Field, FieldError, focusFirstInvalid, Meta, Mono, Notice, PageTitle, RowTitle, Select, Textarea, TextLink } from '../../ui'
import { DELIVERY, fmtDate } from './status'

// Stored in English so the clinic workspace reads one consistent vocabulary.
const CHANGED = [
  { en: 'Pain increased', sw: 'Maumivu yameongezeka' },
  { en: 'New swelling or stiffness', sw: 'Uvimbe au ukakamavu mpya' },
  { en: 'Too difficult to complete', sw: 'Ni vigumu mno kumaliza' },
  { en: 'Instructions are unclear', sw: 'Maelekezo hayaeleweki' },
  { en: 'Something else', sw: 'Jambo jingine' },
]
const NOTICED = [
  { en: 'Today', sw: 'Leo' },
  { en: 'Yesterday', sw: 'Jana' },
  { en: 'Earlier this week', sw: 'Mapema wiki hii' },
  { en: 'More than a week ago', sw: 'Zaidi ya wiki moja iliyopita' },
]

/** Request review. A receipt is never medical clearance; the inbox is never an emergency service. */
export default function RequestReview() {
  const t = useT()
  const lang = useStore((s) => s.lang)
  const account = useStore((s) => s.account)
  const online = useStore((s) => s.online)
  const urgent = useStore((s) => s.urgent)
  const today = useStore((s) => s.today)
  const exercises = useStore((s) => s.recovery.exercises)
  const reviews = useStore((s) => s.reviews)
  const addReview = useStore((s) => s.addReview)
  const updateReview = useStore((s) => s.updateReview)
  const activities = account === 'neema' ? exercises.map((e) => e.name) : [sessionTitle(today, 'en')]
  const [activity, setActivity] = useState(activities[0] ?? '')
  const [changed, setChanged] = useState('')
  const [noticed, setNoticed] = useState('')
  const [note, setNote] = useState('')
  const [consent, setConsent] = useState(false)
  const [tried, setTried] = useState(false)
  const [sentId, setSentId] = useState<string | null>(null)
  const sent = reviews.find((r) => r.id === sentId)
  const emergency = t('This inbox is not monitored for emergencies.', 'Kikasha hiki hakifuatiliwi kwa ajili ya dharura.')
  const receipt = t('A message receipt is never medical clearance.', 'Uthibitisho wa kupokelewa kwa ujumbe si ruhusa ya kitabibu.')

  if (urgent) {
    return (
      <div className="max-w-form flex flex-col gap-step-5">
        <PageTitle>{t('Request review', 'Omba mapitio')}</PageTitle>
        <Notice tone="urgent" icon={ShieldAlert} role="alert" className="p-step-5">
          <p className="font-title text-title-row-mobile md:text-title-row">{t('Seek urgent medical care now. Do not wait for a message from the clinic.', 'Tafuta huduma ya dharura sasa. Usisubiri ujumbe kutoka kliniki.')}</p>
          <p className="mt-step-2">{emergency}</p>
          <ButtonLink to="/recovery/help?urgent=1" variant="secondary" size="sm" className="mt-step-3">{t('View emergency options', 'Angalia msaada wa dharura')}</ButtonLink>
        </Notice>
      </div>
    )
  }

  if (sent) {
    const d = DELIVERY[sent.status]
    return (
      <div className="max-w-form flex flex-col gap-step-5">
        <PageTitle>{t('Request review', 'Omba mapitio')}</PageTitle>
        <Card className="enter flex flex-col gap-step-4" aria-live="polite">
          <div className="flex items-start gap-step-3">
            <d.icon className="w-7 h-7 shrink-0 text-primary mt-[2px]" strokeWidth={1.75} aria-hidden />
            <div className="flex flex-col gap-step-1 min-w-0">
              <RowTitle as="h2">{pick(lang, d.label)}</RowTitle>
              <p className="font-body text-body-reading text-on-surface-variant">{pick(lang, d.detail)}</p>
              <Mono>{sent.activity} · {fmtDate(sent.createdAt, lang, true)} EAT</Mono>
            </div>
          </div>
          {sent.status === 'reviewed' && sent.decision && <Notice icon={ClipboardList} tone="teal">{t('Clinician note:', 'Maelezo ya mtaalamu:')} {sent.decision}</Notice>}
          {sent.status === 'failed' && <Button variant="secondary" icon={RotateCw} className="self-start" onClick={() => updateReview(sent.id, { status: online ? 'delivered' : 'queued' })}>{t('Retry', 'Jaribu tena')}</Button>}
          <div className="flex flex-col gap-step-1 border-t border-outline-variant pt-step-3">
            <Meta>{CLINIC.name} · {t('replies', 'hujibu')} {pick(lang, CLINIC.hours)}</Meta>
            <Meta>{receipt}</Meta>
          </div>
          <Notice icon={ShieldAlert}>{emergency}</Notice>
          <div className="flex flex-col sm:flex-row gap-step-2">
            <ButtonLink to="/recovery" icon={ArrowLeft}>{t('Back to Recovery', 'Rudi Urejeshaji wa afya')}</ButtonLink>
            <Button variant="secondary" onClick={() => { setSentId(null); setChanged(''); setNoticed(''); setNote(''); setConsent(false); setTried(false) }}>{t('Send another request', 'Tuma ombi jingine')}</Button>
          </div>
        </Card>
      </div>
    )
  }

  const valid = !!activity && !!changed && !!noticed && consent
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!valid) { focusFirstInvalid(); return }
    setSentId(addReview({ patient: account, activity, changed, noticed, note: note.trim() }))
  }
  const required = t('Choose one.', 'Chagua moja.')

  return (
    <form onSubmit={submit} noValidate className="max-w-form flex flex-col gap-step-5">
      <TextLink to="/recovery" icon={ArrowLeft} className="self-start">{t('Recovery', 'Urejeshaji wa afya')}</TextLink>
      <PageTitle sub={t('Tell your clinician what changed. They decide whether your plan should change.', 'Mwambie mtaalamu wako kilichobadilika. Yeye ndiye anayeamua kama mpango wako ubadilike.')}>{t('Request review', 'Omba mapitio')}</PageTitle>
      <Notice icon={ShieldAlert}>
        {emergency}{' '}
        <TextLink to="/recovery/help?urgent=1" className="!min-h-[44px]">{t('View emergency options', 'Angalia msaada wa dharura')}</TextLink>
      </Notice>

      <Card className="flex flex-col gap-step-4">
        <Field label={t('Assigned activity', 'Zoezi ulilopangiwa')} htmlFor="rv-activity">
          <Select id="rv-activity" value={activity} onChange={(e) => setActivity(e.target.value)}>
            {activities.map((a) => <option key={a} value={a}>{a}</option>)}
          </Select>
        </Field>
        <Field label={t('What changed?', 'Nini kimebadilika?')} htmlFor="rv-changed" error={tried && !changed ? required : undefined}>
          <Select id="rv-changed" value={changed} onChange={(e) => setChanged(e.target.value)}>
            <option value="">{t('Select', 'Chagua')}</option>
            {CHANGED.map((c) => <option key={c.en} value={c.en}>{pick(lang, c)}</option>)}
          </Select>
        </Field>
        <Field label={t('When did you notice it?', 'Uligundua lini?')} htmlFor="rv-noticed" error={tried && !noticed ? required : undefined}>
          <Select id="rv-noticed" value={noticed} onChange={(e) => setNoticed(e.target.value)}>
            <option value="">{t('Select', 'Chagua')}</option>
            {NOTICED.map((c) => <option key={c.en} value={c.en}>{pick(lang, c)}</option>)}
          </Select>
        </Field>
        <Field label={t('Note', 'Maelezo')} optional={t('optional', 'si lazima')} htmlFor="rv-note" hint={t('Your clinic reads this as you wrote it.', 'Kliniki yako itasoma haya jinsi ulivyoandika.')}>
          <Textarea id="rv-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Field>
      </Card>

      <Card className="flex flex-col gap-step-3">
        <div className="flex items-start gap-step-3">
          <Building2 className="w-6 h-6 shrink-0 text-primary mt-[2px]" strokeWidth={1.75} aria-hidden />
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-step-3 flex-1 min-w-0">
            <div><dt className="font-label text-label-meta text-on-surface-variant">{t('Goes to', 'Inatumwa kwa')}</dt><dd className="font-label text-label-control">{CLINIC.name} · {CLINIC.physio}</dd></div>
            <div><dt className="font-label text-label-meta text-on-surface-variant">{t('Response hours', 'Saa za kujibu')}</dt><dd className="font-label text-label-control">{pick(lang, CLINIC.hours)}</dd></div>
          </dl>
        </div>
        {!online && <Notice icon={WifiOff} tone="warn" role="status">{t('You are offline. The request will be queued on this device and shown as not sent until you reconnect.', 'Huna mtandao. Ombi litasubiri kwenye kifaa hiki na litaonyeshwa kuwa halijatumwa hadi urudi mtandaoni.')}</Notice>}
        <Checkbox checked={consent} onChange={setConsent}>{t(`I agree to send these answers to ${CLINIC.name}.`, `Nakubali kutuma majibu haya kwa ${CLINIC.name}.`)}</Checkbox>
        {tried && !consent && <FieldError>{t('Your consent is needed before anything is sent.', 'Ridhaa yako inahitajika kabla ya chochote kutumwa.')}</FieldError>}
        <Meta>{receipt}</Meta>
        <div className="flex flex-col sm:flex-row gap-step-2">
          <Button type="submit" icon={Send}>{t('Send to clinic', 'Tuma kwa kliniki')}</Button>
          <ButtonLink to="/recovery" variant="secondary">{t('Cancel', 'Ghairi')}</ButtonLink>
        </div>
      </Card>
    </form>
  )
}
