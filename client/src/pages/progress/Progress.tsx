import { useState } from 'react'
import { CalendarDays, ChartNoAxesColumn, List, LockKeyhole, Pause, Play } from 'lucide-react'
import { sessionsDone, sessionsPlanned, useStore, type DayStatus } from '../../store'
import { pick, useL, useT } from '../../lib/i18n'
import { WEEK_DAYS } from '../../data/demo'
import { PHOTOS } from '../../lib/photos'
import { Button, ButtonLink, Card, cn, Field, Marker, Meta, Mono, Notice, PageBanner, Pill, RowTitle, SectionTitle, Tabs, Textarea, TextButton, TextLink, type MarkerState } from '../../ui'
import { MILESTONES, PAST_WEEKS, THIS_WEEK_RANGE } from './history'

type Tab = 'week' | 'month' | 'milestones'
const marker: Record<DayStatus, MarkerState> = { done: 'done', planned: 'scheduled', rest: 'rest', skipped: 'skipped', unrecorded: 'unrecorded', today: 'next' }
const LEGEND: DayStatus[] = ['done', 'planned', 'rest', 'skipped', 'unrecorded']
const PLAN_MIN = [15, 0, 15, 15, 12, 0, 20]

export default function Progress() {
  const t = useT(), l = useL()
  const lang = useStore((s) => s.lang)
  const storeWeek = useStore((s) => s.week)
  const today = useStore((s) => s.today)
  const progress = useStore((s) => s.progress)
  const urgent = useStore((s) => s.urgent)
  const setProgress = useStore((s) => s.setProgress)
  const showToast = useStore((s) => s.showToast)
  const [tab, setTab] = useState<Tab>('week')
  const [asList, setAsList] = useState(false)
  const [example, setExample] = useState(false)
  const [how, setHow] = useState(false)
  const [note, setNote] = useState(progress.note)

  const week: DayStatus[] = example ? storeWeek.map((d, i) => (i === 2 ? 'skipped' : d)) : storeWeek
  const done = sessionsDone(week)
  const missed = week.includes('skipped')
  const label: Record<DayStatus, string> = {
    done: l('done'), planned: t('Planned', 'Imepangwa'), rest: t('Rest', 'Mapumziko'),
    skipped: t('Skipped', 'Imerukwa'), unrecorded: t('Not recorded', 'Haijarekodiwa'), today: l('today'),
  }
  const days = WEEK_DAYS.map((d, i) => {
    const status = week[i]
    const plan = status === 'rest' ? 0 : i === 3 ? today.minutes : PLAN_MIN[i]
    const minutes = i === 3 ? (status === 'done' || status === 'today' ? today.minutesDone : 0) : status === 'done' ? plan : 0
    return { ...d, status, plan, minutes }
  })
  const scale = Math.max(30, ...days.map((d) => Math.max(d.plan, d.minutes)))
  const min = l('min')

  return (
    <div className="flex flex-col gap-step-5 rail:gap-step-6 max-w-[920px]">
      <PageBanner src={PHOTOS.beachWalk} position="object-[50%_72%]" sub={t('Your own week, in your own time. Nothing here is compared with anyone else.', 'Wiki yako, kwa wakati wako. Hakuna kinacholinganishwa na mtu mwingine.')}>{l('progress')}</PageBanner>
      <Tabs label={l('progress')} value={tab} onChange={setTab} tabs={[{ id: 'week', label: t('Week', 'Wiki') }, { id: 'month', label: t('Month', 'Mwezi') }, { id: 'milestones', label: t('Milestones', 'Hatua muhimu') }]} />

      {tab === 'week' && (
        <>
          <Card className="flex flex-col gap-step-4">
            <SectionTitle right={<TextButton icon={asList ? ChartNoAxesColumn : List} aria-pressed={asList} onClick={() => setAsList(!asList)}>{asList ? t('View as chart', 'Onyesha kama chati') : t('View as list', 'Onyesha kama orodha')}</TextButton>}>
              <span aria-live="polite">{t(`${done} of ${sessionsPlanned} planned sessions completed`, `Mazoezi ${done} kati ya ${sessionsPlanned} yaliyopangwa yamekamilika`)}</span>
            </SectionTitle>
            <Mono>{THIS_WEEK_RANGE} 2026 · {t('minutes of movement per day', 'dakika za mazoezi kwa siku')}{example ? ` · ${t('example week', 'wiki ya mfano')}` : ''}</Mono>

            {asList ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-outline-variant font-label text-label-meta text-on-surface-variant">
                      <th scope="col" className="py-step-2 pr-step-3 font-medium">{t('Day', 'Siku')}</th>
                      <th scope="col" className="py-step-2 pr-step-3 font-medium">{t('Status', 'Hali')}</th>
                      <th scope="col" className="py-step-2 font-medium text-right">{t('Minutes', 'Dakika')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {days.map((d) => (
                      <tr key={d.date} className="border-b border-outline-variant last:border-0">
                        <th scope="row" className="py-step-3 pr-step-3 font-label text-label-meta font-medium text-on-surface">{pick(lang, d.full)}</th>
                        <td className="py-step-3 pr-step-3"><span className="inline-flex items-center gap-step-2 font-label text-label-meta text-on-surface"><Marker state={marker[d.status]} />{label[d.status]}</span></td>
                        <td className="py-step-3 text-right"><Mono as="span">{d.status === 'rest' ? '–' : d.plan > 0 && d.minutes < d.plan ? `${d.minutes} / ${d.plan} ${min}` : `${d.minutes} ${min}`}</Mono></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <>
                <ul className="grid grid-cols-7 gap-step-1 text-center" aria-label={t('Seven-day chart', 'Chati ya siku saba')}>
                  {days.map((d, i) => (
                    <li key={d.date} className={cn('flex flex-col items-center gap-step-2 py-step-2 rounded-control', i === 3 && 'bg-primary-container')}>
                      <Mono as="span" className="!text-on-surface" >{d.status === 'rest' ? '–' : d.minutes}</Mono>
                      <span className="relative h-24 w-5 xs:w-6" aria-hidden>
                        {d.plan > 0 && <span className="absolute inset-x-0 bottom-0 rounded-[6px] border border-dashed border-primary/60" style={{ height: `${(d.plan / scale) * 100}%` }} />}
                        {d.minutes > 0 && <span className="absolute inset-x-0 bottom-0 rounded-[6px] bg-primary" style={{ height: `${(d.minutes / scale) * 100}%` }} />}
                        <span className="absolute inset-x-0 bottom-0 h-px bg-outline-variant" />
                      </span>
                      <Marker state={marker[d.status]} />
                      <span className="font-label text-label-meta text-on-surface-variant" aria-hidden>{d.d}</span>
                      <Mono as="span" className="!text-on-surface-variant">{d.date}</Mono>
                      <span className="sr-only">{pick(lang, d.full)}: {label[d.status]}, {d.minutes} {min}</span>
                    </li>
                  ))}
                </ul>
                <ul className="flex flex-wrap gap-x-step-4 gap-y-step-2 border-t border-outline-variant pt-step-3" aria-label={t('Chart key', 'Ufunguo wa chati')}>
                  {LEGEND.map((s) => <li key={s} className="inline-flex items-center gap-step-1 font-label text-label-meta text-on-surface-variant"><Marker state={marker[s]} />{label[s]}</li>)}
                  <li className="inline-flex items-center gap-step-2 font-label text-label-meta text-on-surface-variant"><span className="w-3 h-4 rounded-[4px] bg-primary" aria-hidden />{t('Minutes done', 'Dakika zilizofanyika')}</li>
                  <li className="inline-flex items-center gap-step-2 font-label text-label-meta text-on-surface-variant"><span className="w-3 h-4 rounded-[4px] border border-dashed border-primary/60" aria-hidden />{t('Minutes planned', 'Dakika zilizopangwa')}</li>
                </ul>
              </>
            )}
          </Card>

          {missed && !urgent && (
            <Card tone="teal" className="enter flex flex-col md:flex-row md:items-center justify-between gap-step-4">
              <div className="flex flex-col gap-step-1 min-w-0">
                <RowTitle as="h2">{t('Pick a day to return', 'Chagua siku ya kurudi')}</RowTitle>
                <p className="font-body text-body-reading text-on-surface-variant">{t('A missed session is part of a real week. Choose a day that suits you.', 'Kukosa mazoezi ni sehemu ya wiki halisi. Chagua siku inayokufaa.')}</p>
              </div>
              <ButtonLink to="/calendar" icon={CalendarDays} className="shrink-0">{t('Open calendar', 'Fungua ratiba')}</ButtonLink>
            </Card>
          )}

          <Card className="flex flex-col gap-step-3">
            <Field label={t('What helped this week?', 'Nini kilikusaidia wiki hii?')} htmlFor="week-note" hint={t('Only you can see this note.', 'Ni wewe tu unayeweza kuona maelezo haya.')}>
              <Textarea id="week-note" value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} placeholder={t('For example: laying out my mat the night before', 'Mfano: kuandaa mkeka usiku uliotangulia')} />
            </Field>
            <Button variant="secondary" className="self-start" disabled={note.trim() === progress.note} onClick={() => { setProgress({ note: note.trim() }); setNote(note.trim()); showToast(t('Note saved', 'Maelezo yamehifadhiwa')) }}>{t('Save note', 'Hifadhi maelezo')}</Button>
          </Card>

          {!urgent && (
            <Card className="flex flex-col gap-step-3">
              <div className="flex flex-wrap items-center justify-between gap-step-3">
                <RowTitle as="h2">{t('Weekly streak', 'Mfululizo wa wiki')} · <span className="font-mono tnum">{progress.streakWeeks}</span> {t('weeks', 'wiki')}</RowTitle>
                {progress.streakPaused && <Pill icon={Pause}>{t('Paused', 'Umesitishwa')}</Pill>}
              </div>
              <p className="font-body text-body-reading text-on-surface-variant" aria-live="polite">
                {progress.streakPaused
                  ? t('Your streak is paused and kept as it is. Resume whenever you are ready.', 'Mfululizo wako umesitishwa na unabaki ulivyo. Endelea ukiwa tayari.')
                  : t('Pausing keeps your streak as it is. There is no penalty.', 'Kusitisha kunabakiza mfululizo wako ulivyo. Hakuna adhabu.')}
              </p>
              <div className="flex flex-wrap items-center gap-x-step-4 gap-y-step-2">
                <Button variant="secondary" size="sm" icon={progress.streakPaused ? Play : Pause} onClick={() => setProgress({ streakPaused: !progress.streakPaused })}>
                  {progress.streakPaused ? t('Resume streak', 'Endeleza mfululizo') : t('Pause streak', 'Sitisha mfululizo')}
                </Button>
                <TextButton aria-expanded={how} aria-controls="streak-how" onClick={() => setHow(!how)}>{t('How it works', 'Jinsi unavyofanya kazi')}</TextButton>
              </div>
              {how && (
                <ul id="streak-how" className="enter list-disc pl-step-5 flex flex-col gap-step-1 font-body text-label-meta text-on-surface-variant p-step-3 rounded-control bg-surface-container">
                  <li>{t('A week counts when you complete at least two planned sessions.', 'Wiki inahesabiwa unapokamilisha angalau mazoezi mawili yaliyopangwa.')}</li>
                  <li>{t('Rest days protect consistency. They never break a streak.', 'Siku za kupumzika hulinda mwendelezo. Hazivunji mfululizo.')}</li>
                  <li>{t('If you are ill or away, pause the streak. It waits for you.', 'Ukiumwa au ukiwa safarini, sitisha mfululizo. Utakusubiri.')}</li>
                </ul>
              )}
            </Card>
          )}

          <div className="flex flex-wrap items-center justify-between gap-x-step-6 gap-y-step-1">
            <TextLink to="/progress/recap">{t('View monthly recap', 'Angalia muhtasari wa mwezi')}</TextLink>
            <TextButton aria-pressed={example} onClick={() => setExample(!example)} className="!text-on-surface-variant">{example ? t('Hide missed-week example', 'Ficha mfano wa wiki iliyokoswa') : t('Show missed-week example', 'Onyesha mfano wa wiki iliyokoswa')}</TextButton>
          </div>
        </>
      )}

      {tab === 'month' && (
        <Card className="flex flex-col gap-step-3">
          <SectionTitle>{t('December 2026', 'Desemba 2026')}</SectionTitle>
          <ul className="flex flex-col">
            {[...PAST_WEEKS.map((w) => ({ ...w, real: false })), { range: THIS_WEEK_RANGE, done: sessionsDone(storeWeek), planned: sessionsPlanned, real: true }].map((w) => (
              <li key={w.range} className="flex flex-wrap items-center justify-between gap-x-step-4 gap-y-step-1 py-step-3 border-b border-outline-variant last:border-0">
                <div className="flex flex-col gap-step-1 min-w-0">
                  <Mono className="!text-on-surface">{w.range}</Mono>
                  <Meta>{w.real ? t('This week · recorded', 'Wiki hii · imerekodiwa') : t('Illustrative example', 'Mfano wa kielelezo')}</Meta>
                </div>
                <p className="font-label text-label-meta text-on-surface"><span className="font-mono tnum">{w.done}</span> {t('of', 'kati ya')} <span className="font-mono tnum">{w.planned}</span> {t('planned sessions', 'mazoezi yaliyopangwa')}</p>
              </li>
            ))}
          </ul>
          <Meta>{t('Only this week comes from your recorded sessions. Earlier weeks are sample entries for this prototype.', 'Wiki hii tu ndiyo inatoka kwenye mazoezi uliyorekodi. Wiki za awali ni mifano ya kielelezo.')}</Meta>
          <TextLink to="/progress/recap" className="self-start">{t('View monthly recap', 'Angalia muhtasari wa mwezi')}</TextLink>
        </Card>
      )}

      {tab === 'milestones' && (
        <div className="flex flex-col gap-step-4">
          <Notice icon={LockKeyhole}>{t('Milestones are private. They mark your own consistency, never body weight, symptoms or how much you exercise compared with others.', 'Hatua muhimu ni za faragha. Zinaonyesha mwendelezo wako, si uzito wa mwili, dalili au kiasi cha mazoezi ukilinganishwa na wengine.')}</Notice>
          <Card className="!py-step-2">
            <ul className="flex flex-col">
              {MILESTONES.map((m) => (
                <li key={m.id} className="flex items-center gap-step-3 py-step-3 border-b border-outline-variant last:border-0">
                  <Marker state="done" />
                  <RowTitle as="p" className="flex-1 min-w-0">{pick(lang, m.title)}</RowTitle>
                  <Mono as="span" className="shrink-0">{m.date}</Mono>
                </li>
              ))}
            </ul>
          </Card>
          <Meta>{t('Sample milestones for this prototype.', 'Hatua za mfano kwa kielelezo hiki.')}</Meta>
        </div>
      )}
    </div>
  )
}
