import { useState } from 'react'
import { ArrowLeft, Bell, BellOff, BellRing, Building2, Check, CircleDashed, Download, Info, Link2, Microscope, Pencil, ShieldCheck, SlidersHorizontal, Trash2, Unlink } from 'lucide-react'
import { useStore } from '../../store'
import { useL, useT } from '../../lib/i18n'
import { Button, Card, Checkbox, Dialog, Field, Meta, Mono, Notice, PageTitle, Pill, RowTitle, SectionTitle, Switch, TextLink, Textarea } from '../../ui'

type Open = null | 'review' | 'stop' | 'correct' | 'delete'
const FIELDS = ['Assigned plan progress', 'Check-in answers', 'Review requests']
const FIELDS_SW: Record<string, string> = { 'Assigned plan progress': 'Maendeleo ya mpango uliopangiwa', 'Check-in answers': 'Majibu ya tathmini', 'Review requests': 'Maombi ya mapitio' }

export default function Privacy() {
  const t = useT(), l = useL()
  const lang = useStore((s) => s.lang)
  const sharing = useStore((s) => s.sharing)
  const consent = useStore((s) => s.consent)
  const permission = useStore((s) => s.notifications)
  const { setSharing, setConsent, showToast } = useStore.getState()
  const [open, setOpen] = useState<Open>(null)
  const [fields, setFields] = useState(sharing.fields)
  const [correction, setCorrection] = useState('')
  const [step, setStep] = useState(1)
  const [understood, setUnderstood] = useState(false)
  const [requested, setRequested] = useState({ copy: false, deletion: false })

  const field = (f: string) => (lang === 'sw' ? FIELDS_SW[f] ?? f : f)
  const close = () => { setOpen(null); setStep(1); setUnderstood(false); setCorrection('') }
  const cancel = <Button variant="secondary" onClick={close}>{l('cancel')}</Button>
  const permissionLabel = { default: t('Not decided yet', 'Bado haijaamuliwa'), granted: t('Allowed', 'Imeruhusiwa'), denied: t('Not allowed', 'Haijaruhusiwa') }[permission]

  return (
    <div className="flex flex-col gap-step-5 max-w-[760px]">
      <TextLink to="/settings" icon={ArrowLeft} className="self-start">{l('settings')}</TextLink>
      <PageTitle sub={t('See who receives your information, and change it at any time.', 'Angalia nani anapokea taarifa zako, na ubadili wakati wowote.')}>{t('Privacy and sharing', 'Faragha na kushiriki')}</PageTitle>

      <section aria-labelledby="clinic-heading" className="flex flex-col gap-step-3">
        <SectionTitle id="clinic-heading">{t('Clinic connections', 'Miunganisho ya kliniki')}</SectionTitle>
        <Card as="article" className="flex flex-col gap-step-4" aria-live="polite">
          <div className="flex items-start gap-step-3">
            <Building2 className="w-6 h-6 shrink-0 text-primary mt-[2px]" strokeWidth={1.75} aria-hidden />
            <div className="flex-1 min-w-0 flex flex-col gap-step-1">
              <RowTitle>{sharing.recipient}</RowTitle>
              <div><Pill tone={sharing.active ? 'teal' : 'neutral'} icon={sharing.active ? Link2 : Unlink}>{sharing.active ? t('Sharing is on', 'Kushiriki kumewashwa') : t('Sharing is stopped', 'Kushiriki kumesimamishwa')}</Pill></div>
            </div>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-x-step-6 gap-y-step-2 font-label text-label-meta">
            <dt className="text-on-surface-variant">{t('Recipient', 'Mpokeaji')}</dt><dd className="text-on-surface">{sharing.recipient}</dd>
            <dt className="text-on-surface-variant">{t('Fields shared', 'Taarifa zinazoshirikiwa')}</dt>
            <dd className="text-on-surface">{sharing.active ? (sharing.fields.length ? sharing.fields.map(field).join(', ') : t('Nothing selected', 'Hakuna kilichochaguliwa')) : t('Nothing is being shared', 'Hakuna kinachoshirikiwa')}</dd>
            <dt className="text-on-surface-variant">{t('Review date', 'Tarehe ya mapitio')}</dt><dd><Mono as="span" className="!text-on-surface">{sharing.reviewDate}</Mono></dd>
          </dl>
          <div className="flex flex-wrap gap-step-2 border-t border-outline-variant pt-step-4">
            {sharing.active ? <>
              <Button variant="secondary" size="sm" icon={SlidersHorizontal} onClick={() => { setFields(sharing.fields); setOpen('review') }}>{t('Review access', 'Pitia ruhusa')}</Button>
              <Button variant="secondary" size="sm" icon={Unlink} onClick={() => setOpen('stop')}>{t('Stop sharing', 'Acha kushiriki')}</Button>
            </> : <Button variant="secondary" size="sm" icon={Link2} onClick={() => { setSharing({ active: true }); showToast(t(`Sharing with ${sharing.recipient} is on again`, `Kushiriki na ${sharing.recipient} kumewashwa tena`)) }}>{t('Share again', 'Shiriki tena')}</Button>}
          </div>
        </Card>
      </section>

      <section aria-labelledby="consent-heading" className="flex flex-col gap-step-3">
        <SectionTitle id="consent-heading">{t('Optional consents', 'Ridhaa za hiari')}</SectionTitle>
        <Card className="flex flex-col divide-y divide-outline-variant !py-step-2">
          <div className="flex items-center gap-step-3"><Building2 className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><div className="flex-1 min-w-0"><Switch checked={consent.clinicSharing} onChange={(v) => setConsent({ clinicSharing: v })} label={t('Clinic sharing', 'Kushiriki na kliniki')} description={t('Allow a clinic you connect to receive the fields you choose', 'Ruhusu kliniki unayounganisha ipokee taarifa unazochagua')} /></div></div>
          <div className="flex items-center gap-step-3"><Bell className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><div className="flex-1 min-w-0"><Switch checked={consent.reminders} onChange={(v) => setConsent({ reminders: v })} label={t('Reminders', 'Vikumbusho')} description={t('Use your schedule to prepare reminders', 'Tumia ratiba yako kuandaa vikumbusho')} /></div></div>
          <div className="flex items-center gap-step-3"><Microscope className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><div className="flex-1 min-w-0"><Switch checked={consent.research} onChange={(v) => setConsent({ research: v })} label={t('Research', 'Utafiti')} description={t('Include anonymised usage in service research', 'Jumuisha matumizi yasiyo na utambulisho kwenye utafiti wa huduma')} /></div></div>
        </Card>
        <Meta>{t('Each consent is separate. Turning one off does not change the others.', 'Kila ridhaa inajitegemea. Kuzima moja hakubadilishi nyingine.')}</Meta>
      </section>

      <section aria-labelledby="notif-heading" className="flex flex-col gap-step-3">
        <SectionTitle id="notif-heading">{t('Notification permission', 'Ruhusa ya arifa')}</SectionTitle>
        <Card className="flex flex-col gap-step-2">
          <div className="flex flex-wrap items-center gap-step-2"><BellRing className="w-5 h-5 text-on-surface-variant" strokeWidth={1.75} aria-hidden /><span className="font-label text-label-control text-on-surface">{t('This device', 'Kifaa hiki')}</span><Pill icon={{ default: CircleDashed, granted: Check, denied: BellOff }[permission]}>{permissionLabel}</Pill></div>
          <p className="font-body text-label-meta text-on-surface-variant">{t('This only controls whether this device may show reminders. It is separate from clinical sharing and sends nothing to a clinic.', 'Hii inadhibiti tu kama kifaa hiki kinaweza kuonyesha vikumbusho. Haihusiani na kushiriki taarifa za kitabibu na haitumi chochote kliniki.')}</p>
          <TextLink to="/reminders" icon={Bell} className="self-start">{t('Manage in Reminders', 'Dhibiti kwenye Vikumbusho')}</TextLink>
        </Card>
      </section>

      <section aria-labelledby="data-heading" className="flex flex-col gap-step-3">
        <SectionTitle id="data-heading">{t('Your information', 'Taarifa zako')}</SectionTitle>
        <Card className="flex flex-col gap-step-3" aria-live="polite">
          <div className="flex flex-wrap gap-step-2">
            <Button variant="secondary" size="sm" icon={Download} disabled={requested.copy} onClick={() => { setRequested({ ...requested, copy: true }); showToast(t('Copy request recorded', 'Ombi la nakala limerekodiwa')) }}>{t('Request a copy', 'Omba nakala')}</Button>
            <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setOpen('correct')}>{t('Correct information', 'Sahihisha taarifa')}</Button>
            <Button variant="ghost" size="sm" icon={Trash2} className="!text-danger" disabled={requested.deletion} onClick={() => setOpen('delete')}>{t('Request account deletion', 'Omba kufuta akaunti')}</Button>
          </div>
          {requested.copy && <Meta>{t('Copy request recorded. In this prototype no file is produced.', 'Ombi la nakala limerekodiwa. Katika kielelezo hiki hakuna faili linalotolewa.')}</Meta>}
          {requested.deletion && <Meta>{t('Deletion request recorded. Nothing has been deleted in this prototype.', 'Ombi la kufuta limerekodiwa. Hakuna kilichofutwa katika kielelezo hiki.')}</Meta>}
        </Card>
      </section>

      <Dialog open={open === 'review'} onClose={close} title={t('Review access', 'Pitia ruhusa')}
        footer={<>{cancel}<Button onClick={() => { setSharing({ fields: FIELDS.filter((f) => fields.includes(f)) }); showToast(t('Changes saved', 'Mabadiliko yamehifadhiwa')); close() }}>{l('saveChanges')}</Button></>}>
        <p className="font-body text-body-reading text-on-surface-variant">{t(`Choose what ${sharing.recipient} can see.`, `Chagua kile ambacho ${sharing.recipient} inaweza kuona.`)}</p>
        <div className="flex flex-col">
          {FIELDS.map((f) => <Checkbox key={f} checked={fields.includes(f)} onChange={(v) => setFields(v ? [...fields, f] : fields.filter((x) => x !== f))}>{field(f)}</Checkbox>)}
        </div>
        <Notice icon={ShieldCheck}>{t('Meals, costs and notes you write for yourself are never shared with a clinic.', 'Milo, gharama na maelezo unayojiandikia hayashirikiwi kamwe na kliniki.')}</Notice>
      </Dialog>

      <Dialog open={open === 'stop'} onClose={close} title={t('Stop sharing?', 'Acha kushiriki?')}
        footer={<>{cancel}<Button variant="danger" onClick={() => { setSharing({ active: false }); showToast(t('Sharing stopped', 'Kushiriki kumesimamishwa')); close() }}>{t('Stop sharing', 'Acha kushiriki')}</Button></>}>
        <p className="font-body text-body-reading text-on-surface">{t(`${sharing.recipient} will no longer receive new information from AfyaFlow.`, `${sharing.recipient} haitapokea tena taarifa mpya kutoka AfyaFlow.`)}</p>
        <ul className="list-disc pl-step-5 flex flex-col gap-step-1 font-body text-label-meta text-on-surface-variant">
          <li>{t('Your clinician cannot see new check-ins or progress, so plan reviews may take longer.', 'Mtaalamu wako hataona tathmini au maendeleo mapya, kwa hiyo mapitio ya mpango yanaweza kuchukua muda zaidi.')}</li>
          <li>{t('Information already received by the clinic stays in its records.', 'Taarifa ambazo kliniki imeshapokea zinabaki kwenye rekodi zake.')}</li>
          <li>{t('You can share again at any time.', 'Unaweza kushiriki tena wakati wowote.')}</li>
        </ul>
      </Dialog>

      <Dialog open={open === 'correct'} onClose={close} title={t('Correct information', 'Sahihisha taarifa')}
        footer={<>{cancel}<Button disabled={!correction.trim()} onClick={() => { showToast(t('Correction request recorded', 'Ombi la marekebisho limerekodiwa')); close() }}>{t('Record request', 'Rekodi ombi')}</Button></>}>
        <Field label={t('What needs correcting?', 'Nini kinahitaji kusahihishwa?')} htmlFor="correction" hint={t('Do not include symptoms or urgent concerns here. This is recorded in the prototype only.', 'Usiweke dalili au mambo ya dharura hapa. Hili linarekodiwa kwenye kielelezo tu.')}>
          <Textarea id="correction" value={correction} maxLength={400} onChange={(e) => setCorrection(e.target.value)} />
        </Field>
      </Dialog>

      <Dialog open={open === 'delete'} onClose={close} title={t('Request account deletion', 'Omba kufuta akaunti')}
        footer={<>{cancel}{step < 3
          ? <Button variant="secondary" disabled={step === 2 && !understood} onClick={() => setStep(step + 1)}>{l('continue')}</Button>
          : <Button variant="danger" onClick={() => { setRequested({ ...requested, deletion: true }); showToast(t('Deletion request recorded. Nothing was deleted.', 'Ombi la kufuta limerekodiwa. Hakuna kilichofutwa.')); close() }}>{t('Record deletion request', 'Rekodi ombi la kufuta')}</Button>}</>}>
        <Mono>{t(`Step ${step} of 3`, `Hatua ${step} kati ya 3`)}</Mono>
        {step === 1 && <>
          <p className="font-body text-body-reading text-on-surface">{t('Deleting an account would remove your plans, saved items, notes and reminders, and end sharing with any clinic.', 'Kufuta akaunti kungeondoa ratiba zako, vilivyohifadhiwa, maelezo na vikumbusho, na kusitisha kushiriki na kliniki yoyote.')}</p>
          <p className="font-body text-label-meta text-on-surface-variant">{t('Records a clinic already holds are kept by that clinic under its own rules.', 'Rekodi ambazo kliniki tayari inazo hubaki kwa kliniki hiyo kwa taratibu zake.')}</p>
        </>}
        {step === 2 && <Checkbox checked={understood} onChange={setUnderstood}>{t('I understand what a deletion would remove and that it could not be undone.', 'Ninaelewa kile ambacho kufuta kungeondoa na kwamba hakungeweza kutenduliwa.')}</Checkbox>}
        {step === 3 && <Notice tone="warn" icon={Info}>{t('In this prototype the final step only records your request. Nothing is deleted and your account stays as it is.', 'Katika kielelezo hiki hatua ya mwisho inarekodi ombi lako tu. Hakuna kinachofutwa na akaunti yako inabaki ilivyo.')}</Notice>}
      </Dialog>
    </div>
  )
}
