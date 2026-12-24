import { useState } from 'react'
import { Bell, BellOff, CalendarDays, Clock, LockKeyhole, Pencil, Target, Wallet, type LucideIcon } from 'lucide-react'
import { useStore } from '../../../store'
import { pick, tzs, useL, useT } from '../../../lib/i18n'
import { PLACE_LABEL } from '../../../data/demo'
import { Marker, Meta, Mono, Notice, RowTitle, TextButton, TextLink } from '../../../ui'
import { DAYS, foodPending, goalLabel, NO_EQUIPMENT, relevant, withheld, type Answers } from './model'
import { Group } from './parts'

/** O07 · Review. Rows jump back to their step; a pending review is a locked row, never a session. */
export function StepReview({ a }: { a: Answers }) {
  const t = useT(), l = useL()
  const lang = useStore((s) => s.lang)
  const reminders = useStore((s) => s.consent.reminders)
  const [why, setWhy] = useState(false)
  const move = relevant(5, a), food = relevant(6, a), locked = withheld(a)
  const unit = lang === 'sw' ? 'dak' : 'min'
  const dayList = a.days.map((d) => pick(lang, DAYS[d].short)).join(', ') || t('None chosen', 'Hakuna iliyochaguliwa')
  const period = { 'Per meal': t('per meal', 'kwa mlo'), 'Per day': t('per day', 'kwa siku'), 'Per week': t('per week', 'kwa wiki') }[a.period]
  const skipped = t('Not part of your goals', 'Si sehemu ya malengo yako')

  const rows: { icon: LucideIcon; label: string; value: string; step: number; mono?: boolean }[] = [
    { icon: Target, label: t('Goals', 'Malengo'), value: a.goals.map((g) => pick(lang, goalLabel(g))).join(', ') || t('None chosen', 'Hakuna lililochaguliwa'), step: 2 },
    { icon: CalendarDays, label: t('Available days', 'Siku unazopatikana'), value: move ? dayList : skipped, step: 5 },
    { icon: Clock, label: t('Preferred time', 'Muda unaopendelea'), value: move ? `${a.start} · ${a.minutes} ${unit}` : skipped, step: 5, mono: move },
    { icon: Wallet, label: t('Food budget', 'Bajeti ya chakula'), value: food ? `${tzs(a.amount)} ${period} · ${a.household}` : skipped, step: 6, mono: food },
    { icon: reminders ? Bell : BellOff, label: t('Reminder settings', 'Mipangilio ya vikumbusho'), value: reminders ? t('On', 'Vimewashwa') : t('Off. You did not turn reminders on.', 'Vimezimwa. Hukuwasha vikumbusho.'), step: 1 },
  ]
  const used = [
    a.priority && `${t('Priority', 'Kipaumbele')}: ${pick(lang, goalLabel(a.priority))}`,
    move && `${t('Place', 'Mahali')}: ${pick(lang, PLACE_LABEL[a.facility])}`,
    move && `${t('Equipment', 'Vifaa')}: ${a.equipment.includes(NO_EQUIPMENT) || a.equipment.length === 0 ? l('noEquipment') : a.equipment.join(', ')}`,
    move && `${t('Experience', 'Uzoefu')}: ${a.experience === 'Beginner' ? t('Beginner', 'Mwanzo') : t('Some experience', 'Uzoefu kiasi')}`,
    move && `${t('Guidance', 'Maelekezo')}: ${a.guidance === 'video' ? t('3D guide', 'Mwongozo wa 3D') : t('Photo and steps', 'Picha na hatua')}`,
    food && a.pantry.length > 0 && `${t('At home', 'Nyumbani')}: ${a.pantry.join(', ')}`,
    a.region && `${t('Region', 'Mkoa')}: ${a.region}`,
    `${t('Safety questions', 'Maswali ya usalama')}: ${t('Answered', 'Yamejibiwa')}`,
  ].filter((x): x is string => !!x)

  return (
    <Group i={0}>
      <section aria-labelledby="week-h" className="flex flex-col gap-step-3">
        <RowTitle as="h2" className="!font-semibold"><span id="week-h">{t('First week', 'Wiki ya kwanza')}</span></RowTitle>
        <ul className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant">
          {locked && (
            <li className="py-step-3 flex items-start gap-step-3">
              <LockKeyhole className="w-5 h-5 shrink-0 mt-[2px] text-on-surface-variant" strokeWidth={1.75} aria-hidden />
              <div className="flex flex-col gap-step-1">
                <RowTitle as="p">{a.safetyChoice === 'review' ? t('Awaiting professional review', 'Inasubiri mapitio ya mtaalamu') : t('Movement sessions withheld', 'Mazoezi yamesitishwa')}</RowTitle>
                <Meta>{a.safetyChoice === 'review'
                  ? t('Locked. No session is suggested until a clinician has reviewed your answers.', 'Imefungwa. Hakuna mazoezi yanayopendekezwa hadi mtaalamu apitie majibu yako.')
                  : t('Locked. You chose to continue with general information only.', 'Imefungwa. Ulichagua kuendelea na taarifa za jumla tu.')}</Meta>
              </div>
            </li>
          )}
          {move && !locked && DAYS.map((d, i) => {
            const on = a.days.includes(i)
            return (
              <li key={d.full.en} className="py-step-2 min-h-[48px] flex items-center gap-step-3">
                <Marker state={on ? 'scheduled' : 'rest'} />
                <span className="font-label text-label-control w-24 shrink-0">{pick(lang, d.full)}</span>
                {on ? <Mono as="span" className="min-w-0">{a.start} · {a.minutes} {unit} · {pick(lang, PLACE_LABEL[a.facility])}</Mono> : <span className="font-label text-label-meta text-on-surface-variant">{t('Rest day', 'Siku ya kupumzika')}</span>}
              </li>
            )
          })}
          {a.goals.includes('recovery') && (
            <li className="py-step-3 flex items-start gap-step-3">
              <LockKeyhole className="w-5 h-5 shrink-0 mt-[2px] text-on-surface-variant" strokeWidth={1.75} aria-hidden />
              <div className="flex flex-col gap-step-1">
                <RowTitle as="p">{t('Recovery plan', 'Mpango wa urejeshaji')}</RowTitle>
                <Meta>{t('Locked. Exercises appear here only after your physiotherapist assigns them.', 'Imefungwa. Mazoezi yataonekana hapa baada ya mtaalamu wako kuyapanga tu.')}</Meta>
              </div>
            </li>
          )}
          {food && (
            <li className="py-step-3 flex items-start gap-step-3">
              {foodPending(a) ? <LockKeyhole className="w-5 h-5 shrink-0 mt-[2px] text-on-surface-variant" strokeWidth={1.75} aria-hidden /> : <Marker state="scheduled" />}
              <div className="flex flex-col gap-step-1">
                <RowTitle as="p">{t('Meal planning', 'Kupanga milo')}</RowTitle>
                {foodPending(a)
                  ? <Meta>{t('Personalised ingredient recommendations are pending. General recipes only.', 'Mapendekezo binafsi ya viungo yanasubiri. Mapishi ya jumla tu.')}</Meta>
                  : <Mono>{tzs(a.amount)} {period}</Mono>}
              </div>
            </li>
          )}
        </ul>
      </section>

      <section aria-labelledby="answers-h" className="flex flex-col gap-step-3">
        <RowTitle as="h2"><span id="answers-h">{t('Your answers', 'Majibu yako')}</span></RowTitle>
        <dl className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant">
          {rows.map((r) => (
            <div key={r.label} className="py-step-2 flex items-center justify-between gap-step-3">
              <r.icon className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden />
              <div className="flex-1 min-w-0 flex flex-col">
                <dt className="font-label text-label-meta text-on-surface-variant">{r.label}</dt>
                <dd className={r.mono ? 'font-mono text-mono-data tnum text-on-surface' : 'font-body text-body-reading text-on-surface'}>{r.value}</dd>
              </div>
              <TextLink to={`/setup/${r.step}`} aria-label={`${t('Edit', 'Hariri')}: ${r.label}`} icon={Pencil} className="shrink-0">{t('Edit', 'Hariri')}</TextLink>
            </div>
          ))}
        </dl>
      </section>

      <div>
        <TextButton aria-expanded={why} aria-controls="why-plan" onClick={() => setWhy(!why)}>{l('whyThisPlan')}</TextButton>
        {why && (
          <ul id="why-plan" className="enter mt-step-2 p-step-4 rounded-control bg-surface-container font-label text-label-meta text-on-surface-variant flex flex-col gap-step-1">
            {used.map((u) => <li key={u}>{u}</li>)}
          </ul>
        )}
      </div>
      {!reminders && <Notice icon={BellOff}>{t('Permissions you declined stay off. You can turn them on later in Settings.', 'Ruhusa ulizokataa zinabaki zimezimwa. Unaweza kuziwasha baadaye kwenye Mipangilio.')}</Notice>}
    </Group>
  )
}
