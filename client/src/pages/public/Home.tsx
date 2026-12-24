import { useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { ChevronDown, Eye, LockKeyhole, ShieldCheck } from 'lucide-react'
import { useStore } from '../../store'
import { tzs, useT } from '../../lib/i18n'
import { IMG } from '../../data/demo'
import { PHOTOS } from '../../lib/photos'
import { Backdrop, ButtonLink, Card, Checkbox, Chip, cn, Meta, Mono, Notice, Photo, Pill, RowTitle, TextLink } from '../../ui'
import { delay, Reveal } from '../../ui/motion'

const wrap = 'max-w-[1200px] mx-auto px-step-4 md:px-step-8'
const h2 = 'font-display text-headline-public-mobile md:text-headline-public text-on-surface text-balance'

/** W01 · Public home. Each demonstration is a working preview built from the app's own components. */
export default function Home() {
  const t = useT()
  // Arriving from another page: this page may load after the router moved, so jump to the section on mount.
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [])

  const faqs = [
    { q: t('Can I use Kiswahili?', 'Naweza kutumia Kiswahili?'), a: t('Yes. Switch between Kiswahili and English at any time from the top of the page or in Settings. Your plan stays the same.', 'Ndiyo. Badili kati ya Kiswahili na Kiingereza wakati wowote juu ya ukurasa au kwenye Mipangilio. Ratiba yako inabaki ileile.') },
    { q: t('Can I use less data?', 'Naweza kutumia data kidogo?'), a: t('Yes. The exercise guide is an animation drawn on your phone, so there is no video to download. Low data mode also loads smaller photos, and saved sessions stay on your device for when you are offline.', 'Ndiyo. Mwongozo wa mazoezi ni michoro hai inayochorwa kwenye simu yako, kwa hiyo hakuna video ya kupakua. Hali ya data kidogo pia hupakia picha ndogo, na mazoezi uliyohifadhi hubaki kwenye kifaa chako kwa matumizi bila mtandao.') },
    { q: t('Who controls my recovery plan?', 'Nani anasimamia mpango wangu wa urejeshaji?'), a: t('Your physiotherapist. AfyaFlow shows the exercises they assign and never changes repetitions, load or duration on its own. You can ask for a review at any time.', 'Mtaalamu wako wa fiziotherapia. AfyaFlow huonyesha mazoezi aliyokupangia na haibadilishi marudio, uzito au muda yenyewe. Unaweza kuomba mapitio wakati wowote.') },
  ]

  return (
    <div className="flex flex-col">
      <div className="relative isolate overflow-hidden bg-canvas">
      <div className="leaf-shadow absolute inset-0 -z-10 opacity-70" aria-hidden />
      <section className={cn(wrap, 'w-full py-step-8 md:py-step-16 grid grid-cols-1 rail:grid-cols-12 gap-step-6 rail:gap-step-8 items-center')}>
        <div className="rail:col-span-7 flex flex-col gap-step-5 md:gap-step-6 items-start">
          <h1 className="font-display text-display-public-mobile md:text-display-public text-on-surface">
            <span className="block rise">{t('A health plan', 'Mpango wa afya')}</span>
            <span className="block rise" style={delay(70)}>
              {t('that fits your', 'unaoendana na')}{' '}
              <span aria-hidden className="hidden md:inline-block align-middle w-[1.5em] h-[0.72em] rounded-full overflow-hidden bg-primary-container -translate-y-[0.06em]">
                <Photo src={IMG.riceBeans} alt="" sizes="120px" className="w-full h-full" />
              </span>{' '}
              {t('day.', 'siku yako.')}
            </span>
          </h1>
          <Figure className="rail:hidden w-full" />
          <p style={delay(130)} className="rise font-body text-body-reading md:text-body-lead text-on-surface-variant max-w-[52ch]">
            {t('Choose a guided workout, plan a meal with local ingredients or follow exercises from your physiotherapist.', 'Chagua mazoezi yenye maelekezo, panga mlo kwa viungo vya hapa nyumbani au fuata mazoezi kutoka kwa mtaalamu wako wa fiziotherapia.')}
          </p>
          <div style={delay(170)} className="rise w-full sm:w-auto"><ButtonLink to="/setup" className="w-full sm:w-auto">{t('Build my plan', 'Tengeneza mpango wangu')}</ButtonLink></div>
        </div>
        <Figure className="hidden rail:flex rail:col-span-5" />
      </section>
      </div>

      <Demo id="movement" photo={PHOTOS.armsUp} title={t('Only ten minutes?', 'Una dakika kumi tu?')} to="/how-it-works#fits" link={t('See how it works', 'Ona inavyofanya kazi')}
        body={t('Tell AfyaFlow how long you have. A shorter routine keeps its own warm-up and finish, so nothing is skipped.', 'Iambie AfyaFlow una muda gani. Mazoezi mafupi yana sehemu yake ya kupasha mwili na kumaliza, hakuna kinachorukwa.')}>
        <DurationPreview />
      </Demo>
      <Demo id="food" flip photo={PHOTOS.market} title={t('What’s in your kitchen?', 'Una nini jikoni?')} to="/how-it-works#week" link={t('See a first week', 'Ona wiki ya kwanza')}
        body={t('Tick what you already have. The meal plan starts from your pantry and only lists what is left to buy.', 'Weka alama kwa ulivyonavyo. Mpango wa mlo unaanza na ulivyonavyo na kuorodhesha vinavyobaki kununua tu.')}>
        <PantryPreview />
      </Demo>
      <Demo id="recovery" photo={PHOTOS.clinicians} title={t('Between appointments', 'Kati ya miadi')} to="/how-it-works#recovery-explained" link={t('How clinician assignment works', 'Jinsi mtaalamu anavyopanga mazoezi')}
        body={t('Follow the exercises your physiotherapist assigned. Repetitions and duration stay exactly as they set them.', 'Fuata mazoezi uliyopangiwa na mtaalamu wako wa fiziotherapia. Marudio na muda hubaki kama alivyoweka.')}>
        <AssignedPreview />
      </Demo>

      <section id="privacy" aria-labelledby="privacy-h" className="scroll-mt-[88px] relative isolate bg-primary-container border-y border-outline-variant">
        <div className="paper absolute inset-0 -z-10 opacity-80" aria-hidden />
        <div className={cn(wrap, 'py-step-12 md:py-step-24 grid grid-cols-1 rail:grid-cols-12 gap-step-6 rail:gap-step-8')}>
          <div className="rail:col-span-5 flex flex-col gap-step-3">
            <h2 id="privacy-h" className={h2}>{t('You choose what to share', 'Wewe unachagua cha kushiriki')}</h2>
            <p className="font-body text-body-reading text-on-surface-variant max-w-[48ch]">{t('Research, reminders and clinic sharing are separate choices. All of them start switched off.', 'Utafiti, vikumbusho na kushiriki na kliniki ni chaguo tofauti. Zote huanza zikiwa zimezimwa.')}</p>
          </div>
          <ul className="rail:col-span-7 flex flex-col divide-y divide-outline border-y border-outline">
            {[
              { icon: ShieldCheck, title: t('Nothing is shared by default', 'Hakuna kinachoshirikiwa bila ruhusa'), text: t('You decide during setup and can change your mind in Settings.', 'Unaamua wakati wa kuanza na unaweza kubadili kwenye Mipangilio.') },
              { icon: Eye, title: t('See exactly what a clinic receives', 'Ona hasa kliniki inapokea nini'), text: t('Sharing lists each item and a review date before you agree.', 'Kushiriki huorodhesha kila kipengele na tarehe ya mapitio kabla hujakubali.') },
              { icon: LockKeyhole, title: t('Safety answers stay out of summaries', 'Majibu ya usalama hayaonekani kwenye muhtasari'), text: t('Sensitive details are never shown in previews or reminders.', 'Taarifa nyeti hazionyeshwi kwenye muhtasari wala vikumbusho.') },
            ].map((r) => (
              <li key={r.title} className="py-step-4 flex items-start gap-step-3">
                <r.icon className="w-5 h-5 shrink-0 mt-[2px] text-primary" strokeWidth={1.75} aria-hidden />
                <div className="flex flex-col gap-step-1"><RowTitle>{r.title}</RowTitle><Meta>{r.text}</Meta></div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="faq-h" className={cn(wrap, 'w-full py-step-12 md:py-step-24 grid grid-cols-1 rail:grid-cols-12 gap-step-6 rail:gap-step-8')}>
        <h2 id="faq-h" className={cn(h2, 'rail:col-span-5')}>{t('Common questions', 'Maswali ya kawaida')}</h2>
        <div className="accordion rail:col-span-7 border-t border-outline-variant">
          {faqs.map((f) => (
            <details key={f.q} className="border-b border-outline-variant">
              <summary className="min-h-[64px] py-step-3 flex items-center justify-between gap-step-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden rounded-control">
                <RowTitle as="span">{f.q}</RowTitle>
                <ChevronDown className="w-5 h-5 shrink-0 text-on-surface-variant chevron" strokeWidth={1.75} aria-hidden />
              </summary>
              <p className="pb-step-5 font-body text-body-reading text-on-surface-variant max-w-[60ch]">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="border-t border-outline-variant">
        <div className={cn(wrap, 'py-step-8 md:py-step-12 grid grid-cols-1 md:grid-cols-2 gap-step-8')}>
          <div id="accessibility" className="scroll-mt-[88px] flex flex-col gap-step-2">
            <RowTitle as="h2">{t('Accessibility', 'Ufikivu')}</RowTitle>
            <p className="font-body text-body-reading text-on-surface-variant max-w-[52ch]">{t('AfyaFlow works with a keyboard and screen readers, offers captions and illustrated guidance, and respects reduced-motion settings.', 'AfyaFlow inafanya kazi kwa kibodi na visoma-skrini, ina manukuu na maelekezo ya picha, na inaheshimu mipangilio ya kupunguza mwendo.')}</p>
          </div>
          <div id="contact" className="scroll-mt-[88px] flex flex-col gap-step-2">
            <RowTitle as="h2">{t('Contact', 'Mawasiliano')}</RowTitle>
            <p className="font-body text-body-reading text-on-surface-variant max-w-[52ch]">{t('This is a prototype, so there is no public contact line yet. Members reach their clinic from Recovery inside the app.', 'Hii ni toleo la majaribio, kwa hiyo bado hakuna njia ya mawasiliano ya umma. Wanachama huwasiliana na kliniki yao kupitia Urejeshaji wa afya ndani ya programu.')}</p>
            <Meta>{t('This inbox is not monitored for emergencies.', 'Kikasha hiki hakifuatiliwi kwa dharura.')}</Meta>
          </div>
        </div>
      </section>

      <section aria-labelledby="start-h" className="relative isolate overflow-clip bg-primary">
        <Backdrop drift src={PHOTOS.goldenSea} className="-z-20" />
        <span className="scrim absolute inset-0 -z-10" aria-hidden />
        <span className="khanga absolute inset-x-0 bottom-0 h-[10px] -z-10" aria-hidden />
        <Reveal className={cn(wrap, 'py-step-16 md:py-step-24 flex flex-col items-start gap-step-5')}>
          <h2 id="start-h" className={cn(h2, '!text-on-primary max-w-[16ch]')}>{t('Start with tomorrow morning', 'Anza na kesho asubuhi')}</h2>
          <p className="font-body text-body-reading text-on-primary/90 max-w-[44ch]">{t('It takes about three minutes to set up your plan.', 'Inachukua takribani dakika tatu kuandaa mpango wako.')}</p>
          <ButtonLink to="/setup" variant="secondary" className="w-full sm:w-auto">{t('Build my plan', 'Tengeneza mpango wangu')}</ButtonLink>
        </Reveal>
      </section>
    </div>
  )
}

function Figure({ className }: { className?: string }) {
  const t = useT()
  return (
    <figure className={cn('flex flex-col gap-step-2', className)}>
      <div className="relative isolate">
        <span className="diamonds absolute -z-10 -right-step-4 -bottom-step-4 md:-right-step-8 md:-bottom-step-8 w-1/2 h-1/2 rounded-panel" aria-hidden />
        <div className="overflow-hidden rounded-panel rail:rounded-t-[240px]">
          <Photo eager src={IMG.mobility} alt={t('A woman in teal activewear stretching sideways in a bright room', 'Mwanamke aliyevaa nguo za mazoezi akinyoosha mwili upande kwenye chumba chenye mwanga')} sizes="(min-width: 1024px) 460px, 100vw" className="settle w-full aspect-[4/3] rail:aspect-[4/5]" />
        </div>
      </div>
      <figcaption className="font-mono text-mono-data text-on-surface-variant">{t('Morning routine', 'Ratiba ya asubuhi')}</figcaption>
    </figure>
  )
}

function Demo({ id, title, body, to, link, flip, photo, children }: { id: string; photo: string; title: string; body: string; to: string; link: string; flip?: boolean; children: ReactNode }) {
  const t = useT()
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-[88px] border-t border-outline-variant">
      <div className={cn(wrap, 'py-step-12 md:py-step-24 grid grid-cols-1 rail:grid-cols-12 gap-step-6 rail:gap-step-12 items-center')}>
        <Reveal className={cn('rail:col-span-5 flex flex-col gap-step-3 items-start', flip && 'rail:order-2 rail:col-start-8')}>
          <h2 id={`${id}-h`} className={h2}>{title}</h2>
          <p className="font-body text-body-reading text-on-surface-variant max-w-[46ch]">{body}</p>
          <TextLink to={to}>{link}</TextLink>
        </Reveal>
        <Reveal after={80} className={cn('rail:col-span-6 flex flex-col gap-step-2', flip ? 'rail:order-1 rail:col-start-1' : 'rail:col-start-7')}>
          <Meta>{t('Try it. Nothing here is saved.', 'Jaribu. Hakuna kinachohifadhiwa hapa.')}</Meta>
          <div className="relative isolate overflow-clip rounded-panel bg-primary-container px-step-3 pb-step-3 pt-[140px] md:px-step-8 md:pb-step-8 md:pt-[220px]">
            <span className="diamonds absolute inset-0 -z-20" aria-hidden />
            <Backdrop drift src={photo} className="-z-10 object-[50%_25%]" sizes="(min-width: 1024px) 600px, 100vw" />
            {children}
          </div>
        </Reveal>
      </div>
    </section>
  )
}

function DurationPreview() {
  const t = useT(), lang = useStore((s) => s.lang)
  const [min, setMin] = useState(10)
  const unit = lang === 'sw' ? 'dak' : 'min'
  const main = min - 2 * Math.max(1, Math.round(min * 0.2))
  const edge = (min - main) / 2
  return (
    <Card elevated className="flex flex-col gap-step-4">
      <div className="flex gap-step-4 items-center">
        <Photo src={IMG.mobility} alt="" sizes="180px" className="w-20 h-20 rounded-media shrink-0" />
        <div className="min-w-0 flex flex-col gap-step-1" aria-live="polite">
          <RowTitle>{t(`${min}-minute morning mobility`, `Mazoezi mepesi ya asubuhi ya dakika ${min}`)}</RowTitle>
          <Mono>06:30 · {min} {unit} · {t('No equipment', 'Bila vifaa')}</Mono>
        </div>
      </div>
      <div role="group" aria-label={t('Time available', 'Muda ulionao')} className="flex flex-wrap gap-step-2">
        {[5, 10, 15, 20].map((d) => <Chip key={d} selected={min === d} onClick={() => setMin(d)}>{d} {unit}</Chip>)}
      </div>
      <Mono className="border-t border-outline-variant pt-step-3">
        {t(`Warm-up ${edge} min · Main ${main} min · Finish ${edge} min`, `Kupasha mwili dak ${edge} · Mazoezi dak ${main} · Kumaliza dak ${edge}`)}
      </Mono>
    </Card>
  )
}

const PANTRY = [
  { id: 'rice', en: 'Rice', sw: 'Mchele', price: 0 },
  { id: 'beans', en: 'Cooked beans', sw: 'Maharage yaliyopikwa', price: 1600 },
  { id: 'mchicha', en: 'Mchicha', sw: 'Mchicha', price: 800 },
  { id: 'tomato', en: 'Tomato and onion', sw: 'Nyanya na kitunguu', price: 600 },
]
function PantryPreview() {
  const t = useT()
  const [have, setHave] = useState<string[]>(['rice'])
  const toBuy = PANTRY.filter((p) => !have.includes(p.id))
  const total = toBuy.reduce((n, p) => n + p.price, 0)
  return (
    <Card elevated className="flex flex-col gap-step-3">
      <div className="flex flex-col gap-step-1">
        <RowTitle>{t('Rice, beans and mchicha', 'Wali, maharage na mchicha')}</RowTitle>
        <Meta>{t('Tick what you have at home', 'Weka alama kwa ulivyonavyo nyumbani')}</Meta>
      </div>
      <div className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant">
        {PANTRY.map((p) => (
          <Checkbox key={p.id} checked={have.includes(p.id)} onChange={(v) => setHave(v ? [...have, p.id] : have.filter((x) => x !== p.id))}>{t(p.en, p.sw)}</Checkbox>
        ))}
      </div>
      <div aria-live="polite" className="flex items-baseline justify-between gap-step-3 flex-wrap">
        <Meta>{t(`${toBuy.length} to buy · limit ${tzs(5000)}`, `${toBuy.length} vya kununua · kikomo ${tzs(5000)}`)}</Meta>
        <Mono className="!text-on-surface">{tzs(total)}</Mono>
      </div>
      <Meta>{t('Prices are illustrative.', 'Bei ni za mfano.')}</Meta>
    </Card>
  )
}

function AssignedPreview() {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <Card elevated className="flex flex-col gap-step-3">
      <div className="flex items-start justify-between gap-step-3">
        <div className="flex flex-col gap-step-1 min-w-0">
          <RowTitle>{t('Seated knee extension', 'Kunyoosha goti ukiwa umeketi')}</RowTitle>
          <Meta>{t('Assigned by Demo physiotherapist · Demo clinic', 'Umepangiwa na mtaalamu wa mfano · Kliniki ya mfano')}</Meta>
        </div>
        <Pill tone="teal" icon={LockKeyhole}>{t('Assigned', 'Umepangiwa')}</Pill>
      </div>
      <div className="flex items-center justify-between gap-step-3 rounded-control bg-surface-container px-step-4 min-h-[56px]">
        <Mono className="!text-on-surface">{t('2 × 10 each side', '2 × 10 kila upande')}</Mono>
        <Meta>{t('Set by your clinician', 'Imewekwa na mtaalamu wako')}</Meta>
      </div>
      <Chip selected={open} onClick={() => setOpen(!open)} aria-expanded={open} className="self-start">{t('Can I change the repetitions?', 'Naweza kubadili marudio?')}</Chip>
      {open && (
        <Notice icon={LockKeyhole} className="enter" role="status">
          {t('No. Only your physiotherapist can change an assigned exercise. In the app you can request a review instead.', 'Hapana. Ni mtaalamu wako tu anayeweza kubadili zoezi ulilopangiwa. Ndani ya programu unaweza kuomba mapitio.')}
        </Notice>
      )}
    </Card>
  )
}
