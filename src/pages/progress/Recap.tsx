import { useState } from 'react'
import { ArrowLeft, Check, Eye, FlaskConical, LockKeyhole, LogOut, ShieldCheck, Users } from 'lucide-react'
import { sessionsDone, useStore } from '../../store'
import { pick, useT } from '../../lib/i18n'
import { usePerson } from '../../shell/shells'
import { Button, Card, Checkbox, Emblem, Marker, Meta, Mono, Notice, PageTitle, Pill, RowTitle, SectionTitle, Switch, TextLink } from '../../ui'
import { MILESTONES, pastSessions, useRecap } from './history'

type Invite = 'invited' | 'previewing' | 'joined' | 'left'

export default function Recap() {
  const t = useT()
  const lang = useStore((s) => s.lang)
  const week = useStore((s) => s.week)
  const showToast = useStore((s) => s.showToast)
  const person = usePerson()
  const { hideName, shared, setRecap } = useRecap()
  const [invite, setInvite] = useState<Invite>('invited')

  const sessions = pastSessions + sessionsDone(week)
  const has = (id: string) => shared.includes(id)
  const toggle = (id: string) => setRecap({ shared: has(id) ? shared.filter((x) => x !== id) : [...shared, id] })
  const chosen = MILESTONES.filter((m) => has(m.id))
  const excluded = [t('Clinical records', 'Rekodi za kitabibu'), t('Symptoms', 'Dalili'), t('Exact location', 'Mahali kamili'), t('Costs', 'Gharama')]
  const inviteStatus: Record<Invite, string> = {
    invited: t('Invitation waiting', 'Mwaliko unasubiri'), previewing: t('Previewing', 'Unaangalia kwanza'),
    joined: t('Joined', 'Umejiunga'), left: t('You left this challenge', 'Umeondoka kwenye changamoto hii'),
  }

  return (
    <div className="flex flex-col gap-step-5 rail:gap-step-6">
      <TextLink to="/progress" icon={ArrowLeft} className="self-start">{t('Back to progress', 'Rudi kwenye maendeleo')}</TextLink>
      <PageTitle sub={t('A private summary of your month. Nothing leaves this device unless you choose to share it.', 'Muhtasari wa faragha wa mwezi wako. Hakuna kinachotoka kwenye kifaa hiki usipochagua kushiriki.')}>{t('Monthly recap', 'Muhtasari wa mwezi')}</PageTitle>

      <div className="grid grid-cols-1 rail:grid-cols-12 gap-step-5 rail:gap-step-6 items-start">
        <div className="rail:col-span-6 flex flex-col gap-step-3">
          <Meta>{t('Share preview', 'Onyesho la kushiriki')}</Meta>
          <Card as="article" elevated aria-live="polite" className="flex flex-col gap-step-5 !p-step-6 md:!p-step-8">
            <div className="flex items-center justify-between gap-step-3">
              <Emblem size={44} />
              <Mono as="span">{t('December 2026', 'Desemba 2026')}</Mono>
            </div>
            <div className="flex flex-col gap-step-1">
              <RowTitle as="h2">{hideName ? t('My month', 'Mwezi wangu') : t(`${person.name}’s month`, `Mwezi wa ${person.name}`)}</RowTitle>
              {has('sessions') ? (
                <p className="font-body text-body-reading text-on-surface"><span className="font-mono tnum text-headline-section text-primary">{sessions}</span> {t('sessions completed', 'mazoezi yamekamilika')}</p>
              ) : <Meta>{t('Session count hidden', 'Idadi ya mazoezi imefichwa')}</Meta>}
            </div>
            {chosen.length > 0 && (
              <ul className="flex flex-col gap-step-2 border-t border-outline-variant pt-step-4">
                {chosen.map((m) => <li key={m.id} className="flex items-center gap-step-2 font-label text-label-control text-on-surface"><Marker state="done" />{pick(lang, m.title)}</li>)}
              </ul>
            )}
            <p className="font-label text-label-meta text-on-surface-variant">AfyaFlow · {t('Everyday health and lifestyle', 'Afya na mtindo wa maisha wa kila siku')}</p>
          </Card>
          <Meta>{t('The count includes illustrative earlier weeks from this prototype.', 'Idadi inajumuisha wiki za awali za mfano za kielelezo hiki.')}</Meta>
        </div>

        <div className="rail:col-span-6 flex flex-col gap-step-5">
          <Card className="flex flex-col gap-step-3">
            <div className="flex flex-wrap items-center justify-between gap-step-2">
              <RowTitle as="h2">{t('Choose what to share', 'Chagua cha kushiriki')}</RowTitle>
              <Pill icon={LockKeyhole}>{t('Private by default', 'Faragha kwa chaguo-msingi')}</Pill>
            </div>
            <Switch checked={hideName} onChange={(v) => setRecap({ hideName: v })} label={t('Hide my name', 'Ficha jina langu')} description={t('The card says "My month" instead.', 'Kadi itaandikwa "Mwezi wangu" badala yake.')} />
            <div className="border-t border-outline-variant pt-step-2 flex flex-col">
              <Checkbox checked={has('sessions')} onChange={() => toggle('sessions')}>{t('Completed sessions', 'Mazoezi yaliyokamilika')}</Checkbox>
              {MILESTONES.map((m) => <Checkbox key={m.id} checked={has(m.id)} onChange={() => toggle(m.id)}>{pick(lang, m.title)}</Checkbox>)}
            </div>
            <Button className="self-start" onClick={() => showToast(t('Saved privately to this device', 'Imehifadhiwa kwa faragha kwenye kifaa hiki'))}>{t('Save privately', 'Hifadhi kwa faragha')}</Button>
          </Card>

          <Notice icon={ShieldCheck}>
            <p className="font-semibold text-on-surface">{t('Never included in a recap', 'Haviwekwi kamwe kwenye muhtasari')}</p>
            <ul className="list-disc pl-step-5 mt-step-1">{excluded.map((e) => <li key={e}>{e}</li>)}</ul>
          </Notice>
        </div>
      </div>

      <section aria-labelledby="concept-heading" className="flex flex-col gap-step-4 border-t border-outline-variant pt-step-6">
        <SectionTitle id="concept-heading" right={<Pill tone="warn" icon={FlaskConical}>{t('Future concept', 'Wazo la baadaye')}</Pill>}>{t('Friend challenge (future concept)', 'Changamoto ya marafiki (wazo la baadaye)')}</SectionTitle>
        <p className="font-body text-body-reading text-on-surface-variant max-w-[65ch]">{t('A separate idea being explored, not part of AfyaFlow today. Invitations would be private, between people who already know each other. There are no public leaderboards and no rankings.', 'Wazo tofauti linalochunguzwa, si sehemu ya AfyaFlow kwa sasa. Mialiko ingekuwa ya faragha, kati ya watu wanaofahamiana. Hakuna orodha za ushindani za umma wala kupangwa kwa nafasi.')}</p>
        <Card className="flex flex-col gap-step-3 max-w-[560px]" aria-live="polite">
          <div className="flex items-start gap-step-3">
            <Users className="w-6 h-6 shrink-0 text-primary mt-[2px]" strokeWidth={1.75} aria-hidden />
            <div className="flex flex-col gap-step-1 min-w-0">
              <RowTitle>{t('Three sessions this week, together', 'Mazoezi matatu wiki hii, pamoja')}</RowTitle>
              <Meta>{t('Private invitation from a friend · 2 people', 'Mwaliko wa faragha kutoka kwa rafiki · watu 2')}</Meta>
            </div>
          </div>
          <Pill tone={invite === 'joined' ? 'teal' : 'neutral'}>{inviteStatus[invite]}</Pill>
          {invite === 'previewing' && (
            <p className="enter font-body text-label-meta text-on-surface-variant p-step-3 rounded-control bg-surface-container">{t('If you accept, your friend sees only whether each of you reached three sessions. Minutes, routines, meals, location and health details stay private.', 'Ukikubali, rafiki yako ataona tu kama kila mmoja wenu amefikisha mazoezi matatu. Dakika, mazoezi, milo, mahali na taarifa za afya vinabaki faragha.')}</p>
          )}
          <div className="flex flex-wrap gap-step-2">
            {invite !== 'joined' && <Button variant="secondary" size="sm" icon={Eye} aria-pressed={invite === 'previewing'} onClick={() => setInvite(invite === 'previewing' ? 'invited' : 'previewing')}>{t('Preview', 'Angalia kwanza')}</Button>}
            {invite !== 'joined' && <Button variant="secondary" size="sm" icon={Check} onClick={() => setInvite('joined')}>{t('Accept', 'Kubali')}</Button>}
            {invite === 'joined' && <Button variant="secondary" size="sm" icon={LogOut} onClick={() => setInvite('left')}>{t('Leave', 'Ondoka')}</Button>}
          </div>
        </Card>
      </section>
    </div>
  )
}
