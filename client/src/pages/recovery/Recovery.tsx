import { useEffect, useState, type ReactNode } from 'react'
import { Baby, Building2, CalendarClock, CalendarX, CircleAlert, CircleCheck, ClipboardList, Clock, Eye, EyeOff, History, Link2, LockKeyhole, MessageSquareWarning, RotateCw, ShieldAlert, ShieldCheck, Square, Stethoscope, Unlink, Volume2, type LucideIcon } from 'lucide-react'
import { useStore, type PlanExercise } from '../../store'
import { pick, useL, useT } from '../../lib/i18n'
import { CLINIC } from '../../data/demo'
import { toEAT } from '../../lib/time'
import { PHOTOS } from '../../lib/photos'
import { RATE, speaker, textLanguage, useVoices } from '../../lib/speech'
import { ExerciseGuide } from '../../guide/ExerciseGuide'
import { clipForExercise } from '../../guide/catalog'
import { Button, ButtonLink, Card, Chip, Dialog, EmptyState, Meta, Mono, Notice, PageBanner, PageTitle, Pill, RowTitle, SectionTitle, Tabs, TextButton, TextLink } from '../../ui'
import { SkeletonRows } from '../../ui/feedback'
import { DELIVERY, DeliveryPill, fmtDate, PLAN_STATUS } from './status'

type Tab = 'plan' | 'checkins' | 'clinic'

/** Recovery: an existing clinician plan, shown exactly as assigned. Never generates a programme. */
export default function Recovery() {
  const account = useStore((s) => s.account)
  const urgent = useStore((s) => s.urgent)
  const t = useT(), l = useL()
  return (
    <div className="flex flex-col gap-step-5 rail:gap-step-8 page-read">
      {urgent && (
        <Notice tone="urgent" icon={ShieldAlert} role="alert" className="p-step-5">
          <p className="font-title text-title-row-mobile md:text-title-row">{t('Seek urgent medical care now. Do not wait for a message from the clinic.', 'Tafuta huduma ya dharura sasa. Usisubiri ujumbe kutoka kliniki.')}</p>
          <ButtonLink to="/recovery/help?urgent=1" variant="secondary" size="sm" className="mt-step-3">{t('View emergency options', 'Angalia msaada wa dharura')}</ButtonLink>
        </Notice>
      )}
      {account === 'neema' ? <Linked paused={urgent} /> : <Unlinked title={l('recovery')} />}
    </div>
  )
}

function Linked({ paused }: { paused: boolean }) {
  const t = useT(), l = useL()
  const lang = useStore((s) => s.lang)
  const online = useStore((s) => s.online)
  const recovery = useStore((s) => s.recovery)
  const sharing = useStore((s) => s.sharing)
  const reviews = useStore((s) => s.reviews).filter((r) => r.patient === 'neema')
  const updateReview = useStore((s) => s.updateReview)
  const care = useStore((s) => s.care)
  const signedIn = useStore((s) => !!s.sessionUser)
  const { loadCare, respondAppointment, showToast } = useStore.getState()
  const [tab, setTab] = useState<Tab>('plan')
  const [open, setOpen] = useState<PlanExercise | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const loading = useStore((s) => !!s.loading.care)
  const [loadFailed, setLoadFailed] = useState(false)
  // What the clinic sent: read again when the Clinic tab opens, so a new proposal or message shows without a reload.
  useEffect(() => { if (tab === 'clinic') void loadCare().then((ok) => setLoadFailed(!ok)) }, [tab, signedIn, loadCare])
  const respond = async (id: string, confirmation: 'confirmed' | 'declined') => {
    setBusy(id + confirmation)
    const out = await respondAppointment(id, confirmation)
    setBusy(null)
    showToast(out.ok ? (confirmation === 'confirmed' ? t('Appointment confirmed', 'Miadi imethibitishwa') : t('Appointment declined', 'Miadi imekataliwa'))
      : out.reason === 'unreachable' ? t('The server could not be reached. Your answer was not sent.', 'Seva haikupatikana. Jibu lako halijatumwa.') : t('Your answer was not saved.', 'Jibu lako halijahifadhiwa.'), out.ok ? 'success' : 'error')
  }
  const confirmation = { confirmed: { label: t('Confirmed by you', 'Umethibitisha'), tone: 'teal' as const, icon: CircleCheck }, proposed: { label: t('Proposed · waiting for your answer', 'Imependekezwa · inasubiri jibu lako'), tone: 'warn' as const, icon: CalendarClock }, declined: { label: t('Declined by you', 'Umekataa'), tone: 'neutral' as const, icon: CalendarX } }
  const st = PLAN_STATUS[recovery.status]
  const linked = recovery.status !== 'none'

  return (
    <>
      {paused ? <PageTitle>{l('recovery')}</PageTitle> : <PageBanner src={PHOTOS.clinicians} position="object-[50%_30%]" sub={t('Neema K. · Assigned by your physiotherapist', 'Neema K. · Umepangiwa na mtaalamu wako wa fiziotherapia')}>{l('recovery')}</PageBanner>}
      <Tabs label={l('recovery')} value={tab} onChange={setTab} tabs={[{ id: 'plan', label: t('My plan', 'Mpango wangu') }, { id: 'checkins', label: t('Check-ins', 'Tathmini') }, { id: 'clinic', label: t('Clinic', 'Kliniki') }]} />

      {tab === 'plan' && (
        <div className="flex flex-col gap-step-5">
          <Card className="flex flex-col gap-step-4">
            <div className="flex flex-wrap items-start justify-between gap-step-3" aria-live="polite">
              <div className="flex flex-col gap-step-1 min-w-0">
                <span><Pill tone={st.tone} icon={st.icon}>{pick(lang, st.label)}</Pill></span>
                <p className="font-body text-body-reading text-on-surface-variant">{pick(lang, st.detail)}</p>
              </div>
              {linked && <Mono>{t('Plan version', 'Toleo la mpango')} {recovery.version}</Mono>}
            </div>
            {linked && (
              <dl className="grid grid-cols-1 md:grid-cols-3 gap-step-3 border-t border-outline-variant pt-step-4">
                <Fact icon={History} label={t('Last update', 'Sasisho la mwisho')} value={fmtDate(recovery.updated, lang)} />
                <Fact icon={CalendarClock} label={t('Next review', 'Mapitio yajayo')} value={fmtDate(recovery.nextReview, lang)} />
                <Fact icon={Clock} label={t('Contact hours', 'Saa za mawasiliano')} value={pick(lang, CLINIC.hours)} />
              </dl>
            )}
            <div className="flex flex-col sm:flex-row gap-step-2">
              <ButtonLink to="/recovery/review" icon={MessageSquareWarning}>{t('Report difficulty', 'Ripoti ugumu')}</ButtonLink>
            </div>
          </Card>

          {linked ? (
            <section aria-labelledby="assigned" className="flex flex-col gap-step-3">
              <SectionTitle id="assigned">{t('Assigned exercises', 'Mazoezi uliyopangiwa')}</SectionTitle>
              {recovery.restrictions && <Notice icon={LockKeyhole}>{t('From your clinician:', 'Kutoka kwa mtaalamu wako:')} {recovery.restrictions}</Notice>}
              <ol className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant">
                {recovery.exercises.map((e, i) => (
                  <li key={e.id} className="py-step-3 flex flex-col sm:flex-row sm:items-center justify-between gap-step-2">
                    <div className="flex items-start gap-step-3 min-w-0">
                      <Mono as="span" className="w-6 shrink-0 pt-[3px]">{i + 1}</Mono>
                      <div className="min-w-0 flex flex-col gap-step-1">
                        <RowTitle>{e.name}</RowTitle>
                        <Dose e={e} />
                      </div>
                    </div>
                    <Button variant="secondary" size="sm" className="shrink-0 self-start sm:self-auto" disabled={paused || recovery.status === 'paused'} onClick={() => setOpen(e)}>{t('View instructions', 'Angalia maelekezo')}</Button>
                  </li>
                ))}
              </ol>
              {(paused || recovery.status === 'paused') && <Meta>{t('Instructions are hidden while your plan is stopped.', 'Maelekezo yamefichwa wakati mpango wako umesimamishwa.')}</Meta>}
            </section>
          ) : (
            <EmptyState icon={Unlink} title={pick(lang, PLAN_STATUS.none.label)} />
          )}
        </div>
      )}

      {tab === 'checkins' && (
        <section aria-labelledby="requests" className="flex flex-col gap-step-3">
          <SectionTitle id="requests">{t('What you told your clinic', 'Ulichoiambia kliniki yako')}</SectionTitle>
          <Meta>{t('A message receipt is never medical clearance.', 'Uthibitisho wa kupokelewa kwa ujumbe si ruhusa ya kitabibu.')}</Meta>
          {reviews.length === 0 ? (
            <EmptyState icon={ClipboardList} title={t('No review requests yet', 'Bado hakuna maombi ya mapitio')}>
              <ButtonLink to="/recovery/review" variant="secondary" size="sm" icon={MessageSquareWarning}>{t('Report difficulty', 'Ripoti ugumu')}</ButtonLink>
            </EmptyState>
          ) : (
            <ul className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant" aria-live="polite">
              {reviews.map((r) => (
                <li key={r.id} className="py-step-3 flex flex-col gap-step-2">
                  <div className="flex flex-wrap items-center justify-between gap-step-2">
                    <RowTitle>{r.activity}</RowTitle>
                    <DeliveryPill status={r.status} lang={lang} />
                  </div>
                  <Mono>{fmtDate(r.createdAt, lang, true)} EAT</Mono>
                  <p className="font-body text-body-reading text-on-surface-variant">{r.changed} · {r.noticed}</p>
                  <Meta>{pick(lang, DELIVERY[r.status].detail)}</Meta>
                  {r.status === 'reviewed' && r.decision && <Notice icon={ClipboardList} tone="teal">{t('Clinician note:', 'Maelezo ya mtaalamu:')} {r.decision}</Notice>}
                  {r.status === 'failed' && <Button variant="secondary" size="sm" icon={RotateCw} className="self-start" onClick={() => updateReview(r.id, { status: online ? 'delivered' : 'queued' })}>{t('Retry', 'Jaribu tena')}</Button>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === 'clinic' && (<>
        <Card className="flex flex-col gap-step-4">
          <div className="flex items-center gap-step-3"><Building2 className="w-6 h-6 text-primary shrink-0" strokeWidth={1.75} aria-hidden /><RowTitle as="h2">{CLINIC.name}</RowTitle></div>
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-step-3">
            <Fact icon={Stethoscope} label={t('Your physiotherapist', 'Mtaalamu wako wa fiziotherapia')} value={CLINIC.physio} />
            <Fact icon={Clock} label={t('Contact hours', 'Saa za mawasiliano')} value={pick(lang, CLINIC.hours)} />
            <Fact icon={sharing.active ? Link2 : Unlink} label={t('Sharing', 'Kushiriki taarifa')} value={sharing.active ? t(`On · review by ${fmtDate(sharing.reviewDate, lang)}`, `Imewashwa · pitia kabla ya ${fmtDate(sharing.reviewDate, lang)}`) : t('Off', 'Imezimwa')} />
            <Fact icon={Eye} label={t('What the clinic can see', 'Kliniki inaweza kuona nini')} value={sharing.active ? sharing.fields.join(', ') : t('Nothing', 'Hakuna')} />
          </dl>
          <Notice icon={ShieldAlert}>{t('This inbox is not monitored for emergencies.', 'Kikasha hiki hakifuatiliwi kwa ajili ya dharura.')}</Notice>
          <div className="flex flex-wrap gap-x-step-5">
            <TextLink to="/settings/privacy" icon={ShieldCheck}>{t('Manage sharing', 'Simamia kushiriki taarifa')}</TextLink>
            <TextLink to="/recovery/help?urgent=1" icon={ShieldAlert}>{t('View emergency options', 'Angalia msaada wa dharura')}</TextLink>
          </div>
        </Card>
        {loadFailed && (
          <Notice tone="warn" icon={CircleAlert} role="status">
            <p>{t('Messages and appointments could not be loaded. What is shown may be out of date.', 'Jumbe na miadi hazikuweza kupakiwa. Kinachoonyeshwa huenda ni cha zamani.')}</p>
            <TextButton className="!text-inherit" onClick={() => void loadCare().then((ok) => setLoadFailed(!ok))}>{t('Try again', 'Jaribu tena')}</TextButton>
          </Notice>
        )}
        {loading && !care.appointments.length && !care.messages.length && <SkeletonRows label={t('Loading messages and appointments', 'Inapakia jumbe na miadi')} />}
        {care.appointments.length > 0 && (
          <section aria-labelledby="care-appointments" className="flex flex-col gap-step-3">
            <SectionTitle id="care-appointments">{t('Appointments', 'Miadi')}</SectionTitle>
            <ul className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant" aria-live="polite">
              {care.appointments.map((a) => (
                <li key={a.id} className="py-step-3 flex flex-col gap-step-2">
                  <div className="flex flex-wrap items-center justify-between gap-step-2">
                    <Mono as="span" className="!text-on-surface">{fmtDate(a.date, lang)} · {a.time} EAT</Mono>
                    <Pill tone={confirmation[a.confirmation].tone} icon={confirmation[a.confirmation].icon}>{confirmation[a.confirmation].label}</Pill>
                  </div>
                  <Meta>{a.format === 'Phone call' ? t('Phone call', 'Simu') : t('In person', 'Ana kwa ana')}</Meta>
                  {a.confirmation === 'proposed' && (
                    <div className="flex flex-wrap gap-step-2">
                      <Button size="sm" busy={busy === a.id + 'confirmed'} disabled={busy === a.id + 'declined'} onClick={() => void respond(a.id, 'confirmed')}>{t('Confirm', 'Thibitisha')}</Button>
                      <Button variant="secondary" size="sm" busy={busy === a.id + 'declined'} disabled={busy === a.id + 'confirmed'} onClick={() => void respond(a.id, 'declined')}>{t('Decline', 'Kataa')}</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        {care.messages.length > 0 && (
          <section aria-labelledby="care-messages" className="flex flex-col gap-step-3">
            <SectionTitle id="care-messages">{t('Messages from your clinic', 'Jumbe kutoka kliniki yako')}</SectionTitle>
            <ul className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant" aria-live="polite">
              {care.messages.map((m) => (
                <li key={m.id} className="py-step-3 flex flex-col gap-step-1">
                  <p className="font-body text-body-reading text-on-surface">{m.text}</p>
                  <Mono>{fmtDate(toEAT(m.at), lang, true)} EAT</Mono>
                </li>
              ))}
            </ul>
          </section>
        )}
      </>)}

      <Dialog open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''} footer={<Button variant="secondary" onClick={() => setOpen(null)}>{t('Close', 'Funga')}</Button>}>
        {open && <Instructions key={open.id} e={open} />}
      </Dialog>
    </>
  )
}

/** One assigned exercise: the clinician's words, with an animated guide of the general movement where there is one. */
function Instructions({ e }: { e: PlanExercise }) {
  const t = useT()
  const lang = useStore((s) => s.lang)
  const rate = useStore((s) => s.prefs.speechRate)
  const voices = useVoices()
  const clip = clipForExercise(e.name)
  const [reading, setReading] = useState(false)
  useEffect(() => { const off = speaker.onChange(setReading); return () => { off(); speaker.cancel() } }, [])
  // The clinician's text is read exactly as written, by a voice for the language it is written in.
  const words = textLanguage(`${e.instructions} ${e.stop}`, lang)
  const hasVoice = words === 'sw' ? voices.sw : voices.en
  const read = () => { if (reading) speaker.cancel(); else speaker.speak(`${e.name}. ${e.instructions} ${e.stop}`, words, RATE[rate]) }
  return (
    <>
      {clip && <ExerciseGuide clip={clip} className="w-full aspect-[4/3]" fallback={null} />}
      <Notice icon={clip ? EyeOff : ClipboardList}>
        {clip
          ? t('Animated guide of the general movement. Your movements are not being watched. Follow the instructions from your physiotherapist if they differ.', 'Mwongozo wa michoro hai wa mwendo wa jumla. Mienendo yako haifuatiliwi. Fuata maelekezo ya mtaalamu wako wa fiziotherapia iwapo yanatofautiana.')
          : t('There is no animated guide for this exercise. Follow the written instructions from your physiotherapist.', 'Hakuna mwongozo wa michoro hai kwa zoezi hili. Fuata maelekezo yaliyoandikwa na mtaalamu wako wa fiziotherapia.')}
      </Notice>
      <Dose e={e} />
      <div className="flex flex-col gap-step-1"><Meta>{t('Instructions from your clinician', 'Maelekezo kutoka kwa mtaalamu wako')}</Meta><p className="font-body text-body-reading">{e.instructions}</p></div>
      <Notice icon={ShieldAlert} tone="warn">{e.stop}</Notice>
      {voices.supported && (hasVoice
        ? <Button variant="secondary" size="sm" icon={reading ? Square : Volume2} className="self-start" onClick={read}>{reading ? t('Stop reading', 'Acha kusoma') : t('Read instructions aloud', 'Soma maelekezo kwa sauti')}</Button>
        : <Meta>{words === 'sw'
          ? t('No Kiswahili voice on this device — instructions stay on screen.', 'Hakuna sauti ya Kiswahili kwenye kifaa hiki — maelekezo yanabaki kwenye skrini.')
          : t('No English voice on this device — instructions stay on screen.', 'Hakuna sauti ya Kiingereza kwenye kifaa hiki — maelekezo yanabaki kwenye skrini.')}</Meta>)}
      <TextLink to="/recovery/review" icon={MessageSquareWarning}>{t('Something changed? Report difficulty', 'Kuna kilichobadilika? Ripoti ugumu')}</TextLink>
    </>
  )
}

const Fact = ({ icon: I, label, value }: { icon: LucideIcon; label: string; value: string }) => (
  <div className="flex flex-col gap-step-1 min-w-0"><dt className="flex items-center gap-step-1 font-label text-label-meta text-on-surface-variant"><I className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden />{label}</dt><dd className="font-label text-label-control text-on-surface break-words">{value}</dd></div>
)

/** Clinician-entered dose, shown only when supplied and always marked as locked. */
function Dose({ e }: { e: PlanExercise }) {
  const t = useT()
  const parts = [e.minutes !== null ? t(`${e.minutes} min`, `Dakika ${e.minutes}`) : null, e.reps].filter(Boolean)
  if (!parts.length) return <Meta>{t('No duration or repetitions set by your clinician.', 'Mtaalamu wako hajaweka muda wala marudio.')}</Meta>
  return (
    <span className="inline-flex items-center gap-step-2 font-mono text-mono-data tnum text-on-surface-variant">
      <LockKeyhole className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden />
      <span>{parts.join(' · ')}</span>
      <span className="sr-only">{t('Set by your clinician', 'Imewekwa na mtaalamu wako')}</span>
    </span>
  )
}

type Yn = 'yes' | 'no' | 'unsure'

function Unlinked({ title }: { title: string }) {
  const t = useT()
  const lang = useStore((s) => s.lang)
  const [connect, setConnect] = useState(false)
  const [how, setHow] = useState(false)
  const [postnatal, setPostnatal] = useState(false)
  const [instructions, setInstructions] = useState<Yn | null>(null)
  const [review, setReview] = useState<Yn | null>(null)
  const yn = [{ id: 'yes' as const, label: t('Yes', 'Ndiyo') }, { id: 'no' as const, label: t('No', 'Hapana') }, { id: 'unsure' as const, label: t('Not sure', 'Sina uhakika') }]
  const steps = [
    t('Your clinic assesses you in person and writes your plan.', 'Kliniki yako inakutathmini ana kwa ana na kuandika mpango wako.'),
    t('The clinic sends an invitation. You choose what to share.', 'Kliniki inatuma mwaliko. Wewe unachagua cha kushiriki.'),
    t('AfyaFlow shows the plan as written. A clinician decides every change.', 'AfyaFlow inaonyesha mpango jinsi ulivyoandikwa. Mtaalamu ndiye anayeamua kila badiliko.'),
  ]
  return (
    <>
      <PageBanner src={PHOTOS.clinicians} position="object-[50%_30%]" sub={t('Follow a plan your physiotherapist already gave you. AfyaFlow does not create treatment plans.', 'Fuata mpango ambao mtaalamu wako wa fiziotherapia ameshakupa. AfyaFlow haitengenezi mipango ya matibabu.')}>{title}</PageBanner>
      <Card className="flex flex-col gap-step-4">
        <div className="flex flex-col gap-step-1">
          <span><Pill icon={PLAN_STATUS.none.icon}>{pick(lang, PLAN_STATUS.none.label)}</Pill></span>
          <p className="font-body text-body-reading text-on-surface-variant">{t('No clinic is connected to this account, so there is nothing assigned here.', 'Hakuna kliniki iliyounganishwa na akaunti hii, kwa hiyo hakuna ulichopangiwa hapa.')}</p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-step-2 sm:gap-step-4">
          <Button icon={Building2} onClick={() => setConnect(true)}>{t('Connect a clinic', 'Unganisha kliniki')}</Button>
          <TextButton aria-expanded={how} aria-controls="how-recovery" onClick={() => setHow(!how)}>{t('How recovery works', 'Jinsi urejeshaji unavyofanya kazi')}</TextButton>
        </div>
        {how && (
          <ol id="how-recovery" className="enter flex flex-col gap-step-3 border-t border-outline-variant pt-step-4">
            {steps.map((s, i) => <li key={s} className="flex gap-step-3"><Mono as="span" className="w-5 shrink-0 pt-[3px]">{i + 1}</Mono><span className="font-body text-body-reading">{s}</span></li>)}
          </ol>
        )}
      </Card>

      <Card className="flex flex-col gap-step-4">
        <div className="flex items-start gap-step-3">
          <Baby className="w-6 h-6 text-primary shrink-0 mt-[2px]" strokeWidth={1.75} aria-hidden />
          <div className="flex flex-col gap-step-1 min-w-0">
            <RowTitle as="h2">{t('Recovering after birth?', 'Unapata nafuu baada ya kujifungua?')}</RowTitle>
            <p className="font-body text-body-reading text-on-surface-variant">{t('We ask two questions first. AfyaFlow never builds a programme from a date of birth.', 'Tunauliza maswali mawili kwanza. AfyaFlow haitengenezi programu kutokana na tarehe ya kujifungua.')}</p>
          </div>
        </div>
        {!postnatal ? <Button variant="secondary" className="self-start" onClick={() => setPostnatal(true)}>{t('Answer two questions', 'Jibu maswali mawili')}</Button> : (
          <div className="enter flex flex-col gap-step-4 border-t border-outline-variant pt-step-4">
            <Question label={t('Do you have instructions from a midwife, doctor or physiotherapist?', 'Je, una maelekezo kutoka kwa mkunga, daktari au mtaalamu wa fiziotherapia?')}>{yn.map((o) => <Chip key={o.id} selected={instructions === o.id} onClick={() => setInstructions(o.id)}>{o.label}</Chip>)}</Question>
            <Question label={t('Have you been told you need a review before you exercise?', 'Je, umeambiwa unahitaji mapitio kabla ya kufanya mazoezi?')}>{yn.map((o) => <Chip key={o.id} selected={review === o.id} onClick={() => setReview(o.id)}>{o.label}</Chip>)}</Question>
            {instructions && review && (
              <Notice icon={ClipboardList} tone="teal" role="status">
                {instructions === 'yes' && review === 'no'
                  ? t('Keep following the instructions you were given. To see them here, ask that clinic to send an invitation.', 'Endelea kufuata maelekezo uliyopewa. Ili kuyaona hapa, iombe kliniki hiyo itume mwaliko.')
                  : t('Please see a midwife, doctor or physiotherapist before starting. AfyaFlow will not suggest postnatal exercises without their instructions.', 'Tafadhali muone mkunga, daktari au mtaalamu wa fiziotherapia kabla ya kuanza. AfyaFlow haitapendekeza mazoezi ya baada ya kujifungua bila maelekezo yao.')}
              </Notice>
            )}
            <Notice icon={ShieldAlert}>
              {t('Heavy bleeding, chest pain or trouble breathing after birth needs urgent care.', 'Kutoka damu nyingi, maumivu ya kifua au shida ya kupumua baada ya kujifungua kunahitaji huduma ya dharura.')}{' '}
              <TextLink to="/recovery/help?urgent=1" className="!min-h-0">{t('View emergency options', 'Angalia msaada wa dharura')}</TextLink>
            </Notice>
          </div>
        )}
      </Card>

      <Dialog open={connect} onClose={() => setConnect(false)} title={t('Connect a clinic', 'Unganisha kliniki')} footer={<Button variant="secondary" onClick={() => setConnect(false)}>{t('Close', 'Funga')}</Button>}>
        <p className="font-body text-body-reading">{t('A clinic connects to you, not the other way round. Ask your physiotherapy clinic to send an AfyaFlow invitation to the phone number on this account.', 'Kliniki ndiyo inayokuunganisha, si wewe. Iombe kliniki yako ya fiziotherapia itume mwaliko wa AfyaFlow kwenye namba ya simu ya akaunti hii.')}</p>
        <p className="font-body text-body-reading text-on-surface-variant">{t('When an invitation arrives you will see who sent it and what they ask to see before you accept.', 'Mwaliko ukifika utaona nani ameutuma na wanaomba kuona nini kabla ya kukubali.')}</p>
        <Notice icon={Unlink} role="status">{t('No invitation has been received for this account.', 'Hakuna mwaliko uliopokelewa kwa akaunti hii.')}</Notice>
      </Dialog>
    </>
  )
}

const Question = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} className="flex flex-col gap-step-2"><p className="font-label text-label-control text-on-surface">{label}</p><div className="flex flex-wrap gap-step-2">{children}</div></div>
)
