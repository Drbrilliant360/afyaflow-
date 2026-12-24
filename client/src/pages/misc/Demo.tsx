import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, HeartHandshake, Stethoscope, UserRound, type LucideIcon } from 'lucide-react'
import { loadSession, useStore, type Account, type State } from '../../store'
import { auth as authApi } from '../../lib/api'
import { useT } from '../../lib/i18n'
import { LanguageSwitch, Toast } from '../../shell/shells'
import { Button, Card, Dialog, Emblem, Meta, Notice, PageTitle, Pill, RowTitle, SectionTitle, Spinner, Switch, TextLink } from '../../ui'
import { useAskHistory } from '../ask/responder'

interface Entry { account: Account; role: State['role']; to: string; icon: LucideIcon; title: string; body: string }

/** Prototype entry, outside the member UI. The only place where the record or role is switched. */
export default function Demo() {
  const t = useT(), nav = useNavigate()
  const account = useStore((s) => s.account)
  const role = useStore((s) => s.role)
  const online = useStore((s) => s.online)
  const urgent = useStore((s) => s.urgent)
  const setAccount = useStore((s) => s.setAccount)
  const setOnline = useStore((s) => s.setOnline)
  const resetDemo = useStore((s) => s.resetDemo)
  const showToast = useStore((s) => s.showToast)
  const resetAsk = useAskHistory((s) => s.reset)
  const [confirm, setConfirm] = useState(false)
  const [opening, setOpening] = useState<string | null>(null)

  const entries: Entry[] = [
    { account: 'asha', role: 'member', to: '/today', icon: UserRound, title: t('Asha M. · member', 'Asha M. · mwanachama'), body: t('Everyday movement and meals. No clinic linked.', 'Mazoezi na milo ya kila siku. Hakuna kliniki iliyounganishwa.') },
    { account: 'neema', role: 'member', to: '/recovery', icon: HeartHandshake, title: t('Neema K. · recovery member', 'Neema K. · mwanachama wa urejeshaji'), body: t('Follows a plan assigned by a physiotherapist. A separate record.', 'Anafuata mpango aliopangiwa na mtaalamu wa fiziotherapia. Rekodi tofauti.') },
    { account: 'neema', role: 'clinician', to: '/clinic', icon: Stethoscope, title: t('Demo clinic · physiotherapist', 'Demo clinic · mtaalamu wa fiziotherapia'), body: t('Separate authorised workspace: review queue, patient record, programme editor.', 'Eneo tofauti la walioidhinishwa: foleni ya mapitio, rekodi ya mgonjwa, kihariri cha programu.') },
  ]
  /**
   * With a server in DEMO_MODE this signs in as the fictional account, so the
   * record comes from the database and changes are saved there. Otherwise
   * (no server, or demo sign-in switched off) it opens the on-device demo record
   * and drops any server session on this device, so demo edits are never
   * written to a real account.
   */
  const enter = async (e: Entry) => {
    if (opening) return
    setOpening(e.title)
    try {
      await authApi.demo(e.role === 'clinician' ? 'clinician' : e.account)
      await loadSession()
    } catch {
      useStore.getState().clearSession()
    }
    setAccount(e.account, e.role)
    nav(e.to)
  }
  const reset = () => { resetDemo(); resetAsk(); setConfirm(false); showToast(t('Demo data reset', 'Data ya majaribio imerejeshwa')) }

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-outline-variant">
        <div className="max-w-[760px] mx-auto h-[64px] px-step-4 md:px-step-8 flex items-center justify-between gap-step-3">
          <span className="flex items-center gap-step-2"><Emblem size={34} /><img src="/wordmark.png" alt="AfyaFlow" height={20} width={85} className="select-none" draggable={false} /></span>
          <LanguageSwitch compact />
        </div>
      </header>
      <main className="max-w-[760px] mx-auto px-step-4 md:px-step-8 py-step-6 md:py-step-12 flex flex-col gap-step-6 md:gap-step-8">
        <PageTitle sub={t('This is a prototype. Asha M., Neema K. and Demo clinic are fictional, prices are illustrative, and nothing here is medical advice or a real clinical service.', 'Hili ni toleo la majaribio. Asha M., Neema K. na Demo clinic ni wa kubuni, bei ni za mfano, na hakuna chochote hapa ambacho ni ushauri wa kitabibu au huduma halisi ya kliniki.')}>
          {t('Prototype demo entry', 'Lango la majaribio')}
        </PageTitle>

        <section aria-labelledby="enter-as" className="flex flex-col gap-step-3">
          <SectionTitle id="enter-as">{t('Open the prototype as', 'Fungua toleo la majaribio kama')}</SectionTitle>
          <ul className="flex flex-col gap-step-3">
            {entries.map((e) => {
              const current = account === e.account && role === e.role
              return (
                <li key={e.title}>
                  <button type="button" aria-busy={opening === e.title || undefined} onClick={() => { void enter(e) }} className="pressable w-full text-left bg-surface border border-outline-variant rounded-panel p-step-4 md:p-step-5 flex items-center gap-step-4 hover:bg-surface-container">
                    {opening === e.title ? <Spinner className="!w-6 !h-6 text-primary" /> : <e.icon className="w-6 h-6 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />}
                    <span className="flex-1 min-w-0 flex flex-col gap-step-1">
                      <span className="flex flex-wrap items-center gap-step-2"><RowTitle as="span">{e.title}</RowTitle>{current && <Pill tone="teal">{t('Open now', 'Imefunguliwa sasa')}</Pill>}</span>
                      <span className="font-body text-label-meta md:text-body-reading text-on-surface-variant">{e.body}</span>
                    </span>
                    <ChevronRight className="w-5 h-5 shrink-0 text-on-surface-variant" strokeWidth={1.75} aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
          <Meta>{t('The two member records never merge. Roles switch only from this page.', 'Rekodi mbili za wanachama haziunganishwi kamwe. Majukumu hubadilishwa kutoka ukurasa huu tu.')}</Meta>
        </section>

        <Card className="flex flex-col gap-step-2">
          <RowTitle as="h2">{t('Prototype controls', 'Vidhibiti vya majaribio')}</RowTitle>
          <Switch checked={!online} onChange={(v) => setOnline(!v)} label={t('Simulate offline', 'Iga hali ya bila mtandao')} description={t('Clinic messages queue and show as not sent until you switch back.', 'Ujumbe wa kliniki unasubiri na kuonyeshwa haujatumwa hadi urudishe mtandao.')} />
          {urgent && <Notice tone="urgent" role="status">{t('A warning sign is active on this device. Ordinary recommendations stay hidden until it is cleared on the help screen.', 'Dalili ya hatari ipo kwenye kifaa hiki. Mapendekezo ya kawaida yanafichwa hadi iondolewe kwenye ukurasa wa msaada.')} <TextLink to="/recovery/help" className="!text-on-ink !min-h-0">{t('Open help', 'Fungua msaada')}</TextLink></Notice>}
          <div className="border-t border-outline-variant pt-step-3 flex flex-col sm:flex-row sm:items-center justify-between gap-step-2">
            <Meta>{t('Returns every record on this device to its starting state.', 'Hurejesha kila rekodi kwenye kifaa hiki katika hali ya mwanzo.')}</Meta>
            <Button variant="secondary" size="sm" className="shrink-0" onClick={() => setConfirm(true)}>{t('Reset demo data', 'Rejesha data ya majaribio')}</Button>
          </div>
        </Card>

        <nav aria-label={t('Other pages', 'Kurasa nyingine')} className="flex flex-wrap gap-x-step-6">
          <TextLink to="/">{t('Public website', 'Tovuti ya umma')}</TextLink>
          <TextLink to="/components">{t('Component reference', 'Marejeo ya vipengele')}</TextLink>
        </nav>
      </main>

      <Dialog open={confirm} onClose={() => setConfirm(false)} title={t('Reset demo data?', 'Rejesha data ya majaribio?')}
        footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{t('Cancel', 'Ghairi')}</Button><Button variant="danger" onClick={reset}>{t('Reset demo data', 'Rejesha data ya majaribio')}</Button></>}>
        <p className="font-body text-body-reading">{t('Sessions, shopping lists, conversations, review requests and plan versions saved on this device will be cleared. Your language stays as it is.', 'Mazoezi, orodha za manunuzi, mazungumzo, maombi ya mapitio na matoleo ya mpango yaliyohifadhiwa kwenye kifaa hiki yatafutwa. Lugha yako inabaki ilivyo.')}</p>
      </Dialog>
      <Toast />
    </div>
  )
}
