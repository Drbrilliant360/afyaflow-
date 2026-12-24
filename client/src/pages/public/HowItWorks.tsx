import { useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { LockKeyhole, UserRoundCheck } from 'lucide-react'
import { tzs, useT } from '../../lib/i18n'
import { PHOTOS } from '../../lib/photos'
import { Backdrop, ButtonLink, Card, Marker, Meta, Mono, Notice, RowTitle, TextLink, type MarkerState } from '../../ui'
import { delay, Reveal } from '../../ui/motion'

const h2 = 'font-display text-[30px] leading-[36px] md:text-[40px] md:leading-[46px] tracking-[-0.03em] font-[550] text-on-surface text-balance'

/** W02 · How it works. Three steps on one day line, each with its own small example. */
export default function HowItWorks() {
  const t = useT()
  // Arriving from another page: this page may load after the router moved, so jump to the section on mount.
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [])

  const week: { d: string; label: string; state: MarkerState }[] = [
    { d: t('Mon', 'Jtt'), label: t('Morning mobility · 06:30', 'Mazoezi mepesi · 06:30'), state: 'scheduled' },
    { d: t('Tue', 'Jnn'), label: t('Rest day', 'Siku ya kupumzika'), state: 'rest' },
    { d: t('Wed', 'Jtn'), label: t('Morning mobility · 06:30', 'Mazoezi mepesi · 06:30'), state: 'scheduled' },
    { d: t('Thu', 'Alh'), label: t('Morning mobility · 06:30', 'Mazoezi mepesi · 06:30'), state: 'next' },
  ]

  return (
    <div className="max-w-[1200px] mx-auto px-step-4 md:px-step-8 py-step-8 md:py-step-16 flex flex-col gap-step-8 md:gap-step-16">
      <header className="grid grid-cols-1 rail:grid-cols-12 gap-step-6 rail:gap-step-8 items-center">
        <div className="rail:col-span-7 flex flex-col gap-step-4">
        <h1 className="rise font-display text-display-public-mobile md:text-display-public text-on-surface text-balance">{t('How it works', 'Inavyofanya kazi')}</h1>
        <p style={delay(70)} className="rise font-body text-body-reading md:text-[19px] md:leading-[30px] text-on-surface-variant max-w-[56ch]">{t('Three steps, in the order your day runs. You can change any answer later.', 'Hatua tatu, kwa mpangilio wa siku yako. Unaweza kubadili jibu lolote baadaye.')}</p>
        <nav aria-label={t('Topics', 'Mada')} className="flex flex-wrap gap-x-step-6">
          <TextLink to="/#movement">{t('Movement', 'Mazoezi')}</TextLink>
          <TextLink to="/#food">{t('Food', 'Chakula')}</TextLink>
          <TextLink to="/#recovery">{t('Recovery', 'Urejeshaji wa afya')}</TextLink>
        </nav>
        </div>
        <div className="rail:col-span-5 relative isolate overflow-clip rounded-panel rail:rounded-tl-[160px] bg-primary-container h-[180px] rail:h-[320px]">
          <span className="diamonds absolute inset-0 -z-10" aria-hidden />
          <Backdrop drift src={PHOTOS.beachWalk} sizes="(min-width: 1024px) 460px, 100vw" className="object-[50%_70%]" />
        </div>
      </header>

      <ol className="flex flex-col">
        <Step id="fits" n="1" state="done" title={t('Tell us what fits', 'Tuambie kinachokufaa')} exampleTo="#fits-example" exampleLabel={t('See example answers', 'Ona mfano wa majibu')}
          body={t('Pick your goals, the days and minutes you have, where you train and what you can spend on food. Safety questions come before any suggestion.', 'Chagua malengo yako, siku na dakika ulizonazo, unapofanyia mazoezi na unachoweza kutumia kwa chakula. Maswali ya usalama huja kabla ya pendekezo lolote.')}>
          <Card id="fits-example" className="scroll-mt-[96px] flex flex-col gap-step-3">
            <Meta>{t('Example answers', 'Mfano wa majibu')}</Meta>
            <dl className="flex flex-col divide-y divide-outline-variant">
              {[
                [t('Goal', 'Lengo'), t('Move at home', 'Mazoezi nyumbani')],
                [t('Days', 'Siku'), t('Mon, Wed, Thu', 'Jtt, Jtn, Alh')],
                [t('Time', 'Muda'), '06:30 · 15 min'],
                [t('Evening meal limit', 'Kikomo cha mlo wa jioni'), tzs(5000)],
              ].map(([k, v]) => (
                <div key={k} className="py-step-2 flex items-baseline justify-between gap-step-4">
                  <dt className="font-label text-label-meta text-on-surface-variant">{k}</dt>
                  <dd className="font-mono text-mono-data tnum text-on-surface text-right">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </Step>

        <Step id="week" n="2" state="next" title={t('Review your week', 'Pitia wiki yako')} exampleTo="#week-example" exampleLabel={t('See an example week', 'Ona mfano wa wiki')}
          body={t('See your first week before anything starts. Every row can be edited, and “Why this plan?” shows the answers that were used.', 'Ona wiki yako ya kwanza kabla ya chochote kuanza. Kila mstari unaweza kuhaririwa, na “Kwa nini ratiba hii?” huonyesha majibu yaliyotumika.')}>
          <Card id="week-example" className="scroll-mt-[96px] flex flex-col gap-step-3">
            <Meta>{t('Example week', 'Mfano wa wiki')}</Meta>
            <ul className="flex flex-col divide-y divide-outline-variant">
              {week.map((w) => (
                <li key={w.d} className="py-step-2 flex items-center gap-step-3">
                  <Marker state={w.state} />
                  <span className="font-label text-label-control w-10 shrink-0">{w.d}</span>
                  <Mono as="span" className="min-w-0">{w.label}</Mono>
                </li>
              ))}
            </ul>
          </Card>
        </Step>

        <Step id="adjust" n="3" state="scheduled" last title={t('Adjust as life changes', 'Rekebisha maisha yanapobadilika')} exampleTo="#adjust-example" exampleLabel={t('See an example change', 'Ona mfano wa mabadiliko')}
          body={t('Short on time, low on energy or missing an ingredient? Change the time, pick a shorter routine or swap a vegetable. Rest days count.', 'Una muda mfupi, nguvu kidogo au unakosa kiungo? Badili muda, chagua mazoezi mafupi au badilisha mboga. Siku za kupumzika zinahesabiwa.')}>
          <Card id="adjust-example" className="scroll-mt-[96px] flex flex-col gap-step-3">
            <Meta>{t('Example change', 'Mfano wa mabadiliko')}</Meta>
            <div className="flex flex-col gap-step-1">
              <Mono className="line-through">06:30 · 15 min</Mono>
              <RowTitle as="p">{t('10-minute morning mobility', 'Mazoezi mepesi ya asubuhi ya dakika 10')}</RowTitle>
              <Mono>07:00 · 10 min</Mono>
            </div>
            <Meta>{t('The shorter routine includes its own warm-up and finish.', 'Mazoezi mafupi yana sehemu yake ya kupasha mwili na kumaliza.')}</Meta>
          </Card>
        </Step>
      </ol>

      <section id="recovery-explained" aria-labelledby="rec-h" className="scroll-mt-[96px] border-t border-outline-variant pt-step-8 md:pt-step-16 grid grid-cols-1 rail:grid-cols-12 gap-step-6 rail:gap-step-8">
        <div className="rail:col-span-5 flex flex-col gap-step-3 items-start">
          <h2 id="rec-h" className={h2}>{t('Recovery is assigned by your clinician', 'Urejeshaji wa afya hupangwa na mtaalamu wako')}</h2>
          <TextLink to="/#recovery">{t('See an assigned session', 'Ona mazoezi uliyopangiwa')}</TextLink>
        </div>
        <div className="rail:col-span-7 flex flex-col gap-step-4">
          <p className="font-body text-body-reading text-on-surface-variant max-w-[60ch]">
            {t('AfyaFlow does not create recovery exercises. A physiotherapist at your clinic assigns each one, with its repetitions and duration. You see the plan in Recovery and follow it between appointments.', 'AfyaFlow haitengenezi mazoezi ya urejeshaji. Mtaalamu wa fiziotherapia wa kliniki yako hupanga kila zoezi, pamoja na marudio na muda wake. Unaona mpango kwenye Urejeshaji wa afya na kuufuata kati ya miadi.')}
          </p>
          <Notice icon={LockKeyhole}>{t('Assigned repetitions, load and duration are read-only for you. Ask for a review if something needs to change.', 'Marudio, uzito na muda uliopangiwa huwezi kuvibadili. Omba mapitio ikiwa kuna kinachohitaji kubadilishwa.')}</Notice>
          <Notice icon={UserRoundCheck}>{t('Until a clinician has reviewed your answers, the plan shows “Awaiting review” and suggests no recovery exercises.', 'Hadi mtaalamu apitie majibu yako, mpango huonyesha “Inasubiri mapitio” na haupendekezi mazoezi ya urejeshaji.')}</Notice>
        </div>
      </section>

      <section className="border-t border-outline-variant pt-step-8 md:pt-step-12 flex flex-col md:flex-row md:items-center justify-between gap-step-4">
        <h2 className={h2}>{t('Ready when you are', 'Tayari ukiwa tayari')}</h2>
        <ButtonLink to="/setup" className="w-full md:w-auto">{t('Build my plan', 'Tengeneza mpango wangu')}</ButtonLink>
      </section>
    </div>
  )
}

function Step({ id, n, state, title, body, exampleTo, exampleLabel, last, children }: { id: string; n: string; state: MarkerState; title: string; body: string; exampleTo: string; exampleLabel: string; last?: boolean; children: ReactNode }) {
  return (
    <li id={id} className="scroll-mt-[96px] grid grid-cols-[24px_1fr] gap-x-step-4 md:gap-x-step-8">
      <div className="flex flex-col items-center" aria-hidden>
        <Marker state={state} />
        {!last && <span className="flex-1 w-[2px] rounded bg-outline-variant my-step-1"><span className="day-spine block w-full h-full rounded bg-primary" /></span>}
      </div>
      <Reveal className="pb-step-12 md:pb-step-16 grid grid-cols-1 rail:grid-cols-2 gap-step-5 rail:gap-step-12 items-start">
        <div className="flex flex-col gap-step-3 items-start">
          <Mono>{n} / 3</Mono>
          <h2 className={h2}>{title}</h2>
          <p className="font-body text-body-reading text-on-surface-variant max-w-[52ch]">{body}</p>
          <TextLink to={exampleTo}>{exampleLabel}</TextLink>
        </div>
        {children}
      </Reveal>
    </li>
  )
}
