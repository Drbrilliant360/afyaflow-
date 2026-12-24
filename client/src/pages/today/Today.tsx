import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Briefcase, Carrot, Dumbbell, Footprints, House, LockKeyhole, Play, ShieldAlert, type LucideIcon } from 'lucide-react'
import { sessionsDone, sessionsPlanned, useStore, type DayStatus } from '../../store'
import { L, pick, tzs, useL, useT } from '../../lib/i18n'
import { PLACE_LABEL, recipeById, routineById, WEEK_DAYS, type Place } from '../../data/demo'
import { sessionMeta, sessionTitle } from '../../lib/session'
import { PHOTOS } from '../../lib/photos'
import { Button, ButtonLink, Card, Chip, cn, DayLine, Dialog, Field, Input, Marker, Meta, Mono, Notice, PageBanner, Photo, RowTitle, SectionTitle, TextButton, TextLink, Time24, type DayLineItem, type MarkerState } from '../../ui'
import { SharedPhoto, useOpenPhoto } from '../../ui/motion'

const weekMarker: Record<DayStatus, MarkerState> = { done: 'done', rest: 'rest', today: 'next', planned: 'scheduled', skipped: 'skipped', unrecorded: 'unrecorded' }

/** A01 · Today. With `edit`, A02 opens as a right panel (desktop) or its own screen (phone). */
export default function Today({ edit }: { edit?: boolean }) {
  const openPhoto = useOpenPhoto()
  const t = useT(), l = useL(), nav = useNavigate()
  const lang = useStore((s) => s.lang)
  const today = useStore((s) => s.today)
  const week = useStore((s) => s.week)
  const urgent = useStore((s) => s.urgent)
  const budget = useStore((s) => s.food.budget)
  const recipe = recipeById(useStore((s) => s.food.recipeId))
  const account = useStore((s) => s.account)
  const routine = routineById(today.routineId)
  const [why, setWhy] = useState(false)

  const title = sessionTitle(today, lang)
  const finished = today.status === 'done' || today.status === 'partial'
  const sessionStatus = { upnext: l('upNext'), done: l('done'), partial: t('Partly done', 'Imefanyika kiasi'), rest: t('Resting today', 'Unapumzika leo'), paused: t('Paused', 'Imesitishwa') }[today.status]

  const items: DayLineItem[] = [
    { id: 'am', time: '06:15', title: t('Morning check-in', 'Tathmini ya asubuhi'), status: l('done'), state: 'done', to: '/check-in' },
    { id: 'move', time: today.start, title, status: sessionStatus, state: finished ? 'done' : today.status === 'rest' ? 'rest' : 'next', to: `/move/${routine.id}` },
    { id: 'meal', time: '12:30', title: t('Plan tonight’s meal', 'Panga mlo wa leo usiku'), status: l('scheduled'), state: 'scheduled', to: '/eat' },
    { id: 'pm', time: '19:00', title: t('Evening check-in', 'Tathmini ya jioni'), status: l('scheduled'), state: 'scheduled', to: '/check-in?when=evening' },
  ]

  return (
    <div className="grid grid-cols-1 rail:grid-cols-12 gap-step-5 rail:gap-step-6 items-start">
      <div className="rail:col-span-8 flex flex-col gap-step-5 rail:gap-step-8">
        <PageBanner src={PHOTOS.goldenSea} position="object-[50%_60%]" sub={t('What fits your morning?', 'Nini kinakufaa asubuhi hii?')}>{account === 'neema' ? 'Habari, Neema' : 'Habari, Asha'}</PageBanner>

        {urgent ? (
          <Notice tone="urgent" icon={ShieldAlert} role="alert" className="p-step-5">
            <p className="font-title text-title-row">{t('Your activity is stopped.', 'Mazoezi yako yamesimamishwa.')}</p>
            <p className="mt-step-1">{t('Seek urgent medical care now. Do not wait for a message from the clinic.', 'Tafuta huduma ya dharura sasa. Usisubiri ujumbe kutoka kliniki.')}</p>
            <ButtonLink to="/recovery/help?urgent=1" variant="secondary" size="sm" className="mt-step-3">{t('View emergency options', 'Angalia msaada wa dharura')}</ButtonLink>
          </Notice>
        ) : (
          <Card as="article" elevated aria-labelledby="next-session">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-step-4 md:gap-step-6 items-center">
              <div className="md:col-span-7 md:order-2 flex flex-col gap-step-4">
                <div className="flex flex-col gap-step-1">
                  <h2 id="next-session" className="font-headline text-headline-section-mobile md:text-headline-section">{title}</h2>
                  <Mono>{sessionMeta(today, lang)}</Mono>
                  <p className="font-body text-body-reading text-on-surface-variant pt-step-1">
                    {finished ? t(`Session saved · ${today.minutesDone} min completed.`, `Mazoezi yamehifadhiwa · dakika ${today.minutesDone} zimekamilika.`)
                      : today.status === 'rest' ? t('Rest is on your plan today.', 'Kupumzika kupo kwenye ratiba yako leo.')
                      : t('You chose mornings at home.', 'Ulichagua asubuhi nyumbani.')}
                  </p>
                </div>
                {/* One primary action. Phones: it sits above the photo so it stays in the first fold. */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-step-2 sm:gap-step-3">
                  {finished
                    ? <ButtonLink to="/progress">{t('See your week', 'Angalia wiki yako')}</ButtonLink>
                    : <ButtonLink {...openPhoto(`/move/${routine.id}`)} icon={Play}>{l('startSession')}</ButtonLink>}
                  {!finished && <ButtonLink to="/today/edit" variant="secondary">{l('changeTime')}</ButtonLink>}
                </div>
                <div>
                  <TextButton aria-expanded={why} aria-controls="why-panel" onClick={() => setWhy(!why)}>{t('Why this session?', 'Kwa nini mazoezi haya?')}</TextButton>
                  {why && (
                    <div id="why-panel" className="enter mt-step-2 p-step-3 rounded-control bg-surface-container text-on-surface-variant font-label text-label-meta">
                      {t(`Matched to your answers: ${today.minutes} min in the morning, at home, no equipment, beginner level.`, `Inalingana na majibu yako: dakika ${today.minutes} asubuhi, nyumbani, bila vifaa, kiwango cha mwanzo.`)}
                    </div>
                  )}
                </div>
              </div>
              <div className="md:col-span-5 md:order-1">
                <SharedPhoto name={`routine-${routine.id}`}><Photo src={routine.image} alt={routine.alt} className="w-full h-[176px] md:h-auto md:aspect-video rounded-media" /></SharedPhoto>
              </div>
            </div>
          </Card>
        )}

        <section aria-labelledby="day-heading" className="flex flex-col gap-step-4">
          <div className="border-b border-outline-variant pb-step-3">
            <SectionTitle id="day-heading" right={<Meta>{t(`${items.length} items`, `Mambo ${items.length}`)}</Meta>}>{t('Your Thursday', 'Alhamisi yako')}</SectionTitle>
          </div>
          <DayLine items={items} />
        </section>
      </div>

      <aside aria-label={t('Week and meal summary', 'Muhtasari wa wiki na mlo')} className="rail:col-span-4 flex flex-col gap-step-5 rail:gap-step-6">
        <Card className="flex flex-col gap-step-4">
          <RowTitle as="h2">{t('This week', 'Wiki hii')}</RowTitle>
          <ul className="grid grid-cols-7 gap-step-1 text-center" aria-label={t('Seven-day status', 'Hali ya siku saba')}>
            {WEEK_DAYS.map((d, i) => {
              const isToday = i === 3
              return (
                <li key={d.date} className={cn('flex flex-col items-center gap-step-2 py-step-2 rounded-control', isToday && 'bg-primary-container')}>
                  <span className={cn('font-label', isToday ? 'text-label-control text-on-primary-container' : 'text-label-meta text-on-surface-variant')} aria-hidden>{d.d}</span>
                  <Marker state={weekMarker[week[i]]} />
                  <span className={cn('font-mono text-mono-data tnum', isToday ? 'text-on-primary-container' : 'text-on-surface-variant')} aria-hidden>{d.date}</span>
                  <span className="sr-only">{pick(lang, d.full)}: {week[i]}</span>
                </li>
              )
            })}
          </ul>
          <p className="font-body text-body-reading text-on-surface-variant border-t border-outline-variant pt-step-3">
            {t(`${sessionsDone(week)} of ${sessionsPlanned} planned sessions completed`, `Mazoezi ${sessionsDone(week)} kati ya ${sessionsPlanned} yaliyopangwa yamekamilika`)}
          </p>
        </Card>

        <Card className="flex rail:flex-col items-center rail:items-stretch gap-step-4">
          <RowTitle as="h2" className="hidden rail:block">{t('Tonight’s meal', 'Mlo wa leo usiku')}</RowTitle>
          <SharedPhoto name={`recipe-${recipe.id}`}><Photo src={recipe.image} alt={recipe.alt} className="w-24 h-24 shrink-0 rail:w-full rail:h-auto rail:aspect-[4/3] rounded-media" /></SharedPhoto>
          <div className="flex-1 min-w-0 flex flex-col gap-step-1">
            <Meta className="rail:hidden">{t('Tonight’s meal', 'Mlo wa leo usiku')}</Meta>
            <RowTitle>{pick(lang, recipe.title)}</RowTitle>
            <Mono>{t('Budget', 'Bajeti')} {tzs(budget.amount)}</Mono>
            <TextLink {...openPhoto(`/eat/${recipe.id}`)} icon={Carrot} className="self-start">{l('checkIngredients')}</TextLink>
          </div>
        </Card>
      </aside>

      <EditToday open={!!edit} onClose={() => nav('/today')} />
    </div>
  )
}

const DURATIONS = [5, 10, 15, 20, 30, 45, 60]
const PLACES: { id: Place; icon: LucideIcon }[] = [{ id: 'Home', icon: House }, { id: 'Gym', icon: Dumbbell }, { id: 'Outdoors', icon: Footprints }, { id: 'Office', icon: Briefcase }]

/** A02 · Edit today. Nothing changes until "Save changes"; Cancel leaves the original intact. */
function EditToday({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT(), nav = useNavigate()
  const lang = useStore((s) => s.lang)
  const today = useStore((s) => s.today)
  const updateToday = useStore((s) => s.updateToday)
  const updateActivity = useStore((s) => s.updateActivity)
  const showToast = useStore((s) => s.showToast)
  const [start, setStart] = useState(today.start)
  const [minutes, setMinutes] = useState(today.minutes)
  const [place, setPlace] = useState<Place>(today.place)
  const [custom, setCustom] = useState(!DURATIONS.includes(today.minutes))
  useEffect(() => { if (open) { setStart(today.start); setMinutes(today.minutes); setPlace(today.place); setCustom(!DURATIONS.includes(today.minutes)) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const draft = { ...today, start, minutes, place }
  const changed = start !== today.start || minutes !== today.minutes || place !== today.place
  const base = routineById(today.routineId).minutes
  const valid = /^\d{2}:\d{2}$/.test(start) && minutes >= 5 && minutes <= 120
  const save = () => {
    updateToday({ start, minutes, place })
    updateActivity('c4', { time: start })
    showToast(t('Changes saved', 'Mabadiliko yamehifadhiwa'))
    nav('/today')
  }

  return (
    <Dialog side open={open} onClose={onClose} title={t('Change your session', 'Badili mazoezi yako')}
      footer={<><Button variant="secondary" onClick={onClose}>{pick(lang, L.cancel)}</Button><Button onClick={save} disabled={!valid}>{pick(lang, L.saveChanges)}</Button></>}>
      <Card tone="teal" className="!p-step-4 flex flex-col gap-step-1" aria-live="polite">
        <Meta className="!text-primary">{changed ? t('Updated routine', 'Ratiba iliyosasishwa') : t('Your session', 'Mazoezi yako')}</Meta>
        <RowTitle>{sessionTitle(draft, lang)}</RowTitle>
        <Mono>{sessionMeta(draft, lang, true)}</Mono>
        {minutes < base && <p className="font-body text-label-meta text-on-surface-variant pt-step-1">{t('The shorter routine includes its own warm-up and finish.', 'Mazoezi mafupi yana sehemu yake ya kupasha mwili na kumaliza.')}</p>}
      </Card>

      <Field label={t('Start time', 'Muda wa kuanza')} htmlFor="start-time" hint={t('24-hour East Africa Time', 'Saa 24, Saa za Afrika Mashariki')}>
        <Time24 id="start-time" label={t('Start time', 'Muda wa kuanza')} value={start} onChange={setStart} />
      </Field>

      <fieldset className="flex flex-col gap-step-2" disabled={today.assigned}>
        <legend className="font-label text-label-meta font-semibold mb-step-2">{t('Time available', 'Muda ulionao')}</legend>
        <div className="flex flex-wrap gap-step-2">
          {DURATIONS.map((d) => <Chip key={d} selected={!custom && minutes === d} onClick={() => { setCustom(false); setMinutes(d) }}>{d} {lang === 'sw' ? 'dak' : 'min'}</Chip>)}
          <Chip selected={custom} onClick={() => setCustom(true)}>{t('Custom', 'Nyingine')}</Chip>
        </div>
        {custom && <Field label={t('Minutes (5–120)', 'Dakika (5–120)')} htmlFor="custom-min" error={!valid ? t('Enter between 5 and 120 minutes.', 'Weka kati ya dakika 5 na 120.') : undefined}><Input id="custom-min" type="number" inputMode="numeric" mono min={5} max={120} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} /></Field>}
      </fieldset>

      <fieldset className="flex flex-col gap-step-2">
        <legend className="font-label text-label-meta font-semibold mb-step-2">{t('Where?', 'Wapi?')}</legend>
        <div className="grid grid-cols-2 gap-step-2">
          {PLACES.map((p) => (
            <button key={p.id} type="button" aria-pressed={place === p.id} onClick={() => setPlace(p.id)}
              className={cn('pressable inline-flex items-center justify-center gap-step-2 min-h-[44px] px-step-3 rounded-control border font-label', place === p.id ? 'bg-primary-container text-on-primary-container border-primary text-label-control' : 'bg-surface border-outline text-label-meta hover:bg-surface-container')}>
              <p.icon className="w-4 h-4" strokeWidth={1.75} aria-hidden /><span>{pick(lang, PLACE_LABEL[p.id])}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {today.assigned && (
        <Notice icon={LockKeyhole}>
          {t('Your clinician set this duration, so it is read-only here.', 'Muda huu umewekwa na mtaalamu wako, hauwezi kubadilishwa hapa.')}{' '}
          <TextLink to="/recovery/review" className="!min-h-0">{t('Request a change', 'Omba mabadiliko')}</TextLink>
        </Notice>
      )}
    </Dialog>
  )
}
