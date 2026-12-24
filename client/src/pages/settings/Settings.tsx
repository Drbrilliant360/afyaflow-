import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, Bookmark, BookOpen, Box, CalendarDays, Captions, ChevronRight, CircleHelp, HeartHandshake, Info, LogOut, MessagesSquare, Music, ShieldCheck, Gauge, SlidersHorizontal, Square, Volume2, ZapOff, type LucideIcon } from 'lucide-react'
import { useStore, type State } from '../../store'
import { useL, useT } from '../../lib/i18n'
import { previewMusic } from '../../lib/music'
import { useVoices } from '../../lib/speech'
import { LanguageSwitch, usePerson } from '../../shell/shells'
import { Button, Card, cn, Meta, Mono, Notice, PageTitle, RowTitle, Segmented, Switch, TextButton, TextLink } from '../../ui'
import { VoiceHelp } from '../move/VoiceHelp'
import { ChangePassword } from './ChangePassword'

/** The preferences this page previews before saving. */
type Draft = Pick<State['prefs'], 'reducedMotion' | 'captions' | 'lowData' | 'guidance' | 'music' | 'musicVolume' | 'speech' | 'speechRate' | 'speakEnglish'>
const KEYS = ['reducedMotion', 'captions', 'lowData', 'guidance', 'music', 'musicVolume', 'speech', 'speechRate', 'speakEnglish'] as const satisfies readonly (keyof Draft)[]
const draftOf = (prefs: State['prefs']): Draft => ({ reducedMotion: prefs.reducedMotion, captions: prefs.captions, lowData: prefs.lowData, guidance: prefs.guidance, music: prefs.music, musicVolume: prefs.musicVolume, speech: prefs.speech, speechRate: prefs.speechRate, speakEnglish: prefs.speakEnglish })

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

/** How exercises are shown and what a session sounds like. Sound and voice choices stay on this device. */
function GuideAndSound({ draft, set }: { draft: Draft; set: (p: Partial<Draft>) => void }) {
  const t = useT()
  const lang = useStore((s) => s.lang)
  const voices = useVoices()
  const [help, setHelp] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const stopPreview = useRef<(() => void) | null>(null)
  const endPreview = () => { stopPreview.current?.(); stopPreview.current = null; setPreviewing(false) }
  useEffect(() => () => { stopPreview.current?.() }, [])
  const preview = () => {
    if (previewing) { endPreview(); return }
    // The tap is the gesture the browser needs before it will play sound.
    const stop = previewMusic(draft.musicVolume, 6)
    const id = window.setTimeout(() => { stopPreview.current = null; setPreviewing(false) }, 6000)
    stopPreview.current = () => { window.clearTimeout(id); stop() }
    setPreviewing(true)
  }
  const volume = Math.round(draft.musicVolume * 100)
  const row = 'flex items-center gap-step-3'
  const icon = 'w-5 h-5 shrink-0 text-on-surface-variant'
  return (
    <Section title={t('Exercise guide and sound', 'Mwongozo wa mazoezi na sauti')}>
      <div className={cn(row, 'flex-wrap justify-between py-step-2')}>
        <span className={cn(row, 'min-w-0')}><Box className={icon} strokeWidth={1.75} aria-hidden /><span className="font-label text-label-control text-on-surface">{t('How exercises are shown', 'Jinsi mazoezi yanavyoonyeshwa')}</span></span>
        <Segmented label={t('How exercises are shown', 'Jinsi mazoezi yanavyoonyeshwa')} value={draft.guidance} onChange={(v) => set({ guidance: v })} options={[{ id: 'video', label: t('3D guide', 'Mwongozo wa 3D') }, { id: 'illustrated', label: t('Photo and steps', 'Picha na hatua') }]} />
      </div>
      <Meta>{t('The 3D guide is an animated figure drawn on your device. There is no video to download, so it also works offline. It is an illustration and does not replace a demonstration from a health professional.', 'Mwongozo wa 3D ni umbo la michoro hai linalochorwa kwenye kifaa chako. Hakuna video ya kupakua, kwa hiyo unafanya kazi hata bila mtandao. Ni mchoro tu na hauchukui nafasi ya maonyesho ya mtaalamu wa afya.')}</Meta>

      <div className={cn(row, 'border-t border-outline-variant mt-step-2')}><Music className={icon} strokeWidth={1.75} aria-hidden /><div className="flex-1 min-w-0"><Switch checked={draft.music} onChange={(v) => { set({ music: v }); if (!v) endPreview() }} label={t('Background music', 'Muziki wa chinichini')} description={t('Calm music made on your device during a session, with a soft tick between steps and a chime at the end', 'Muziki mtulivu unaotengenezwa kwenye kifaa chako wakati wa mazoezi, pamoja na mlio laini kati ya hatua na kengele mwishoni')} /></div></div>
      <div className={cn('flex flex-wrap items-center gap-x-step-4 gap-y-step-2 pb-step-2', !draft.music && 'opacity-50')}>
        <label className="flex-1 min-w-[220px] flex items-center gap-step-3 min-h-[44px]">
          <span className="font-label text-label-meta text-on-surface-variant shrink-0">{t('Music volume', 'Sauti ya muziki')}</span>
          <input type="range" min={0} max={100} step={5} value={volume} disabled={!draft.music} onChange={(e) => set({ musicVolume: Number(e.target.value) / 100 })} className="flex-1 min-w-0 h-11 accent-primary" aria-valuetext={`${volume}%`} />
          <Mono as="span" className="w-10 text-right shrink-0">{volume}%</Mono>
        </label>
        <Button variant="secondary" size="sm" icon={previewing ? Square : Volume2} disabled={!draft.music} onClick={preview}>{previewing ? t('Stop preview', 'Simamisha onyesho') : t('Preview sound', 'Sikiliza onyesho')}</Button>
      </div>

      <div className={cn(row, 'border-t border-outline-variant')}><MessagesSquare className={icon} strokeWidth={1.75} aria-hidden /><div className="flex-1 min-w-0"><Switch checked={draft.speech} disabled={!voices.supported} onChange={(v) => set({ speech: v })} label={t('Spoken instructions', 'Maelekezo ya sauti')} description={t('Your device reads each step aloud during a session. Separate from captions', 'Kifaa chako husoma kila hatua kwa sauti wakati wa mazoezi. Hakihusiani na manukuu')} /></div></div>
      {!voices.supported && <Meta>{t('This browser cannot read text aloud. Instructions stay on screen.', 'Kivinjari hiki hakiwezi kusoma maandishi kwa sauti. Maelekezo yanabaki kwenye skrini.')}</Meta>}
      {voices.supported && draft.speech && (
        <div className="flex flex-col gap-step-2 pb-step-2">
          <div className={cn(row, 'flex-wrap justify-between')}>
            <span className="font-label text-label-meta text-on-surface-variant">{t('Speaking rate', 'Kasi ya kusoma')}</span>
            <Segmented label={t('Speaking rate', 'Kasi ya kusoma')} value={draft.speechRate} onChange={(v) => set({ speechRate: v })} options={[{ id: 'slow', label: t('Slower', 'Polepole') }, { id: 'normal', label: t('Normal', 'Kawaida') }]} />
          </div>
          {lang === 'sw' && !voices.sw && (
            <div role="status">
              <Meta>{t('No Kiswahili voice on this device — instructions stay on screen.', 'Hakuna sauti ya Kiswahili kwenye kifaa hiki — maelekezo yanabaki kwenye skrini.')}</Meta>
              {voices.en && <Switch checked={draft.speakEnglish} onChange={(v) => set({ speakEnglish: v })} label={t('Speak in English instead', 'Soma kwa Kiingereza badala yake')} description={t('The words on screen stay in Kiswahili', 'Maneno kwenye skrini yanabaki kwa Kiswahili')} />}
            </div>
          )}
          {lang === 'en' && !voices.en && <Meta>{t('No English voice is installed on this device — instructions stay on screen.', 'Hakuna sauti ya Kiingereza iliyosakinishwa kwenye kifaa hiki — maelekezo yanabaki kwenye skrini.')}</Meta>}
        </div>
      )}

      <div className="border-t border-outline-variant pt-step-2 flex flex-col items-start gap-step-1">
        <Meta>{t('Voice control is turned on inside a session and is off until you choose it. Music, speech and voice choices are kept on this device only.', 'Amri za sauti huwashwa ndani ya mazoezi, na huwa zimezimwa hadi uzichague. Chaguo za muziki, usomaji na amri za sauti hubaki kwenye kifaa hiki tu.')}</Meta>
        <TextButton icon={CircleHelp} onClick={() => setHelp(true)}>{t('Voice and sound help', 'Msaada wa sauti na amri za sauti')}</TextButton>
      </div>
      <VoiceHelp open={help} onClose={() => setHelp(false)} />
    </Section>
  )
}

export default function Settings() {
  const t = useT(), l = useL(), navigate = useNavigate()
  const prefs = useStore((s) => s.prefs)
  const contact = useStore((s) => s.auth.contact)
  const { setPrefs, setAuth, showToast } = useStore.getState()
  const person = usePerson()
  const [draft, setDraft] = useState<Draft>(() => draftOf(prefs))

  const dirty = KEYS.some((k) => draft[k] !== prefs[k])
  // With low data on, the 3D guide is used whatever is chosen: it is drawn on the device and a photo is a download.
  const guide3d = draft.guidance === 'video' || draft.lowData
  const preview = [
    guide3d ? t('Exercises are shown by the animated 3D guide, drawn on this device.', 'Mazoezi yanaonyeshwa na mwongozo wa 3D wa michoro hai, unaochorwa kwenye kifaa hiki.') : t('Exercises are shown with a photo and written steps.', 'Mazoezi yanaonyeshwa kwa picha na hatua zilizoandikwa.'),
    draft.lowData ? t('Photos load smaller to save data.', 'Picha zinapakiwa ndogo ili kuokoa data.') : t('Full-size photos load as normal.', 'Picha kamili zinapakiwa kama kawaida.'),
    draft.music ? t(`Sessions play generated background music at ${Math.round(draft.musicVolume * 100)}% with soft cue sounds.`, `Mazoezi yanacheza muziki wa chinichini uliotengenezwa kwa ${Math.round(draft.musicVolume * 100)}% pamoja na milio laini ya ishara.`) : t('Sessions play no music or cue sounds.', 'Mazoezi hayachezi muziki wala milio ya ishara.'),
    draft.speech ? t('Each step is read aloud during a session, when this device has a voice for your language.', 'Kila hatua husomwa kwa sauti wakati wa mazoezi, kifaa hiki kikiwa na sauti ya lugha yako.') : t('Steps are not read aloud.', 'Hatua hazisomwi kwa sauti.'),
    draft.captions ? t('Captions show on every demonstration.', 'Manukuu yanaonekana kwenye kila onyesho.') : t('Captions are hidden until you turn them on in the player.', 'Manukuu yamefichwa hadi uyawashe kwenye kichezaji.'),
    draft.reducedMotion ? t('Screens change without movement, and the 3D guide waits for you to press “Play movement”.', 'Skrini zinabadilika bila mwendo, na mwongozo wa 3D unasubiri ubonyeze “Onyesha mwendo”.') : t('Screens use short, subtle transitions.', 'Skrini zinatumia mabadiliko mafupi na ya upole.'),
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
        <div className="flex items-center gap-step-3"><Gauge className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><div className="flex-1 min-w-0"><Switch checked={draft.lowData} onChange={(v) => setDraft({ ...draft, lowData: v })} label={t('Low data mode', 'Hali ya data kidogo')} description={t('Load smaller photos. The 3D exercise guide needs no download.', 'Pakia picha ndogo. Mwongozo wa 3D wa mazoezi hauhitaji kupakua chochote.')} /></div></div>
      </Section>

      <GuideAndSound draft={draft} set={(p) => setDraft({ ...draft, ...p })} />

      <Section title={t('Accessibility', 'Ufikivu')}>
        <div className="flex items-center gap-step-3"><ZapOff className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><div className="flex-1 min-w-0"><Switch checked={draft.reducedMotion} onChange={(v) => setDraft({ ...draft, reducedMotion: v })} label={t('Reduced motion', 'Punguza mwendo')} description={t('Turn off transitions and movement', 'Zima mabadiliko na mwendo wa skrini')} /></div></div>
        <div className="flex items-center gap-step-3"><Captions className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><div className="flex-1 min-w-0"><Switch checked={draft.captions} onChange={(v) => setDraft({ ...draft, captions: v })} label={t('Captions', 'Manukuu')} description={t('Show text for spoken guidance', 'Onyesha maandishi ya maelekezo ya sauti')} /></div></div>
      </Section>

      <Card tone={dirty ? 'teal' : undefined} className="flex flex-col gap-step-3" aria-live="polite">
        <RowTitle as="h2">{dirty ? t('Preview before saving', 'Onyesho kabla ya kuhifadhi') : t('Current preferences', 'Mapendeleo ya sasa')}</RowTitle>
        <ul className="list-disc pl-step-5 flex flex-col gap-step-1 font-body text-label-meta text-on-surface-variant">{preview.map((p) => <li key={p}>{p}</li>)}</ul>
        <div className="flex flex-col sm:flex-row gap-step-2">
          <Button onClick={save} disabled={!dirty}>{l('saveChanges')}</Button>
          <Button variant="secondary" disabled={!dirty} onClick={() => setDraft(draftOf(prefs))}>{l('cancel')}</Button>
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
