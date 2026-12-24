import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BatteryLow, CalendarDays, CircleAlert, CirclePause, Moon, Play, ShieldCheck, SunMedium } from 'lucide-react'
import { useStore, type CheckIn as Answer } from '../../store'
import { L, pick, useT } from '../../lib/i18n'
import { routineById } from '../../data/demo'
import { sessionMeta, sessionTitle } from '../../lib/session'
import { music } from '../../lib/music'
import { FocusShell } from '../../shell/shells'
import { Button, ButtonLink, Card, Meta, Mono, Notice, OptionCard, PageTitle, RowTitle } from '../../ui'

/** A03 · Pre-session check-in. A check-in adjusts the day; it is never medical clearance. */
export default function CheckIn() {
  const t = useT(), nav = useNavigate()
  const [params] = useSearchParams()
  const lang = useStore((s) => s.lang)
  const today = useStore((s) => s.today)
  const updateToday = useStore((s) => s.updateToday)
  const routine = routineById(today.routineId)
  const [answer, setAnswer] = useState<Answer | null>(today.checkIn)
  // M02 sends people here with ?next=player; from Today the next stop is the preview.
  const after = params.get('next') === 'player' ? '/session/active' : `/move/${routine.id}`
  const title = sessionTitle(today, lang)

  if (today.status === 'rest') {
    return (
      <FocusShell backTo="/today" backLabel={pick(lang, L.cancel)}>
        <PageTitle sub={t('Rest days count towards your week. Nothing is due today.', 'Siku za kupumzika zinahesabiwa kwenye wiki yako. Hakuna kinachohitajika leo.')}>{t('Rest is on your plan', 'Kupumzika kupo kwenye ratiba yako')}</PageTitle>
        <div className="flex flex-wrap gap-step-3">
          <ButtonLink to="/calendar" icon={CalendarDays}>{t('View tomorrow', 'Angalia kesho')}</ButtonLink>
          <Button variant="secondary" onClick={() => updateToday({ status: 'upnext', checkIn: null })}>{t('I want to move today', 'Nataka kufanya mazoezi leo')}</Button>
        </div>
      </FocusShell>
    )
  }

  const go = (to: string, patch: Parameters<typeof updateToday>[0]) => {
    // Browsers only allow sound that follows a tap. This tap starts the session, so it also opens the audio device for its music.
    if (to === '/session/active') music.unlock()
    updateToday({ checkIn: answer, ...patch }); nav(to)
  }
  const options: { id: Answer; icon: typeof Moon; title: string; description: string }[] = [
    { id: 'ready', icon: SunMedium, title: t('Ready', 'Niko tayari'), description: t(`Continue to ${title} (${today.minutes} min).`, `Endelea na ${title} (dakika ${today.minutes}).`) },
    { id: 'low', icon: BatteryLow, title: t('Low energy', 'Nguvu kidogo'), description: t('Switch to an approved shorter routine or rest today.', 'Chagua mazoezi mafupi yaliyoidhinishwa au pumzika leo.') },
    { id: 'pain', icon: CircleAlert, title: t('New or worsening pain', 'Maumivu mapya au yanayoongezeka'), description: t('Pause this session and open reviewed support options.', 'Sitisha mazoezi haya na ufungue msaada uliopitiwa.') },
    { id: 'unwell', icon: Moon, title: t('Unwell', 'Sijisikii vizuri'), description: t('Rest today and keep your schedule intact for tomorrow.', 'Pumzika leo; ratiba yako ya kesho inabaki ilivyo.') },
  ]

  return (
    <FocusShell backTo="/today" backLabel={pick(lang, L.cancel)} center={<Mono as="span">{title} · {today.start}</Mono>}>
      <PageTitle sub={t(`Before you start ${title}, pick what matches how you feel right now.`, `Kabla ya kuanza ${title}, chagua kinacholingana na unavyojisikia sasa.`)}>{t('How are you feeling?', 'Unajisikiaje?')}</PageTitle>

      <div className="flex flex-col gap-step-3" role="group" aria-label={t('How are you feeling?', 'Unajisikiaje?')}>
        {options.map((o) => <OptionCard key={o.id} selected={answer === o.id} icon={o.icon} title={o.title} description={o.description} onClick={() => setAnswer(o.id)} />)}
      </div>

      {answer && (
        <Card key={answer} aria-live="polite" className="enter flex flex-col md:flex-row md:items-center justify-between gap-step-4">
          <div className="flex flex-col gap-step-1 min-w-0">
            <Meta>{t('Selected', 'Umechagua')}: {options.find((o) => o.id === answer)!.title}</Meta>
            <RowTitle as="p">
              {answer === 'ready' && `${title} · ${sessionMeta(today, lang).split(' · ')[1]}`}
              {answer === 'low' && t('A 10-minute routine keeps its own warm-up and finish.', 'Mazoezi ya dakika 10 yana sehemu yake ya kupasha mwili na kumaliza.')}
              {answer === 'pain' && t('This session will be paused. Your schedule is kept.', 'Mazoezi haya yatasitishwa. Ratiba yako inabaki.')}
              {answer === 'unwell' && t('Today becomes a rest day. Tomorrow stays as planned.', 'Leo inakuwa siku ya kupumzika. Kesho inabaki ilivyopangwa.')}
            </RowTitle>
          </div>
          <div className="flex flex-col sm:flex-row gap-step-2 shrink-0">
            {answer === 'ready' && <Button icon={Play} onClick={() => go(after, {})}>{after === '/session/active' ? t('Start session', 'Anza mazoezi') : t('Open session preview', 'Fungua muhtasari wa mazoezi')}</Button>}
            {answer === 'low' && <>
              <Button variant="secondary" icon={Moon} onClick={() => go('/today', { status: 'rest' })}>{t('Rest today', 'Pumzika leo')}</Button>
              <Button onClick={() => go(after, { minutes: Math.min(today.minutes, 10) })} disabled={today.assigned}>{t('Use 10-minute routine', 'Tumia mazoezi ya dakika 10')}</Button>
            </>}
            {answer === 'pain' && <Button icon={CirclePause} onClick={() => go('/recovery/help', { status: 'paused' })}>{t('Pause and get support', 'Sitisha na upate msaada')}</Button>}
            {answer === 'unwell' && <Button icon={Moon} onClick={() => go('/today', { status: 'rest' })}>{t('Rest today', 'Pumzika leo')}</Button>}
          </div>
        </Card>
      )}

      <Notice icon={ShieldCheck} className="bg-transparent border-0 !p-0">
        {t('A completed check-in adjusts your daily plan. It does not mean medical clearance.', 'Tathmini iliyokamilika hurekebisha ratiba yako ya siku. Haimaanishi umeruhusiwa kitabibu.')}
      </Notice>
    </FocusShell>
  )
}
