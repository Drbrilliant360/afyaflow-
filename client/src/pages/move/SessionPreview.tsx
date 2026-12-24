import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Bookmark, BookmarkCheck, Box, CircleAlert, Dumbbell, EyeOff, Image, Minus, Play, Plus, ShieldAlert, type LucideIcon } from 'lucide-react'
import { useStore } from '../../store'
import { pick, useL, useT } from '../../lib/i18n'
import { PLACE_LABEL, routineById } from '../../data/demo'
import { mmss, sessionTitle } from '../../lib/session'
import { ExerciseGuide } from '../../guide/ExerciseGuide'
import { webglAvailable } from '../../guide/catalog'
import { Button, ButtonLink, cn, IconButton, Meta, Mono, Notice, OptionCard, PageTitle, Photo, Pill, RowTitle, SectionTitle, Segmented, Switch, TextLink } from '../../ui'
import { SharedPhoto } from '../../ui/motion'

/** The figure waves hello the first time a session preview is opened, once in a visit to the app. */
let greeted = false

export default function SessionPreview() {
  const t = useT(), l = useL(), nav = useNavigate()
  const { id } = useParams()
  const lang = useStore((s) => s.lang), setLang = useStore((s) => s.setLang)
  const today = useStore((s) => s.today), updateToday = useStore((s) => s.updateToday)
  const prefs = useStore((s) => s.prefs), setPrefs = useStore((s) => s.setPrefs)
  const urgent = useStore((s) => s.urgent)
  const saved = useStore((s) => s.saved.includes(id ?? '')), toggleSaved = useStore((s) => s.toggleSaved)
  const showToast = useStore((s) => s.showToast)
  // Which move the guide is showing. Choosing a row below changes it.
  const [pickedMove, setShown] = useState(0)
  const [greet] = useState(() => !greeted)
  useEffect(() => { greeted = true }, [])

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

  const shown = Math.min(pickedMove, chapters.length - 1)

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

      {/* One grid: the guide follows the photo down the left side, whatever the height of the right side. */}
      <div className="grid grid-cols-1 rail:grid-cols-12 rail:grid-rows-[auto_1fr] gap-x-step-8 gap-y-step-5 rail:gap-y-step-8 items-start">
        <div className="min-w-0 rail:col-span-7 rail:row-start-1 flex flex-col gap-step-3">
          <SharedPhoto name={`routine-${routine.id}`}><Photo src={routine.image} alt={routine.alt} className="w-full aspect-video rounded-media" /></SharedPhoto>
          <Notice icon={EyeOff}>{t('Each move is shown by an animated guide. Your movements are not being watched.', 'Kila zoezi linaonyeshwa na mwongozo wa michoro hai. Mienendo yako haifuatiliwi.')}</Notice>
        </div>

        <div className="min-w-0 rail:col-span-5 rail:col-start-8 rail:row-start-1 rail:row-span-2 flex flex-col gap-step-5">
          <div className="flex items-start justify-between gap-step-3">
            <PageTitle>{title}</PageTitle>
            <IconButton icon={saved ? BookmarkCheck : Bookmark} label={saved ? t('Remove bookmark', 'Ondoa alamisho') : t('Bookmark this routine', 'Alamisha mazoezi haya')} aria-pressed={saved} onClick={bookmark} />
          </div>
          <div className="flex flex-col gap-step-2">
            <Mono>{meta}</Mono>
            <div className="flex flex-wrap gap-step-2">
              <Pill icon={Box}>{t('Animated 3D guide', 'Mwongozo wa 3D wa michoro hai')}</Pill>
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
            <OptionCard icon={Box} selected={prefs.guidance === 'video'} onClick={() => setPrefs({ guidance: 'video' })} title={t('3D guide', 'Mwongozo wa 3D')} description={t('An animated figure shows each move. Drawn on your device, so there is no video to download.', 'Umbo la michoro hai linaonyesha kila zoezi. Linachorwa kwenye kifaa chako, kwa hiyo hakuna video ya kupakua.')} />
            <OptionCard icon={Image} selected={prefs.guidance === 'illustrated'} onClick={() => setPrefs({ guidance: 'illustrated' })} title={t('Photo and steps', 'Picha na hatua')} description={t('A still photo with the written steps.', 'Picha moja pamoja na hatua zilizoandikwa.')} />
            {prefs.lowData && prefs.guidance === 'illustrated' && <Meta>{t('Low data mode is on, so the session uses the 3D guide: it needs no download.', 'Hali ya data kidogo imewashwa, kwa hiyo mazoezi yatatumia mwongozo wa 3D: hauhitaji kupakua chochote.')}</Meta>}
          </fieldset>

          <div className="flex flex-col border-y border-outline-variant divide-y divide-outline-variant">
            <div className="flex flex-wrap items-center justify-between gap-step-3 py-step-3">
              <span className="font-label text-label-control">{t('Language', 'Lugha')}</span>
              <Segmented label={t('Language', 'Lugha')} value={lang} onChange={setLang} options={[{ id: 'en', label: 'English' }, { id: 'sw', label: 'Kiswahili' }]} />
            </div>
            <Switch checked={prefs.captions} onChange={(v) => setPrefs({ captions: v })} label={t('Captions', 'Manukuu')} description={t('Show the spoken cues as text.', 'Onyesha maelekezo yanayosemwa kama maandishi.')} />
          </div>

          <div className="flex flex-col gap-step-3">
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

        <section aria-labelledby="chapters" className="min-w-0 rail:col-span-7 rail:col-start-1 rail:row-start-2 flex flex-col gap-step-3">
          <SectionTitle id="chapters" right={<Mono as="span">{mmss(minutes * 60)}</Mono>}>{t('In this session', 'Ndani ya mazoezi haya')}</SectionTitle>
          {webglAvailable() ? (
            <>
              <ExerciseGuide clip={chapters[shown].clip} intro={greet ? 'wave' : undefined} className="w-full aspect-[4/3] md:aspect-video" fallback={null}>
                <span className="flex items-center gap-step-2 min-w-0">
                  <Pill icon={Box}>{t('3D guide', 'Mwongozo wa 3D')}</Pill>
                  <span className="min-w-0 truncate font-label text-label-meta text-on-surface">{pick(lang, chapters[shown].title)}</span>
                </span>
              </ExerciseGuide>
              <Meta>{t('Choose a move below to see it. The guide is an animated illustration: it does not see or assess you, and it does not replace a demonstration from a health professional.', 'Chagua zoezi hapa chini ili kuliona. Mwongozo ni mchoro hai: haukuoni wala kukutathmini, na hauchukui nafasi ya maonyesho ya mtaalamu wa afya.')}</Meta>
            </>
          ) : (
            <Meta>{t('This browser cannot draw the 3D guide, so the session shows written steps instead.', 'Kivinjari hiki hakiwezi kuchora mwongozo wa 3D, kwa hiyo mazoezi yataonyesha hatua zilizoandikwa.')}</Meta>
          )}
          <ol className="border-t border-outline-variant divide-y divide-outline-variant">
            {chapters.map((c, i) => (
              <li key={i}>
                <button type="button" aria-pressed={i === shown} onClick={() => setShown(i)} className={cn('w-full flex items-baseline gap-step-3 py-step-3 px-step-2 text-left rounded-control', i === shown ? 'bg-primary-container' : 'hover:bg-surface-container')}>
                  <Mono as="span" className={cn('w-12 shrink-0', i === shown && '!text-on-primary-container')}>{mmss(c.start)}</Mono>
                  <span className="flex flex-col gap-step-1 min-w-0">
                    <RowTitle as="span" className={cn(i === shown && '!text-on-primary-container')}>{pick(lang, c.title)}</RowTitle>
                    <span className={cn('font-body text-label-meta', i === shown ? 'text-on-primary-container' : 'text-on-surface-variant')}>{pick(lang, c.cue)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      </div>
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
