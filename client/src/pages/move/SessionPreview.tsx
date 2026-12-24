import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Bookmark, BookmarkCheck, Box, CircleAlert, Dumbbell, EyeOff, ListOrdered, Minus, Play, Plus, Rotate3d, RotateCcw, ShieldAlert, Video, type LucideIcon } from 'lucide-react'
import { useStore } from '../../store'
import { pick, useL, useT, type Bi } from '../../lib/i18n'
import { PLACE_LABEL, routineById } from '../../data/demo'
import { mmss, sessionTitle } from '../../lib/session'
import { Button, ButtonLink, Card, cn, IconButton, Meta, Mono, Notice, OptionCard, PageTitle, Photo, Pill, RowTitle, SectionTitle, Segmented, Switch, TextLink } from '../../ui'
import { SharedPhoto } from '../../ui/motion'

type View = 'front' | 'side' | 'left'
const VIEW_LABEL: Record<View, Bi> = {
  front: { en: 'Front view', sw: 'Mwonekano wa mbele' },
  side: { en: 'Side view', sw: 'Mwonekano wa pembeni' },
  left: { en: 'Rotated left', sw: 'Imezungushwa kushoto' },
}
const VIEW_SCALE: Record<View, number> = { front: 1, side: 0.35, left: 0.7 }

export default function SessionPreview() {
  const t = useT(), l = useL(), nav = useNavigate()
  const { id } = useParams()
  const lang = useStore((s) => s.lang), setLang = useStore((s) => s.setLang)
  const today = useStore((s) => s.today), updateToday = useStore((s) => s.updateToday)
  const prefs = useStore((s) => s.prefs), setPrefs = useStore((s) => s.setPrefs)
  const urgent = useStore((s) => s.urgent)
  const saved = useStore((s) => s.saved.includes(id ?? '')), toggleSaved = useStore((s) => s.toggleSaved)
  const showToast = useStore((s) => s.showToast)

  const routine = routineById(id)
  const isToday = routine.id === today.routineId
  const minutes = isToday ? today.minutes : routine.minutes
  const place = isToday ? today.place : routine.place
  const title = isToday ? sessionTitle(today, lang) : pick(lang, routine.title)
  const meta = [`${minutes} ${l('min')}`, pick(lang, PLACE_LABEL[place]), pick(lang, routine.equipment)].join(' · ')
  const finished = isToday && (today.status === 'done' || today.status === 'partial')

  let at = 0
  const chapters = routine.chapters.map((c) => {
    const start = at
    at += Math.round(c.share * minutes * 60)
    return { ...c, start }
  })

  const start = () => {
    if (!isToday) updateToday({ routineId: routine.id, minutes: routine.minutes, place: routine.place, status: 'upnext', minutesDone: 0, feedback: null, checkIn: null, assigned: false })
    nav('/check-in?next=player')
  }
  const bookmark = () => {
    toggleSaved(routine.id)
    showToast(saved ? t('Removed from Saved', 'Imeondolewa kwenye Vilivyohifadhiwa') : t('Saved', 'Imehifadhiwa'))
  }

  return (
    <div className="flex flex-col gap-step-5 rail:gap-step-8">
      <TextLink to="/move" icon={ArrowLeft} className="self-start">{l('move')}</TextLink>

      <div className="grid grid-cols-1 rail:grid-cols-12 gap-step-5 rail:gap-step-8 items-start">
        <div className="rail:col-span-7 flex flex-col gap-step-3">
          <SharedPhoto name={`routine-${routine.id}`}><Photo src={routine.image} alt={routine.alt} className="w-full aspect-video rounded-media" /></SharedPhoto>
          <Notice icon={EyeOff}>{t('Recorded demonstration. Your movements are not being watched.', 'Maonyesho yaliyorekodiwa. Mienendo yako haifuatiliwi.')}</Notice>
        </div>

        <div className="rail:col-span-5 flex flex-col gap-step-5">
          <div className="flex items-start justify-between gap-step-3">
            <PageTitle>{title}</PageTitle>
            <IconButton icon={saved ? BookmarkCheck : Bookmark} label={saved ? t('Remove bookmark', 'Ondoa alamisho') : t('Bookmark this routine', 'Alamisha mazoezi haya')} aria-pressed={saved} onClick={bookmark} />
          </div>
          <div className="flex flex-col gap-step-2">
            <Mono>{meta}</Mono>
            <div className="flex flex-wrap gap-step-2">
              <Pill icon={Video}>{t('Recorded instructor', 'Mkufunzi aliyerekodiwa')}</Pill>
              <Pill>{routine.experience === 'Beginner' ? t('Beginner', 'Kiwango cha mwanzo') : t('Some experience', 'Uzoefu kiasi')}</Pill>
            </div>
          </div>

          {urgent ? (
            <Notice tone="urgent" icon={ShieldAlert} role="alert" className="p-step-4">
              <p className="font-title text-title-row-mobile">{t('Your activity is stopped.', 'Mazoezi yako yamesimamishwa.')}</p>
              <ButtonLink to="/recovery/help?urgent=1" variant="secondary" size="sm" className="mt-step-3">{t('View emergency options', 'Angalia msaada wa dharura')}</ButtonLink>
            </Notice>
          ) : (
            <div className="flex flex-col gap-step-2">
              <Button icon={Play} onClick={start} className="self-stretch sm:self-start">{t('Check in and start', 'Fanya tathmini kisha anza')}</Button>
              {finished && <Meta>{t(`Already saved today · ${today.minutesDone} min. Starting again records a new session.`, `Yamehifadhiwa leo · dakika ${today.minutesDone}. Ukianza tena, mazoezi mapya yatarekodiwa.`)}</Meta>}
            </div>
          )}

          <fieldset className="flex flex-col gap-step-2">
            <legend className="font-label text-label-meta font-semibold mb-step-2">{t('How do you want to be guided?', 'Ungependa kuongozwa vipi?')}</legend>
            <OptionCard icon={Video} selected={prefs.guidance === 'video'} onClick={() => setPrefs({ guidance: 'video' })} title={t('Video coach', 'Kocha wa video')} description={t('A recorded instructor shows each step.', 'Mkufunzi aliyerekodiwa anaonyesha kila hatua.')} />
            <OptionCard icon={ListOrdered} selected={prefs.guidance === 'illustrated'} onClick={() => setPrefs({ guidance: 'illustrated' })} title={t('Illustrated steps', 'Hatua kwa picha')} description={t('Numbered still steps. Uses less data.', 'Hatua zenye namba bila video. Hutumia data kidogo.')} />
          </fieldset>

          <div className="flex flex-col border-y border-outline-variant divide-y divide-outline-variant">
            <div className="flex flex-wrap items-center justify-between gap-step-3 py-step-3">
              <span className="font-label text-label-control">{t('Language', 'Lugha')}</span>
              <Segmented label={t('Language', 'Lugha')} value={lang} onChange={setLang} options={[{ id: 'en', label: 'English' }, { id: 'sw', label: 'Kiswahili' }]} />
            </div>
            <Switch checked={prefs.captions} onChange={(v) => setPrefs({ captions: v })} label={t('Captions', 'Manukuu')} description={t('Show the spoken cues as text.', 'Onyesha maelekezo yanayosemwa kama maandishi.')} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 rail:grid-cols-12 gap-step-5 rail:gap-step-8 items-start">
        <section aria-labelledby="chapters" className="rail:col-span-7 flex flex-col gap-step-3">
          <SectionTitle id="chapters" right={<Mono as="span">{mmss(minutes * 60)}</Mono>}>{t('In this session', 'Ndani ya mazoezi haya')}</SectionTitle>
          <ol className="border-t border-outline-variant divide-y divide-outline-variant">
            {chapters.map((c, i) => (
              <li key={i} className="flex items-baseline gap-step-3 py-step-3">
                <Mono as="span" className="w-12 shrink-0">{mmss(c.start)}</Mono>
                <span className="flex flex-col gap-step-1 min-w-0">
                  <RowTitle as="span">{pick(lang, c.title)}</RowTitle>
                  <span className="font-body text-label-meta text-on-surface-variant">{pick(lang, c.cue)}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <div className="rail:col-span-5 flex flex-col gap-step-3">
          <Disclosure icon={Dumbbell} title={t('What you’ll need', 'Utakachohitaji')}>
            <li>{t('Enough clear floor to stretch both arms out.', 'Nafasi ya kutosha sakafuni kunyoosha mikono yote.')}</li>
            <li>{pick(lang, routine.equipment)}{routine.equipment.en === 'No equipment' ? t('. A chair nearby helps if you want support.', '. Kiti kilicho karibu husaidia ukihitaji kujishikiza.') : ''}</li>
            <li>{t('Comfortable clothes and water within reach.', 'Nguo zinazokupa uhuru na maji karibu nawe.')}</li>
          </Disclosure>
          <Disclosure icon={CircleAlert} title={t('When to stop', 'Wakati wa kuacha')}>
            <li>{t('Stop if you feel new or sharp pain, dizziness or chest discomfort.', 'Acha ukihisi maumivu mapya au makali, kizunguzungu au usumbufu kifuani.')}</li>
            <li>{t('Rest whenever you need to. You can pause at any point.', 'Pumzika wakati wowote. Unaweza kusitisha muda wowote.')}</li>
            <li>{t('This routine is general movement guidance, not a medical assessment.', 'Mazoezi haya ni mwongozo wa jumla, si tathmini ya kitabibu.')}</li>
          </Disclosure>
        </div>
      </div>

      <GuideConcept />
    </div>
  )
}

function Disclosure({ icon: I, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <details className="group rounded-panel border border-outline-variant bg-surface px-step-4">
      <summary className="min-h-[56px] flex items-center justify-between gap-step-3 cursor-pointer list-none font-title text-title-row-mobile rounded-control [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-step-3 min-w-0"><I className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden />{title}</span>
        <Plus className="w-4 h-4 shrink-0 text-on-surface-variant group-open:hidden" strokeWidth={1.75} aria-hidden />
        <Minus className="w-4 h-4 shrink-0 text-on-surface-variant hidden group-open:block" strokeWidth={1.75} aria-hidden />
      </summary>
      <ul className="pb-step-4 pl-step-5 list-disc flex flex-col gap-step-2 font-body text-body-reading text-on-surface-variant">{children}</ul>
    </details>
  )
}

/** Concept variant only: a neutral figure whose view the person changes. Nothing is captured or tracked. */
function GuideConcept() {
  const t = useT()
  const lang = useStore((s) => s.lang)
  const [view, setView] = useState<View>('front')
  const [replays, setReplays] = useState(0)
  const btn = (v: View, label: string, icon?: typeof RotateCcw) => (
    <Button variant="secondary" size="sm" icon={icon} aria-pressed={view === v} className={cn(view === v && '!border-primary !bg-primary-container')} onClick={() => setView(v)}>{label}</Button>
  )
  return (
    <Card as="aside" aria-labelledby="guide-3d" className="flex flex-col md:flex-row gap-step-4 md:gap-step-6 md:items-center">
      <div className="w-full md:w-[240px] shrink-0 aspect-[4/3] rounded-media bg-surface-container flex items-center justify-center">
        <svg viewBox="0 0 60 100" className="h-[78%]" fill="none" stroke="#71717A" strokeWidth="3" strokeLinecap="round" role="img" aria-label={t('Neutral placeholder figure', 'Umbo la mfano lisilo la mtu halisi')} style={{ transform: `scaleX(${VIEW_SCALE[view]})` }}>
          <circle cx="30" cy="14" r="9" />
          <path d="M30 24V60M30 34L10 48M30 34L50 48M30 60L16 92M30 60L44 92" />
        </svg>
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-step-3">
        <div className="flex flex-wrap items-center gap-step-2">
          <h2 id="guide-3d" className="font-title text-title-row-mobile md:text-title-row">{t('3D guide', 'Mwongozo wa 3D')}</h2>
          <Pill icon={Box}>{t('Future preview', 'Onyesho la baadaye')}</Pill>
        </div>
        <p className="font-body text-body-reading text-on-surface-variant">{t('A concept for turning a model to see a movement from another angle. It is not part of this session and it does not see or assess you.', 'Wazo la kuzungusha umbo ili kuona zoezi kutoka upande mwingine. Si sehemu ya mazoezi haya, wala halikuoni au kukutathmini.')}</p>
        <div className="flex flex-wrap gap-step-2">
          {btn('left', t('Rotate left', 'Zungusha kushoto'), Rotate3d)}
          {btn('front', t('Front', 'Mbele'))}
          {btn('side', t('Side', 'Pembeni'))}
          <Button variant="secondary" size="sm" icon={RotateCcw} onClick={() => { setView('front'); setReplays(replays + 1) }}>{t('Replay', 'Rudia')}</Button>
        </div>
        <Mono className="!text-on-surface" >
          <span aria-live="polite">{t('View', 'Mwonekano')}: {pick(lang, VIEW_LABEL[view])}{replays > 0 ? ` · ${t('Replayed', 'Imerudiwa')} ${replays}×` : ''}</span>
        </Mono>
      </div>
    </Card>
  )
}
