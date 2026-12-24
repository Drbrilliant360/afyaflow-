import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CirclePause, MapPin, MessageSquareWarning, ShieldAlert } from 'lucide-react'
import { useStore } from '../../store'
import { pick, useT } from '../../lib/i18n'
import { CLINIC } from '../../data/demo'
import { FocusShell } from '../../shell/shells'
import { Button, ButtonLink, Card, Dialog, Meta, Notice, PageTitle, RowTitle, TextButton } from '../../ui'

/**
 * Pause and help. The urgent variant carries no training controls and no way back into a
 * session. It does not depend on sign-in. Clinical copy needs local professional approval.
 */
export default function Help() {
  const t = useT(), nav = useNavigate()
  const [params] = useSearchParams()
  const lang = useStore((s) => s.lang)
  const storeUrgent = useStore((s) => s.urgent)
  const setUrgent = useStore((s) => s.setUrgent)
  const updateToday = useStore((s) => s.updateToday)
  const status = useStore((s) => s.today.status)
  const showToast = useStore((s) => s.showToast)
  const fromLink = params.get('urgent') === '1'
  const urgent = storeUrgent || fromLink
  const [options, setOptions] = useState(false)
  const [confirm, setConfirm] = useState(false)

  // Opening the urgent page records the warning sign so no other screen offers training.
  useEffect(() => {
    if (!fromLink) return
    const s = useStore.getState()
    if (!s.urgent) s.setUrgent(true)
    if (s.today.status === 'upnext') s.updateToday({ status: 'paused' })
  }, [fromLink])

  if (urgent) {
    const clear = () => { setUrgent(false); setConfirm(false); nav('/today', { replace: true }) }
    return (
      <FocusShell backTo="/today" backLabel={t('Today', 'Leo')}>
        <section role="alert" className="bg-ink text-on-ink rounded-panel p-step-5 md:p-step-8 flex flex-col gap-step-4">
          <ShieldAlert className="w-8 h-8" strokeWidth={1.75} aria-hidden />
          <h1 className="font-headline text-headline-page-mobile md:text-headline-page text-balance">{t('Seek urgent medical care now. Do not wait for a message from the clinic.', 'Tafuta huduma ya dharura sasa. Usisubiri ujumbe kutoka kliniki.')}</h1>
          <p className="font-body text-body-reading">{t('Your activity is stopped. Stay still if you can, and ask someone nearby to help you.', 'Mazoezi yako yamesimamishwa. Tulia ukiweza, na mwombe mtu aliye karibu akusaidie.')}</p>
          <Button variant="secondary" className="self-start" aria-expanded={options} aria-controls="emergency-options" onClick={() => setOptions(true)} disabled={options}>{t('View emergency options', 'Angalia msaada wa dharura')}</Button>
        </section>

        {options && (
          <Card id="emergency-options" tabIndex={-1} className="flex flex-col gap-step-3 border-ink">
            <div className="flex items-center gap-step-3"><MapPin className="w-6 h-6 shrink-0" strokeWidth={1.75} aria-hidden /><RowTitle as="h2">{t('Emergency options', 'Msaada wa dharura')}</RowTitle></div>
            <p className="font-body text-body-reading">{t('Verified local contact details are not yet configured in this prototype.', 'Mawasiliano ya dharura yaliyothibitishwa bado hayajawekwa kwenye toleo hili la majaribio.')}</p>
            <p className="font-body text-body-reading">{t('Use the emergency service you know, or go to the nearest health facility you know. If you can, ask someone to go with you.', 'Tumia huduma ya dharura unayoifahamu, au nenda kituo cha afya kilicho karibu unachokifahamu. Ukiweza, mwombe mtu akusindikize.')}</p>
            <Meta>{t('The clinic inbox and Ask are not emergency services.', 'Kikasha cha kliniki na Uliza si huduma za dharura.')}</Meta>
          </Card>
        )}

        <TextButton className="self-start !text-on-surface-variant" onClick={() => setConfirm(true)}>{t('This no longer applies', 'Hili halihusiki tena')}</TextButton>

        <Dialog open={confirm} onClose={() => setConfirm(false)} title={t('Remove the urgent notice?', 'Ondoa tangazo la dharura?')}
          footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{t('Keep the notice', 'Bakiza tangazo')}</Button><Button variant="ink" onClick={clear}>{t('Yes, remove it', 'Ndiyo, liondoe')}</Button></>}>
          <p className="font-body text-body-reading">{t('Only continue if you have no chest pain, trouble breathing, heavy bleeding or fainting. AfyaFlow cannot check this for you.', 'Endelea tu ikiwa huna maumivu ya kifua, shida ya kupumua, kutoka damu nyingi wala kuzimia. AfyaFlow haiwezi kukuhakikishia hili.')}</p>
          <p className="font-body text-body-reading text-on-surface-variant">{t('Today’s session stays paused. Removing this notice is not medical clearance.', 'Mazoezi ya leo yanabaki yamesitishwa. Kuondoa tangazo hili si ruhusa ya kitabibu.')}</p>
        </Dialog>
      </FocusShell>
    )
  }

  const exit = () => {
    if (status === 'upnext') updateToday({ status: 'paused' })
    showToast(t('Saved. Your schedule is kept.', 'Imehifadhiwa. Ratiba yako inabaki.'))
    nav('/today')
  }
  return (
    <FocusShell backTo="/today" backLabel={t('Today', 'Leo')}>
      <PageTitle sub={t('Nothing is lost. Your schedule and progress are kept while you sort this out.', 'Hakuna kilichopotea. Ratiba na maendeleo yako vinabaki wakati unashughulikia hili.')}>
        <span className="inline-flex items-center gap-step-3"><CirclePause className="w-7 h-7 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />{t('Your session is paused', 'Mazoezi yako yamesitishwa')}</span>
      </PageTitle>

      <Card className="flex flex-col gap-step-4">
        <p className="font-body text-body-reading">{t('New or worsening pain is a reason to stop and tell the person who looks after your care. AfyaFlow cannot tell you what the pain means.', 'Maumivu mapya au yanayoongezeka ni sababu ya kusimama na kumwambia anayesimamia huduma yako. AfyaFlow haiwezi kukuambia maumivu hayo yanamaanisha nini.')}</p>
        <Meta>{CLINIC.name} · {pick(lang, CLINIC.hours)}. {t('This inbox is not monitored for emergencies.', 'Kikasha hiki hakifuatiliwi kwa ajili ya dharura.')}</Meta>
        <div className="flex flex-col sm:flex-row gap-step-2">
          <ButtonLink to="/recovery/review" icon={MessageSquareWarning}>{t('Tell your clinician what changed', 'Mwambie mtaalamu wako kilichobadilika')}</ButtonLink>
          <Button variant="secondary" onClick={exit}>{t('Save and exit', 'Hifadhi na utoke')}</Button>
        </div>
      </Card>

      <Notice icon={ShieldAlert} tone="warn">
        <p>{t('Chest pain, trouble breathing, heavy bleeding or fainting needs urgent care, not a message.', 'Maumivu ya kifua, shida ya kupumua, kutoka damu nyingi au kuzimia kunahitaji huduma ya dharura, si ujumbe.')}</p>
        <TextButton onClick={() => { setUrgent(true); if (status === 'upnext') updateToday({ status: 'paused' }) }}>{t('I have one of these signs', 'Nina mojawapo ya dalili hizi')}</TextButton>
      </Notice>
    </FocusShell>
  )
}
