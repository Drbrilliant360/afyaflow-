import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Baby, BookOpen, Box, Briefcase, CalendarCheck, Dumbbell, Footprints, House, ListOrdered, LockKeyhole, MapPinOff, Minus, Plus, ShieldCheck, Stethoscope, Wallet, type LucideIcon } from 'lucide-react'
import { useStore } from '../../../store'
import { pick, useT } from '../../../lib/i18n'
import { PLACE_LABEL, type Place } from '../../../data/demo'
import { Checkbox, Chip, cn, Field, IconButton, Input, Marker, Meta, Mono, Notice, OptionCard, Switch, TextButton, TextLink, Time24 } from '../../../ui'
import { DAYS, GOALS, NO_EQUIPMENT, withheld, type Answers, type GoalId, type Period } from './model'
import { Choice, Group, Multi, opts, Q, YesNoUnsure } from './parts'

export interface StepProps { a: Answers; set: (p: Partial<Answers>) => void }

/** O01 · Language and choices. Service terms are separate from the optional choices, which all start off. */
export function StepLanguage({ a, set }: StepProps) {
  const t = useT()
  const lang = useStore((s) => s.lang), setLang = useStore((s) => s.setLang)
  const consent = useStore((s) => s.consent), setConsent = useStore((s) => s.setConsent)
  const [summary, setSummary] = useState(false)
  return (
    <Group i={0}>
      <Q title={t('Choose your language', 'Chagua lugha yako')} hint={t('You can change this at any time.', 'Unaweza kubadili wakati wowote.')}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-step-2">
          <OptionCard selected={lang === 'en'} title="English" onClick={() => setLang('en')} />
          <OptionCard selected={lang === 'sw'} title="Kiswahili" onClick={() => setLang('sw')} />
        </div>
      </Q>
      <Q title={t('Required to use AfyaFlow', 'Inahitajika ili kutumia AfyaFlow')}>
        <div className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant">
          <Checkbox checked={a.adult} onChange={(v) => set({ adult: v })}>{t('I am 18 years old or older.', 'Nina umri wa miaka 18 au zaidi.')}</Checkbox>
          <Checkbox checked={a.terms} onChange={(v) => set({ terms: v })}>{t('I agree to the service terms.', 'Ninakubali masharti ya huduma.')}</Checkbox>
        </div>
        <div>
          <TextButton aria-expanded={summary} aria-controls="privacy-summary" onClick={() => setSummary(!summary)}>{t('Read privacy summary', 'Soma muhtasari wa faragha')}</TextButton>
          {summary && (
            <div id="privacy-summary" className="enter mt-step-2 p-step-4 rounded-control bg-surface-container font-body text-label-meta text-on-surface-variant flex flex-col gap-step-2">
              <p>{t('Your answers are used to build your plan. They are kept on this device and in your account.', 'Majibu yako hutumika kutengeneza mpango wako. Huhifadhiwa kwenye kifaa hiki na kwenye akaunti yako.')}</p>
              <p>{t('Nothing is shared with a clinic or used for research unless you switch it on below. You can switch it off again in Settings.', 'Hakuna kinachoshirikiwa na kliniki wala kutumika kwa utafiti isipokuwa ukiwashe hapa chini. Unaweza kuzima tena kwenye Mipangilio.')}</p>
            </div>
          )}
        </div>
      </Q>
      <Q title={t('Your choices', 'Chaguo zako')} optional hint={t('All off until you turn them on. AfyaFlow works without them.', 'Zote zimezimwa hadi uziwashe. AfyaFlow inafanya kazi bila hizo.')}>
        <div className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant">
          <Switch checked={consent.research} onChange={(v) => setConsent({ research: v })} label={t('Research', 'Utafiti')} description={t('Use my activity, without my name, to improve AfyaFlow.', 'Tumia shughuli zangu, bila jina langu, kuboresha AfyaFlow.')} />
          <Switch checked={consent.reminders} onChange={(v) => setConsent({ reminders: v })} label={t('Reminders', 'Vikumbusho')} description={t('Remind me about sessions and meals I plan.', 'Nikumbushe kuhusu mazoezi na milo ninayopanga.')} />
          <Switch checked={consent.clinicSharing} onChange={(v) => setConsent({ clinicSharing: v })} label={t('Clinic sharing', 'Kushiriki na kliniki')} description={t('Share assigned-plan progress with my clinic.', 'Shiriki maendeleo ya mpango niliopangiwa na kliniki yangu.')} />
        </div>
      </Q>
    </Group>
  )
}

const GOAL_ICON: Record<GoalId, LucideIcon> = { gym: Dumbbell, home: House, budget: Wallet, childbirth: Baby, recovery: Stethoscope, routine: CalendarCheck }

/** O02 · Goals. A priority is only asked once more than one goal is chosen. */
export function StepGoals({ a, set }: StepProps) {
  const t = useT(), lang = useStore((s) => s.lang)
  const toggle = (id: GoalId) => {
    const goals = a.goals.includes(id) ? a.goals.filter((g) => g !== id) : [...a.goals, id]
    set({ goals, priority: goals.length === 1 ? goals[0] : a.priority && goals.includes(a.priority) ? a.priority : null })
  }
  return (
    <Group i={0}>
      <Q title={t('Choose all that apply', 'Chagua yote yanayokuhusu')}>
        <div className="flex flex-col gap-step-2">
          {GOALS.map((g) => <OptionCard key={g.id} selected={a.goals.includes(g.id)} icon={GOAL_ICON[g.id]} title={pick(lang, g.label)} onClick={() => toggle(g.id)} className="!p-step-4" />)}
        </div>
      </Q>
      {a.goals.includes('recovery') && <Notice icon={LockKeyhole} className="enter">{t('Recovery exercises come only from your physiotherapist. AfyaFlow will not suggest any until they assign a plan.', 'Mazoezi ya urejeshaji hutoka kwa mtaalamu wako wa fiziotherapia tu. AfyaFlow haitapendekeza yoyote hadi akupangie mpango.')}</Notice>}
      {a.goals.length > 1 && (
        <div className="enter">
          <Q title={t('Which comes first?', 'Lipi linatangulia?')} hint={t('Your first week leans towards this goal.', 'Wiki yako ya kwanza itaegemea lengo hili.')}>
            <Choice options={GOALS.filter((g) => a.goals.includes(g.id))} value={a.priority ?? ''} onChange={(id) => set({ priority: id as GoalId })} />
          </Q>
        </div>
      )}
    </Group>
  )
}

const REGIONS = ['Dar es Salaam', 'Arusha', 'Dodoma', 'Iringa', 'Kigoma', 'Kilimanjaro', 'Mbeya', 'Morogoro', 'Mtwara', 'Mwanza', 'Tanga', 'Zanzibar']

/** O03 · About you. Location is typed or declined; the device is never asked for GPS. */
export function StepAbout({ a, set }: StepProps) {
  const t = useT()
  const lang = useStore((s) => s.lang), setLang = useStore((s) => s.setLang)
  const [query, setQuery] = useState('')
  const matches = query.trim() ? REGIONS.filter((r) => r.toLowerCase().includes(query.trim().toLowerCase())) : []
  return (
    <>
      <Group i={0}>
        <Q title={t('Age band', 'Kundi la umri')} hint={t('Age helps set a sensible starting pace. AfyaFlow is for adults only.', 'Umri husaidia kuweka kasi ya kuanzia inayofaa. AfyaFlow ni kwa watu wazima tu.')}>
          <Choice options={opts(['18–29', '18–29'], ['30–39', '30–39'], ['40–49', '40–49'], ['50–59', '50–59'], ['60 or older', '60 au zaidi'])} value={a.ageBand} onChange={(ageBand) => set({ ageBand })} />
        </Q>
        <Q title={t('Usual daily activity', 'Shughuli za kawaida za kila siku')} optional hint={t('Work that keeps you sitting or on your feet changes how much movement to add.', 'Kazi ya kukaa au ya kusimama hubadilisha kiasi cha mazoezi ya kuongeza.')}>
          <Choice options={opts(['Mostly sitting', 'Nakaa muda mwingi'], ['On my feet', 'Nasimama muda mwingi'], ['Physical work', 'Kazi ya nguvu'], ['It varies', 'Inabadilika'])} value={a.activity} onChange={(activity) => set({ activity })} />
        </Q>
      </Group>
      <Group i={1}>
        <Q title={t('Approximate region', 'Mkoa kwa makadirio')} optional hint={t('Used for local foods and typical prices. We never ask for your device location.', 'Hutumika kwa vyakula vya eneo lako na bei za kawaida. Hatuombi kamwe eneo la kifaa chako.')}>
          {a.regionMode === 'none' ? (
            <Notice icon={MapPinOff}>{t('No region saved. Food suggestions stay general.', 'Hakuna mkoa uliohifadhiwa. Mapendekezo ya chakula yatabaki ya jumla.')}</Notice>
          ) : a.regionMode === 'manual' ? (
            <Field label={t('Region or town', 'Mkoa au mji')} htmlFor="region-manual">
              <Input id="region-manual" value={a.region} onChange={(e) => set({ region: e.target.value })} autoComplete="address-level1" />
            </Field>
          ) : (
            <Field label={t('Search regions', 'Tafuta mkoa')} htmlFor="region-search" hint={a.region ? `${t('Selected', 'Umechagua')}: ${a.region}` : undefined}>
              <Input id="region-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
              {query.trim() && (
                <ul className="rounded-control border border-outline-variant divide-y divide-outline-variant bg-surface" aria-label={t('Matching regions', 'Mikoa inayolingana')}>
                  {matches.map((r) => (
                    <li key={r}><button type="button" onClick={() => { set({ region: r }); setQuery('') }} className="w-full text-left min-h-[44px] px-step-4 font-body text-body-reading hover:bg-surface-container">{r}</button></li>
                  ))}
                  {matches.length === 0 && <li className="px-step-4 py-step-3 font-label text-label-meta text-on-surface-variant">{t('No match. Enter it manually instead.', 'Hakuna kinacholingana. Andika mwenyewe.')}</li>}
                </ul>
              )}
            </Field>
          )}
          <div className="flex flex-wrap gap-x-step-5">
            {a.regionMode !== 'search' && <TextButton onClick={() => set({ regionMode: 'search' })}>{t('Search regions', 'Tafuta mkoa')}</TextButton>}
            {a.regionMode !== 'manual' && <TextButton onClick={() => set({ regionMode: 'manual' })}>{t('Enter manually', 'Andika mwenyewe')}</TextButton>}
            {a.regionMode !== 'none' && <TextButton onClick={() => set({ regionMode: 'none', region: '' })}>{t('Prefer not to say', 'Sipendi kusema')}</TextButton>}
          </div>
        </Q>
      </Group>
      <Group i={2}>
        <Q title={t('Preferred language', 'Lugha unayopendelea')}>
          <Choice options={[{ id: 'en', label: { en: 'English' } }, { id: 'sw', label: { en: 'Kiswahili' } }]} value={lang} onChange={(id) => setLang(id === 'sw' ? 'sw' : 'en')} />
        </Q>
      </Group>
    </>
  )
}

const URGENT_SIGNS = opts(['Chest pain, fainting or trouble breathing', 'Maumivu ya kifua, kuzimia au kushindwa kupumua'], ['Heavy bleeding', 'Kutokwa damu nyingi'])
const OTHER_SIGNS = opts(['New or worsening pain', 'Maumivu mapya au yanayoongezeka'], ['Swelling', 'Uvimbe'], ['Something else', 'Jambo jingine'])

/** O04 · Safety. Follow-ups appear only after "Yes"; an urgent sign leaves setup immediately. */
export function StepSafety({ a, set }: StepProps) {
  const t = useT(), nav = useNavigate()
  const setUrgent = useStore((s) => s.setUrgent), setAuth = useStore((s) => s.setAuth)
  const symptoms = (list: string[]) => {
    set({ symptomList: list })
    if (list.some((s) => URGENT_SIGNS.some((u) => u.id === s))) { setAuth({ onboardingStep: 4 }); setUrgent(true); nav('/recovery/help?urgent=1') }
  }
  const q1 = t('Has a clinician given you restrictions?', 'Je, mtaalamu wa afya amekupa vikwazo?')
  const q2 = t('Have you had recent treatment or surgery?', 'Je, umepata matibabu au upasuaji hivi karibuni?')
  const q3 = t('Have you given birth in the last year?', 'Je, umejifungua ndani ya mwaka uliopita?')
  const q4 = t('Do you have any new symptoms?', 'Je, una dalili zozote mpya?')
  return (
    <>
      <Group i={0}>
        <Q title={q1}>
          <YesNoUnsure label={q1} value={a.restrictions} onChange={(v) => set({ restrictions: v, safetyChoice: null })} />
          {a.restrictions === 'yes' && <div className="enter"><Q title={t('What do they apply to?', 'Vinahusu nini?')} optional><Choice options={opts(['Movement', 'Mazoezi'], ['Food', 'Chakula'], ['Both', 'Vyote'])} value={a.restrictionsApply} onChange={(restrictionsApply) => set({ restrictionsApply })} /></Q></div>}
        </Q>
      </Group>
      <Group i={1}>
        <Q title={q2}>
          <YesNoUnsure label={q2} value={a.treatment} onChange={(v) => set({ treatment: v, safetyChoice: null })} />
          {a.treatment === 'yes' && <div className="enter"><Q title={t('When?', 'Lini?')} optional><Choice options={opts(['In the last 4 weeks', 'Ndani ya wiki 4 zilizopita'], ['1–3 months ago', 'Miezi 1–3 iliyopita'], ['Earlier', 'Kabla ya hapo'])} value={a.treatmentWhen} onChange={(treatmentWhen) => set({ treatmentWhen })} /></Q></div>}
        </Q>
      </Group>
      <Group i={2}>
        <Q title={q3}>
          <YesNoUnsure label={q3} value={a.childbirth} onChange={(v) => set({ childbirth: v, safetyChoice: null })} />
          {a.childbirth === 'yes' && <div className="enter"><Q title={t('How long ago?', 'Muda gani uliopita?')} optional><Choice options={opts(['Less than 6 weeks', 'Chini ya wiki 6'], ['6–12 weeks', 'Wiki 6–12'], ['More than 12 weeks', 'Zaidi ya wiki 12'])} value={a.childbirthWhen} onChange={(childbirthWhen) => set({ childbirthWhen })} /></Q></div>}
        </Q>
      </Group>
      <Group i={3}>
        <Q title={q4}>
          <YesNoUnsure label={q4} value={a.symptoms} onChange={(v) => set({ symptoms: v, safetyChoice: null, symptomList: v === 'yes' ? a.symptomList : [] })} />
          {a.symptoms === 'yes' && (
            <div className="enter">
              <Q title={t('Which of these?', 'Zipi kati ya hizi?')} hint={t('Choosing one of the first two opens urgent help straight away.', 'Ukichagua mojawapo ya mbili za kwanza, msaada wa dharura utafunguka mara moja.')}>
                <Multi options={[...URGENT_SIGNS, ...OTHER_SIGNS]} value={a.symptomList} onChange={symptoms} />
              </Q>
            </div>
          )}
        </Q>
      </Group>
      {withheld(a) && (
        <Group i={4}>
          <div className="enter flex flex-col gap-step-3">
            <Notice icon={ShieldCheck} role="status">{t('Because of these answers, personalised movement suggestions are withheld for now. Your details are not shown in summaries.', 'Kutokana na majibu haya, mapendekezo binafsi ya mazoezi yamesitishwa kwa sasa. Taarifa zako hazionyeshwi kwenye muhtasari.')}</Notice>
            <Q title={t('How would you like to continue?', 'Ungependa kuendeleaje?')}>
              <div className="flex flex-col gap-step-2">
                <OptionCard icon={BookOpen} selected={a.safetyChoice === 'general'} title={t('Continue with general information', 'Endelea na taarifa za jumla')} description={t('Food planning and general education only.', 'Kupanga chakula na elimu ya jumla tu.')} onClick={() => set({ safetyChoice: 'general' })} className="!p-step-4" />
                <OptionCard icon={Stethoscope} selected={a.safetyChoice === 'review'} title={t('Request professional review', 'Omba mapitio ya mtaalamu')} description={t('A clinician reviews your answers before any session is suggested.', 'Mtaalamu atapitia majibu yako kabla ya mazoezi yoyote kupendekezwa.')} onClick={() => set({ safetyChoice: 'review' })} className="!p-step-4" />
              </div>
            </Q>
          </div>
        </Group>
      )}
    </>
  )
}

const LENGTHS = [10, 15, 20, 30, 45]
const PLACES: Place[] = ['Home', 'Gym', 'Outdoors', 'Office']
const PLACE_ICON: Record<Place, LucideIcon> = { Home: House, Gym: Dumbbell, Outdoors: Footprints, Office: Briefcase }
const EQUIPMENT = opts(['Dumbbells', 'Dumbbells'], ['Resistance band', 'Mpira wa mazoezi'], ['Mat', 'Mkeka'], ['Chair', 'Kiti'])

export function WeekPreview({ days, start }: { days: number[]; start: string }) {
  const t = useT(), lang = useStore((s) => s.lang)
  return (
    <ul className="grid grid-cols-7 gap-step-1 text-center rounded-control border border-outline-variant p-step-2" aria-label={t('Calendar preview', 'Muhtasari wa ratiba')} aria-live="polite">
      {DAYS.map((d, i) => {
        const on = days.includes(i)
        return (
          <li key={d.full.en} className={cn('flex flex-col items-center gap-step-1 py-step-2 rounded-control', on && 'bg-primary-container')}>
            <span aria-hidden className={cn('font-label text-label-small', on ? 'text-on-primary-container font-semibold' : 'text-on-surface-variant')}>{pick(lang, d.short)}</span>
            <Marker state={on ? 'scheduled' : 'rest'} />
            <span aria-hidden className="font-mono text-label-small tnum text-on-surface-variant h-4">{on ? start : ''}</span>
            <span className="sr-only">{pick(lang, d.full)}: {on ? `${t('session at', 'mazoezi saa')} ${start}` : t('rest', 'kupumzika')}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** O05 · Movement. "I don't have equipment" and the equipment chips clear each other. */
export function StepMovement({ a, set }: StepProps) {
  const t = useT(), lang = useStore((s) => s.lang)
  const none = a.equipment.includes(NO_EQUIPMENT)
  const unit = lang === 'sw' ? 'dak' : 'min'
  return (
    <>
      <Group i={0}>
        <Q title={t('Which days?', 'Siku zipi?')}>
          <div className="flex flex-wrap gap-step-2">
            {DAYS.map((d, i) => <Chip key={d.full.en} selected={a.days.includes(i)} aria-label={pick(lang, d.full)} onClick={() => set({ days: a.days.includes(i) ? a.days.filter((x) => x !== i) : [...a.days, i].sort() })}>{pick(lang, d.short)}</Chip>)}
          </div>
        </Q>
        <Field label={t('Start time', 'Muda wa kuanza')} htmlFor="setup-start" hint={t('24-hour East Africa Time', 'Saa 24, Saa za Afrika Mashariki')}>
          <Time24 id="setup-start" label={t('Start time', 'Muda wa kuanza')} value={a.start} onChange={(v) => set({ start: v })} />
        </Field>
        <Q title={t('Session length', 'Urefu wa mazoezi')}>
          <div className="flex flex-wrap gap-step-2">{LENGTHS.map((m) => <Chip key={m} selected={a.minutes === m} onClick={() => set({ minutes: m })}>{m} {unit}</Chip>)}</div>
        </Q>
        <Q title={t('Your week', 'Wiki yako')} hint={t(`${a.days.length} sessions · ${a.days.length * a.minutes} min in total`, `Mazoezi ${a.days.length} · jumla ya dakika ${a.days.length * a.minutes}`)}>
          <WeekPreview days={a.days} start={a.start} />
        </Q>
      </Group>
      <Group i={1}>
        <Q title={t('Where will you train?', 'Utafanyia mazoezi wapi?')}>
          <div className="flex flex-wrap gap-step-2">{PLACES.map((p) => <Chip key={p} icon={PLACE_ICON[p]} selected={a.facility === p} onClick={() => set({ facility: p })}>{pick(lang, PLACE_LABEL[p])}</Chip>)}</div>
        </Q>
        <Q title={t('Equipment', 'Vifaa')} hint={none ? t('Only no-equipment sessions will be suggested.', 'Mazoezi yasiyohitaji vifaa tu ndiyo yatapendekezwa.') : undefined}>
          <Multi options={EQUIPMENT} value={a.equipment.filter((e) => e !== NO_EQUIPMENT)} onChange={(equipment) => set({ equipment })} />
          <div><Chip selected={none} onClick={() => set({ equipment: none ? [] : [NO_EQUIPMENT] })}>{t('I don’t have equipment', 'Sina vifaa')}</Chip></div>
        </Q>
      </Group>
      <Group i={2}>
        <Q title={t('Experience', 'Uzoefu')}>
          <Choice options={opts(['Beginner', 'Mwanzo'], ['Some experience', 'Uzoefu kiasi'])} value={a.experience} onChange={(id) => set({ experience: id === 'Beginner' ? 'Beginner' : 'Some experience' })} />
        </Q>
        <Q title={t('Guidance', 'Maelekezo')}>
          <div className="flex flex-col gap-step-2">
            <OptionCard icon={Box} selected={a.guidance === 'video'} title={t('3D guide', 'Mwongozo wa 3D')} description={t('An animated figure shows each move, with captions. It is drawn on your phone, so there is no video to download.', 'Umbo la michoro hai linaonyesha kila zoezi, pamoja na manukuu. Linachorwa kwenye simu yako, kwa hiyo hakuna video ya kupakua.')} onClick={() => set({ guidance: 'video' })} className="!p-step-4" />
            <OptionCard icon={ListOrdered} selected={a.guidance === 'illustrated'} title={t('Photo and steps', 'Picha na hatua')} description={t('A still photo with written steps for each move.', 'Picha moja pamoja na hatua zilizoandikwa kwa kila zoezi.')} onClick={() => set({ guidance: 'illustrated' })} className="!p-step-4" />
          </div>
        </Q>
      </Group>
    </>
  )
}

const PERIODS: { id: Period; sw: string }[] = [{ id: 'Per meal', sw: 'Kwa mlo' }, { id: 'Per day', sw: 'Kwa siku' }, { id: 'Per week', sw: 'Kwa wiki' }]
const PANTRY = opts(['Rice', 'Mchele'], ['Maize flour', 'Unga wa mahindi'], ['Beans', 'Maharage'], ['Onion', 'Kitunguu'], ['Tomato', 'Nyanya'], ['Eggs', 'Mayai'], ['Oil', 'Mafuta'])
const NEARBY = opts(['Mchicha', 'Mchicha'], ['Sukuma wiki', 'Sukuma wiki'], ['Dagaa', 'Dagaa'], ['Beans', 'Maharage'], ['Fresh fish', 'Samaki wabichi'], ['Bananas', 'Ndizi'], ['Cassava', 'Muhogo'])
const ALLERGIES = opts(['Fish', 'Samaki'], ['Groundnuts', 'Karanga'], ['Eggs', 'Mayai'], ['Milk', 'Maziwa'], ['Wheat', 'Ngano'])

/** O06 · Food. An unsure answer keeps personalised ingredient recommendations pending. */
export function StepFood({ a, set }: StepProps) {
  const t = useT()
  const q = t('Has a clinician prescribed food restrictions?', 'Je, mtaalamu wa afya amekuwekea vikwazo vya chakula?')
  return (
    <>
      <Group i={0}>
        <Q title={t('How many people do you cook for?', 'Unapikia watu wangapi?')}>
          <div className="flex items-center gap-step-3">
            <IconButton icon={Minus} label={t('Fewer people', 'Punguza watu')} disabled={a.household <= 1} onClick={() => set({ household: a.household - 1 })} />
            <Mono as="span" className="!text-on-surface w-8 text-center"><span aria-live="polite">{a.household}</span></Mono>
            <IconButton icon={Plus} label={t('More people', 'Ongeza watu')} disabled={a.household >= 12} onClick={() => set({ household: a.household + 1 })} />
          </div>
        </Q>
        <Q title={t('Budget period', 'Kipindi cha bajeti')}>
          <div className="flex flex-wrap gap-step-2">{PERIODS.map((p) => <Chip key={p.id} selected={a.period === p.id} onClick={() => set({ period: p.id })}>{t(p.id, p.sw)}</Chip>)}</div>
        </Q>
        <Field label={t('Amount in TZS', 'Kiasi kwa TZS')} htmlFor="setup-amount" hint={t('A limit you choose. Prices shown later are illustrative.', 'Kikomo unachochagua. Bei zitakazoonyeshwa ni za mfano.')}>
          <div className="flex gap-step-2 max-w-[280px]">
            <span className="h-[48px] px-step-3 shrink-0 inline-flex items-center rounded-control border border-outline-variant bg-surface-container font-mono text-mono-data text-on-surface" aria-hidden>TZS</span>
            <Input id="setup-amount" type="number" inputMode="numeric" mono min={0} step={500} value={a.amount || ''} onChange={(e) => set({ amount: Number(e.target.value) })} />
          </div>
        </Field>
      </Group>
      <Group i={1}>
        <Q title={t('Cooking access', 'Njia ya kupikia')} optional>
          <Choice options={opts(['Gas', 'Gesi'], ['Charcoal', 'Mkaa'], ['Electric', 'Umeme'], ['One burner', 'Jiko moja'], ['No kitchen', 'Sina jiko'])} value={a.cooking} onChange={(cooking) => set({ cooking })} />
        </Q>
        <Q title={t('What do you usually have at home?', 'Kwa kawaida una nini nyumbani?')} optional>
          <Multi options={PANTRY} value={a.pantry} onChange={(pantry) => set({ pantry })} />
        </Q>
        <Q title={t('What can you usually buy nearby?', 'Kwa kawaida unaweza kununua nini karibu?')} optional>
          <Multi options={NEARBY} value={a.nearby} onChange={(nearby) => set({ nearby })} />
        </Q>
      </Group>
      <Group i={2}>
        <Q title={t('Allergies', 'Mzio')} optional>
          <Multi options={ALLERGIES} value={a.allergies} onChange={(allergies) => set({ allergies, allergyUnsure: false })} />
          <div><Chip selected={a.allergyUnsure} onClick={() => set({ allergyUnsure: !a.allergyUnsure, allergies: [] })}>{t('I’m unsure', 'Sina uhakika')}</Chip></div>
        </Q>
        <Q title={t('Preferences', 'Mapendeleo')} optional>
          <Multi options={opts(['Vegetarian', 'Bila nyama'], ['Halal', 'Halali'], ['No pork', 'Bila nguruwe'], ['Less salt', 'Chumvi kidogo'])} value={a.foodPrefs} onChange={(foodPrefs) => set({ foodPrefs })} />
        </Q>
        <Q title={q} optional>
          <YesNoUnsure label={q} value={a.prescribed} onChange={(prescribed) => set({ prescribed })} />
        </Q>
        {(a.allergyUnsure || a.prescribed === 'unsure' || a.prescribed === 'yes') && (
          <Notice icon={LockKeyhole} role="status" className="enter">
            {t('Personalised ingredient recommendations stay pending until this is confirmed. You will still see general recipes with their allergens listed.', 'Mapendekezo binafsi ya viungo yanasubiri hadi hili lithibitishwe. Bado utaona mapishi ya jumla yenye vizio vilivyoorodheshwa.')}{' '}
            <TextLink to="/how-it-works#recovery-explained" className="!min-h-0">{t('How review works', 'Mapitio yanavyofanya kazi')}</TextLink>
          </Notice>
        )}
        <Meta>{t('You can update any of this later in Settings.', 'Unaweza kusasisha haya baadaye kwenye Mipangilio.')}</Meta>
      </Group>
    </>
  )
}
