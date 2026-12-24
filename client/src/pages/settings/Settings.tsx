import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, Bookmark, BookOpen, CalendarDays, Captions, ChevronRight, HeartHandshake, Info, LogOut, MessagesSquare, ShieldCheck, Gauge, SlidersHorizontal, ZapOff, type LucideIcon } from 'lucide-react'
import { useStore } from '../../store'
import { useL, useT } from '../../lib/i18n'
import { LanguageSwitch, usePerson } from '../../shell/shells'
import { Button, Card, Meta, Mono, Notice, PageTitle, RowTitle, Switch, TextLink } from '../../ui'
import { ChangePassword } from './ChangePassword'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-step-2">
      <RowTitle as="h2">{title}</RowTitle>
      {children}
    </Card>
  )
}
function RowLink({ to, icon: I, label, detail }: { to: string; icon: LucideIcon; label: string; detail?: string }) {
  return (
    <Link to={to} className="pressable flex items-center justify-between gap-step-3 min-h-[56px] py-step-2 rounded-control hover:bg-surface-container -mx-step-2 px-step-2">
      <I className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden />
      <span className="flex-1 flex flex-col min-w-0">
        <span className="font-label text-label-control text-on-surface">{label}</span>
        {detail && <span className="font-label text-label-meta text-on-surface-variant">{detail}</span>}
      </span>
      <ChevronRight className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden />
    </Link>
  )
}

export default function Settings() {
  const t = useT(), l = useL(), navigate = useNavigate()
  const prefs = useStore((s) => s.prefs)
  const contact = useStore((s) => s.auth.contact)
  const { setPrefs, setAuth, showToast } = useStore.getState()
  const person = usePerson()
  const [draft, setDraft] = useState({ reducedMotion: prefs.reducedMotion, captions: prefs.captions, lowData: prefs.lowData })

  const dirty = draft.reducedMotion !== prefs.reducedMotion || draft.captions !== prefs.captions || draft.lowData !== prefs.lowData
  const preview = [
    draft.lowData ? t('Videos are replaced by illustrated steps and photos load smaller.', 'Video zinabadilishwa na hatua za michoro na picha zinapakiwa ndogo.') : t('Videos and full-size photos load as normal.', 'Video na picha kamili zinapakiwa kama kawaida.'),
    draft.captions ? t('Captions show on every demonstration.', 'Manukuu yanaonekana kwenye kila onyesho.') : t('Captions are hidden until you turn them on in the player.', 'Manukuu yamefichwa hadi uyawashe kwenye kichezaji.'),
    draft.reducedMotion ? t('Screens change without movement.', 'Skrini zinabadilika bila mwendo.') : t('Screens use short, subtle transitions.', 'Skrini zinatumia mabadiliko mafupi na ya upole.'),
  ]
  const save = () => { setPrefs(draft); showToast(t('Changes saved', 'Mabadiliko yamehifadhiwa')) }
  const signOut = () => { setAuth({ signedIn: false }); navigate('/') }
  const tiles: { to: string; label: string; icon: LucideIcon }[] = [
    { to: '/calendar', label: l('calendar'), icon: CalendarDays },
    { to: '/recovery', label: l('recovery'), icon: HeartHandshake },
    { to: '/saved', label: l('saved'), icon: Bookmark },
  ]

  return (
    <div className="flex flex-col gap-step-5 max-w-form">
      <PageTitle>{t('Profile and settings', 'Wasifu na mipangilio')}</PageTitle>

      <nav aria-label={t('Shortcuts', 'Njia za mkato')} className="rail:hidden grid grid-cols-3 gap-step-2">
        {tiles.map((x) => (
          <Link key={x.to} to={x.to} className="pressable min-h-[72px] p-step-2 rounded-panel border border-outline-variant bg-surface hover:bg-surface-container flex flex-col items-center justify-center gap-step-1 text-center">
            <x.icon className="w-5 h-5 text-primary" strokeWidth={1.75} aria-hidden />
            <span className="font-label text-label-small text-on-surface break-words">{x.label}</span>
          </Link>
        ))}
      </nav>

      <Section title={t('Account', 'Akaunti')}>
        <div className="flex items-center gap-step-3">
          <span className="w-12 h-12 rounded-full bg-primary-container text-on-primary-container font-label text-label-control flex items-center justify-center shrink-0" aria-hidden>{person.initials}</span>
          <div className="min-w-0">
            <p className="font-label text-label-control text-on-surface">{person.name}</p>
            <Meta>{person.place}</Meta>
            {contact && <Mono>{contact}</Mono>}
          </div>
        </div>
        <ChangePassword />
      </Section>

      <Section title={t('Goals and schedule', 'Malengo na ratiba')}>
        <RowLink to="/setup/2" icon={SlidersHorizontal} label={t('Update your answers', 'Sasisha majibu yako')} detail={t('Time available, place, equipment and meal budget', 'Muda ulionao, mahali, vifaa na bajeti ya mlo')} />
      </Section>

      <Section title={t('Language', 'Lugha')}>
        <Meta>{t('Your choice is kept across the whole app.', 'Chaguo lako linabaki kwenye programu nzima.')}</Meta>
        <div><LanguageSwitch /></div>
      </Section>

      <Section title={t('Notifications', 'Arifa')}>
        <RowLink to="/reminders" icon={Bell} label={l('reminders')} detail={t('Times, quiet hours and permission', 'Nyakati, saa za utulivu na ruhusa')} />
      </Section>

      <Section title={t('Low data', 'Data kidogo')}>
        <div className="flex items-center gap-step-3"><Gauge className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><div className="flex-1 min-w-0"><Switch checked={draft.lowData} onChange={(v) => setDraft({ ...draft, lowData: v })} label={t('Low data mode', 'Hali ya data kidogo')} description={t('Use illustrated steps instead of video', 'Tumia hatua za michoro badala ya video')} /></div></div>
      </Section>

      <Section title={t('Accessibility', 'Ufikivu')}>
        <div className="flex items-center gap-step-3"><ZapOff className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><div className="flex-1 min-w-0"><Switch checked={draft.reducedMotion} onChange={(v) => setDraft({ ...draft, reducedMotion: v })} label={t('Reduced motion', 'Punguza mwendo')} description={t('Turn off transitions and movement', 'Zima mabadiliko na mwendo wa skrini')} /></div></div>
        <div className="flex items-center gap-step-3"><Captions className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><div className="flex-1 min-w-0"><Switch checked={draft.captions} onChange={(v) => setDraft({ ...draft, captions: v })} label={t('Captions', 'Manukuu')} description={t('Show text for spoken guidance', 'Onyesha maandishi ya maelekezo ya sauti')} /></div></div>
      </Section>

      <Card tone={dirty ? 'teal' : undefined} className="flex flex-col gap-step-3" aria-live="polite">
        <RowTitle as="h2">{dirty ? t('Preview before saving', 'Onyesho kabla ya kuhifadhi') : t('Current preferences', 'Mapendeleo ya sasa')}</RowTitle>
        <ul className="list-disc pl-step-5 flex flex-col gap-step-1 font-body text-label-meta text-on-surface-variant">{preview.map((p) => <li key={p}>{p}</li>)}</ul>
        <div className="flex flex-col sm:flex-row gap-step-2">
          <Button onClick={save} disabled={!dirty}>{l('saveChanges')}</Button>
          <Button variant="secondary" disabled={!dirty} onClick={() => setDraft({ reducedMotion: prefs.reducedMotion, captions: prefs.captions, lowData: prefs.lowData })}>{l('cancel')}</Button>
        </div>
        {!dirty && <Meta>{t('Change a switch above to preview it here before saving.', 'Badili swichi hapo juu ili uone onyesho hapa kabla ya kuhifadhi.')}</Meta>}
      </Card>

      <Section title={t('Privacy and sharing', 'Faragha na kushiriki')}>
        <RowLink to="/settings/privacy" icon={ShieldCheck} label={t('Clinic sharing, consents and your data', 'Kushiriki na kliniki, ridhaa na data yako')} />
      </Section>

      <Section title={t('Help', 'Msaada')}>
        <RowLink to="/how-it-works" icon={BookOpen} label={t('How AfyaFlow works', 'Jinsi AfyaFlow inavyofanya kazi')} />
        <RowLink to="/ask" icon={MessagesSquare} label={t('Ask AfyaFlow a question', 'Uliza AfyaFlow swali')} />
        <Notice icon={Info}>{t('AfyaFlow gives general wellbeing guidance. It does not replace a health professional.', 'AfyaFlow hutoa mwongozo wa jumla wa ustawi. Haichukui nafasi ya mtaalamu wa afya.')}</Notice>
      </Section>

      <div className="flex flex-wrap items-center justify-between gap-step-3">
        <Button variant="secondary" icon={LogOut} onClick={signOut}>{t('Sign out', 'Ondoka')}</Button>
        <TextLink to="/demo" className="!text-on-surface-variant">{t('Prototype demo entry', 'Mlango wa onyesho la kielelezo')}</TextLink>
      </div>
    </div>
  )
}
