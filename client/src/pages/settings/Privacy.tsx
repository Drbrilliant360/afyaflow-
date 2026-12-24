import { useEffect, useState } from 'react'
import { ArrowLeft, Bell, BellOff, BellRing, Building2, Check, CircleDashed, Download, FileDown, Info, Link2, Microscope, Pencil, ShieldCheck, SlidersHorizontal, Trash2, Unlink } from 'lucide-react'
import { useStore } from '../../store'
import { useL, useT } from '../../lib/i18n'
import { isApiError, privacy as privacyApi, type AccessLogEntry, type DataRequestEntry } from '../../lib/api'
import { clearDeviceData, downloadJson } from '../../lib/device'
import { toEAT } from '../../lib/time'
import { fmtDate } from '../recovery/status'
import { Button, Card, Checkbox, Dialog, Field, FieldError, focusFirstInvalid, Meta, Mono, Notice, PageTitle, Pill, RowTitle, SectionTitle, Switch, Textarea, TextLink } from '../../ui'
import { SkeletonRows } from '../../ui/feedback'

type Open = null | 'review' | 'stop' | 'correct' | 'delete'
const FIELDS = ['Assigned plan progress', 'Check-in answers', 'Review requests']
const FIELDS_SW: Record<string, string> = { 'Assigned plan progress': 'Maendeleo ya mpango uliopangiwa', 'Check-in answers': 'Majibu ya tathmini', 'Review requests': 'Maombi ya mapitio' }

export default function Privacy() {
  const t = useT(), l = useL()
  const lang = useStore((s) => s.lang)
  const sharing = useStore((s) => s.sharing)
  const consent = useStore((s) => s.consent)
  const permission = useStore((s) => s.notifications)
  const signedIn = useStore((s) => !!s.sessionUser)
  const requests = useStore((s) => s.dataRequests)
  const { setSharing, setConsent, showToast, requestData, loadDataRequests } = useStore.getState()
  const [open, setOpen] = useState<Open>(null)
  const [fields, setFields] = useState(sharing.fields)
  const [correction, setCorrection] = useState('')
  const [correctionTried, setCorrectionTried] = useState(false)
  const [step, setStep] = useState(1)
  const [understood, setUnderstood] = useState(false)
  const [busy, setBusy] = useState<null | 'copy' | 'correction' | 'download' | 'erase'>(null)
  const loading = useStore((s) => !!s.loading.requests)
  const [accessState, setAccessState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [error, setError] = useState('')
  const [loadFailed, setLoadFailed] = useState(false)
  const [access, setAccess] = useState<AccessLogEntry[] | null>(null)

  // Signed in: the list is the server's. Otherwise it is what this device kept.
  useEffect(() => { void loadDataRequests().then((ok) => setLoadFailed(!ok)) }, [signedIn, loadDataRequests])
  // Who at a clinic opened the record: read when the access dialog opens, shown only if the server answers.
  useEffect(() => {
    if (open !== 'review' || !signedIn) return
    let live = true
    setAccessState('loading')
    privacyApi.accessLog().then((r) => { if (live) { setAccess(r.entries); setAccessState('ready') } }).catch(() => { if (live) { setAccess(null); setAccessState('failed') } })
    return () => { live = false }
  }, [open, signedIn])

  const unreachable = t('The server could not be reached. Nothing was changed. Try again when you are online.', 'Seva haikupatikana. Hakuna kilichobadilishwa. Jaribu tena ukiwa mtandaoni.')
  const when = (iso: string) => fmtDate(toEAT(iso), lang, true)
  const kindLabel: Record<DataRequestEntry['kind'], string> = { copy: t('Copy of your information', 'Nakala ya taarifa zako'), correction: t('Correction', 'Marekebisho'), deletion: t('Account deletion', 'Kufuta akaunti') }
  const statusLabel = (r: DataRequestEntry) => r.local ? t('Kept on this device · not sent', 'Limehifadhiwa kwenye kifaa hiki · halijatumwa')
    : r.status === 'completed' ? t('Completed', 'Limekamilika') : r.status === 'in_progress' ? t('In progress', 'Linashughulikiwa')
    : r.status === 'rejected' ? t('Not accepted', 'Halikukubaliwa') : r.status === 'cancelled' ? t('Cancelled', 'Limeghairiwa') : t('Received', 'Limepokelewa')
  const openCopy = requests.some((r) => r.kind === 'copy' && (r.local || r.status === 'received' || r.status === 'in_progress'))

  const record = async (kind: 'copy' | 'correction', detail?: string) => {
    setBusy(kind); setError('')
    const out = await requestData(kind, detail)
    setBusy(null)
    if (!out.ok) { const msg = out.message || unreachable; if (kind === 'correction') setError(msg); else showToast(msg, 'error'); return false }
    const done = kind === 'copy' ? t('Copy request recorded', 'Ombi la nakala limerekodiwa') : t('Correction request recorded', 'Ombi la marekebisho limerekodiwa')
    showToast(out.on === 'server' ? done : `${done} · ${t('kept on this device', 'limehifadhiwa kwenye kifaa hiki')}`)
    return true
  }
  const download = async () => {
    if (!signedIn) {
      // No server holds anything: the copy is what this browser keeps.
      const { toast: _toast, ...state } = useStore.getState()
      downloadJson('afyaflow-this-device.json', JSON.parse(JSON.stringify({ exportedAt: new Date().toISOString(), source: 'this device only', record: state })))
      showToast(t("This device's data was downloaded", 'Data ya kifaa hiki imepakuliwa'))
      return
    }
    setBusy('download')
    try {
      downloadJson('afyaflow-record.json', await privacyApi.exportRecord())
      showToast(t('Your record was downloaded', 'Rekodi yako imepakuliwa'))
      setLoadFailed(!(await loadDataRequests())) // the export completes an open copy request
    } catch (e) {
      showToast(isApiError(e) && !e.unreachable ? e.message : t('The server could not be reached. No file was produced.', 'Seva haikupatikana. Hakuna faili lililotolewa.'), 'error')
    }
    setBusy(null)
  }
  const erase = async () => {
    if (!signedIn) { clearDeviceData(); return }
    setBusy('erase'); setError('')
    try {
      await privacyApi.request('deletion') // the dated request; it is erased with the account
      await privacyApi.deleteAccount()
      clearDeviceData()
    } catch (e) {
      setBusy(null)
      if (isApiError(e) && e.unauthenticated) useStore.getState().clearSession()
      setError(isApiError(e) && e.code === 'demo_account' ? t('This is a fictional demo account, so the server refused to erase it. The deletion request was recorded and nothing was deleted.', 'Hii ni akaunti ya majaribio ya kubuni, kwa hiyo seva imekataa kuifuta. Ombi la kufuta limerekodiwa na hakuna kilichofutwa.')
        : isApiError(e) && !e.unreachable ? `${e.message} ${t('Nothing was deleted.', 'Hakuna kilichofutwa.')}`
        : t('The server could not be reached, so nothing was deleted. Try again when you are online.', 'Seva haikupatikana, kwa hiyo hakuna kilichofutwa. Jaribu tena ukiwa mtandaoni.'))
      void loadDataRequests()
    }
  }

  const field = (f: string) => (lang === 'sw' ? FIELDS_SW[f] ?? f : f)
  const close = () => { setOpen(null); setStep(1); setUnderstood(false); setCorrection(''); setCorrectionTried(false); setError('') }
  const cancel = <Button variant="secondary" onClick={close} disabled={busy === 'erase' || busy === 'correction'}>{l('cancel')}</Button>
  const permissionLabel = { default: t('Not decided yet', 'Bado haijaamuliwa'), granted: t('Allowed', 'Imeruhusiwa'), denied: t('Not allowed', 'Haijaruhusiwa') }[permission]

  return (
    <div className="flex flex-col gap-step-5 max-w-form">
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
            <Button variant="secondary" size="sm" icon={Download} busy={busy === 'copy'} disabled={openCopy} onClick={() => void record('copy')}>{t('Request a copy', 'Omba nakala')}</Button>
            <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setOpen('correct')}>{t('Correct information', 'Sahihisha taarifa')}</Button>
            <Button variant="ghost" size="sm" icon={Trash2} className="!text-danger" onClick={() => setOpen('delete')}>{signedIn ? t('Delete account', 'Futa akaunti') : t('Clear this device', 'Futa data ya kifaa hiki')}</Button>
          </div>
          {loadFailed && <Notice tone="warn" icon={Info} role="status">{t('Your requests could not be loaded from the server. This list shows only what this device has.', 'Maombi yako hayakuweza kupakiwa kutoka kwenye seva. Orodha hii inaonyesha kilichopo kwenye kifaa hiki tu.')}</Notice>}
          {loading && requests.length === 0 && <SkeletonRows rows={2} label={t('Loading your requests', 'Inapakia maombi yako')} />}
          {requests.length > 0 && (
            <ul className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant" aria-label={t('Your requests', 'Maombi yako')}>
              {requests.map((r) => (
                <li key={r.id} className="py-step-3 flex flex-col gap-step-1">
                  <div className="flex flex-wrap items-center justify-between gap-step-2">
                    <span className="font-label text-label-control text-on-surface">{kindLabel[r.kind]}</span>
                    <Pill tone={r.local ? 'warn' : r.status === 'completed' ? 'teal' : 'neutral'} icon={r.status === 'completed' && !r.local ? Check : CircleDashed}>{statusLabel(r)}</Pill>
                  </div>
                  <Mono>{when(r.createdAt)} EAT</Mono>
                  {r.detail && <p className="font-body text-label-meta text-on-surface-variant break-words">{r.detail}</p>}
                </li>
              ))}
            </ul>
          )}
          {requests.some((r) => r.kind === 'copy') && (
            <div className="flex flex-col gap-step-2">
              <Button variant="secondary" size="sm" icon={FileDown} className="self-start" busy={busy === 'download'} onClick={() => void download()}>{busy === 'download' ? t('Preparing your file…', 'Inaandaa faili lako…') : signedIn ? t('Download my record (JSON)', 'Pakua rekodi yangu (JSON)') : t("Download this device's data (JSON)", 'Pakua data ya kifaa hiki (JSON)')}</Button>
              <Meta>{signedIn
                ? t('The file holds everything stored about your account. Keep it somewhere private.', 'Faili lina kila kilichohifadhiwa kuhusu akaunti yako. Lihifadhi mahali pa faragha.')
                : t('You are not signed in, so no server holds a record. The file contains only what is kept on this device.', 'Hujaingia, kwa hiyo hakuna seva yenye rekodi. Faili lina kilichohifadhiwa kwenye kifaa hiki tu.')}</Meta>
            </div>
          )}
          {!signedIn && requests.some((r) => r.local) && <Meta>{t('Requests made without a signed-in account are kept on this device only. Nobody receives them.', 'Maombi yaliyotolewa bila akaunti iliyoingia yanahifadhiwa kwenye kifaa hiki tu. Hakuna anayeyapokea.')}</Meta>}
        </Card>
      </section>

      <Dialog open={open === 'review'} onClose={close} title={t('Review access', 'Pitia ruhusa')}
        footer={<>{cancel}<Button onClick={() => { setSharing({ fields: FIELDS.filter((f) => fields.includes(f)) }); showToast(t('Changes saved', 'Mabadiliko yamehifadhiwa')); close() }}>{l('saveChanges')}</Button></>}>
        <p className="font-body text-body-reading text-on-surface-variant">{t(`Choose what ${sharing.recipient} can see.`, `Chagua kile ambacho ${sharing.recipient} inaweza kuona.`)}</p>
        <div className="flex flex-col">
          {FIELDS.map((f) => <Checkbox key={f} checked={fields.includes(f)} onChange={(v) => setFields(v ? [...fields, f] : fields.filter((x) => x !== f))}>{field(f)}</Checkbox>)}
        </div>
        <Notice icon={ShieldCheck}>{t('Meals, costs and notes you write for yourself are never shared with a clinic.', 'Milo, gharama na maelezo unayojiandikia hayashirikiwi kamwe na kliniki.')}</Notice>
        {signedIn && accessState === 'loading' && <SkeletonRows rows={3} label={t('Loading who opened your record', 'Inapakia waliofungua rekodi yako')} />}
        {signedIn && accessState === 'failed' && <Notice tone="warn" icon={Info} role="status">{t('The list of who opened your record could not be loaded. Close this and try again.', 'Orodha ya waliofungua rekodi yako haikuweza kupakiwa. Funga hapa kisha ujaribu tena.')}</Notice>}
        {signedIn && accessState === 'ready' && access && (
          <section aria-labelledby="access-log" className="flex flex-col gap-step-2">
            <RowTitle as="h3"><span id="access-log">{t('Who opened your record', 'Nani alifungua rekodi yako')}</span></RowTitle>
            {access.length === 0 ? <Meta>{t('No clinic has opened or changed your record.', 'Hakuna kliniki iliyofungua au kubadilisha rekodi yako.')}</Meta> : (
              <ul className="flex flex-col divide-y divide-outline-variant border-y border-outline-variant max-h-[220px] overflow-y-auto">
                {access.slice(0, 30).map((e, i) => (
                  <li key={i} className="py-step-2 flex flex-wrap items-baseline justify-between gap-x-step-3 gap-y-step-1">
                    <span className="font-label text-label-meta text-on-surface">{e.clinic || t('Clinic', 'Kliniki')} · {e.action} · {e.resource}{e.outcome !== 'allowed' ? ` · ${t('refused', 'imekataliwa')}` : ''}</span>
                    <Mono as="span">{when(e.at)} EAT</Mono>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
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
        footer={<>{cancel}<Button busy={busy === 'correction'} onClick={() => { if (!correction.trim()) { setCorrectionTried(true); focusFirstInvalid(); return } void record('correction', correction.trim()).then((ok) => { if (ok) close() }) }}>{busy === 'correction' ? t('Sending…', 'Inatuma…') : t('Record request', 'Rekodi ombi')}</Button></>}>
        <Field label={t('What needs correcting?', 'Nini kinahitaji kusahihishwa?')} htmlFor="correction" error={correctionTried && !correction.trim() ? t('Describe what needs correcting.', 'Eleza kinachohitaji kusahihishwa.') : undefined} hint={signedIn
          ? t('Do not include symptoms or urgent concerns here. The request is saved with your account and waits for a person to review it.', 'Usiweke dalili au mambo ya dharura hapa. Ombi linahifadhiwa kwenye akaunti yako na linasubiri mtu alipitie.')
          : t('Do not include symptoms or urgent concerns here. You are not signed in, so this is kept on this device only and nobody receives it.', 'Usiweke dalili au mambo ya dharura hapa. Hujaingia, kwa hiyo hili linahifadhiwa kwenye kifaa hiki tu na hakuna anayelipokea.')}>
          <Textarea id="correction" value={correction} maxLength={400} onChange={(e) => setCorrection(e.target.value)} />
        </Field>
        {error && <FieldError>{error}</FieldError>}
      </Dialog>

      <Dialog open={open === 'delete'} onClose={() => { if (!busy) close() }} title={signedIn ? t('Delete account', 'Futa akaunti') : t('Clear this device', 'Futa data ya kifaa hiki')}
        footer={<>{cancel}{step < 3
          ? <Button variant="secondary" onClick={() => { if (step === 2 && !understood) { setError(t('Tick the box to confirm before you continue.', 'Weka alama kwenye kisanduku kuthibitisha kabla ya kuendelea.')); return } setError(''); setStep(step + 1) }}>{l('continue')}</Button>
          : <Button variant="danger" busy={busy === 'erase'} onClick={() => void erase()}>{busy === 'erase' ? t('Deleting your account…', 'Inafuta akaunti yako…') : signedIn ? t('Delete my account', 'Futa akaunti yangu') : t("Clear this device's data", 'Futa data ya kifaa hiki')}</Button>}</>}>
        <Mono>{t(`Step ${step} of 3`, `Hatua ${step} kati ya 3`)}</Mono>
        {step === 1 && (signedIn ? <>
          <p className="font-body text-body-reading text-on-surface">{t('Deleting your account permanently erases it from the AfyaFlow server: your phone number and password, plans, saved items, notes, reminders, requests and clinic messages. Sharing with any clinic ends.', 'Kufuta akaunti yako kunaifuta kabisa kwenye seva ya AfyaFlow: namba yako ya simu na nenosiri, ratiba, vilivyohifadhiwa, maelezo, vikumbusho, maombi na jumbe za kliniki. Kushiriki na kliniki yoyote kunakoma.')}</p>
          <p className="font-body text-label-meta text-on-surface-variant">{t('Records a clinic already holds are kept by that clinic under its own rules.', 'Rekodi ambazo kliniki tayari inazo hubaki kwa kliniki hiyo kwa taratibu zake.')}</p>
        </> : <>
          <p className="font-body text-body-reading text-on-surface">{t('You are not signed in, so AfyaFlow holds nothing about you on a server. This clears what is kept on this device: plans, saved items, notes, reminders and requests.', 'Hujaingia, kwa hiyo AfyaFlow haina chochote kukuhusu kwenye seva. Hatua hii inafuta kilichohifadhiwa kwenye kifaa hiki: ratiba, vilivyohifadhiwa, maelezo, vikumbusho na maombi.')}</p>
          <p className="font-body text-label-meta text-on-surface-variant">{t('Nothing is sent anywhere. Other devices are not affected.', 'Hakuna kinachotumwa popote. Vifaa vingine haviathiriki.')}</p>
        </>)}
        {step === 2 && <Checkbox checked={understood} onChange={setUnderstood}>{t('I understand what will be removed and that it cannot be undone.', 'Ninaelewa kitakachoondolewa na kwamba hakiwezi kurejeshwa.')}</Checkbox>}
        {step === 3 && <Notice tone="warn" icon={Info}>{signedIn
          ? t('This is the final step. Your account is erased from the server now, you are signed out, and this device is cleared. It cannot be undone.', 'Hii ni hatua ya mwisho. Akaunti yako inafutwa kwenye seva sasa, unatolewa, na kifaa hiki kinasafishwa. Haiwezi kutenduliwa.')
          : t("This is the final step. This device's data is cleared now. No account is deleted because none exists on a server.", 'Hii ni hatua ya mwisho. Data ya kifaa hiki inafutwa sasa. Hakuna akaunti inayofutwa kwa sababu hakuna iliyopo kwenye seva.')}</Notice>}
        {error && <FieldError>{error}</FieldError>}
      </Dialog>
    </div>
  )
}
