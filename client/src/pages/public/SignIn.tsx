import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { FlaskConical, Mail, Smartphone } from 'lucide-react'
import { loadSession, useStore } from '../../store'
import { auth as authApi, isApiError } from '../../lib/api'
import { useT } from '../../lib/i18n'
import { LanguageSwitch, Toast } from '../../shell/shells'
import { PHOTOS } from '../../lib/photos'
import { Backdrop, Button, Card, Field, focusFirstInvalid, Input, Logo, Meta, Mono, Notice, PageTitle, Segmented, Tabs, TextButton, TextLink } from '../../ui'

type Mode = 'signin' | 'create'
type Method = 'phone' | 'email'
type CodeError = null | 'incomplete' | 'incorrect' | 'expired'
/** 'server': codes are issued and checked by the API. 'local': the API cannot be reached, so the on-device demo codes apply. */
type Backend = 'unknown' | 'server' | 'local'
// Local demo only. Used when the API is unreachable; a reachable server never accepts these.
const DEMO_CODE = '246810'
const EXPIRED_CODE = '000000'

/** W03 · Account access. The number is never echoed in full. */
export default function SignIn() {
  const t = useT(), nav = useNavigate()
  const auth = useStore((s) => s.auth)
  const setAuth = useStore((s) => s.setAuth)
  const showToast = useStore((s) => s.showToast)
  const [mode, setMode] = useState<Mode>('signin')
  const [method, setMethod] = useState<Method>('phone')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [stage, setStage] = useState<'contact' | 'code'>('contact')
  const [code, setCode] = useState('')
  const [contactError, setContactError] = useState(false)
  const [codeError, setCodeError] = useState<CodeError>(null)
  const [resent, setResent] = useState(false)
  const [backend, setBackend] = useState<Backend>('unknown')
  const [devCode, setDevCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const lang = useStore((s) => s.lang)

  // Find out early whether a server is there, so the right notice shows before the first submit.
  useEffect(() => {
    let live = true
    authApi.config().then(() => { if (live) setBackend('server') }).catch((e: unknown) => { if (live) setBackend(isApiError(e) && !e.unreachable ? 'server' : 'local') })
    return () => { live = false }
  }, [])

  const digits = phone.replace(/\D/g, '').replace(/^0/, '')
  const validContact = method === 'phone' ? digits.length === 9 : /^\S+@\S+\.\S+$/.test(email.trim())
  const masked = method === 'phone' ? `+255 ••• ••• •${digits.slice(-2)}` : email.trim().replace(/^(.).*(@.*)$/, '$1•••$2')
  const contact = method === 'phone' ? `+255${digits}` : email.trim()

  /** Asks the server for a code. Resolves to which backend is in use, or null when the request was refused. */
  const requestCode = async (): Promise<Backend | null> => {
    setBusy(true)
    try {
      const r = await authApi.requestCode(method, contact, lang)
      setDevCode(r.devCode ?? null); setBackend('server')
      return 'server'
    } catch (e) {
      if (!isApiError(e) || e.unreachable) { setDevCode(null); setBackend('local'); return 'local' }
      setBackend('server')
      if (e.code === 'invalid_contact' || e.code === 'validation_failed') setContactError(true)
      else if (e.code === 'rate_limited') showToast(t('Too many codes requested. Wait a few minutes and try again.', 'Umeomba namba mara nyingi. Subiri dakika chache kisha ujaribu tena.'), 'error')
      else if (e.code === 'delivery_not_configured') showToast(t('Sign-in codes cannot be sent yet. Try again later.', 'Namba za uthibitisho haziwezi kutumwa kwa sasa. Jaribu tena baadaye.'), 'error')
      else showToast(t('We could not send the code. Try again.', 'Hatukuweza kutuma namba. Jaribu tena.'), 'error')
      return null
    } finally { setBusy(false) }
  }

  const submitContact = async (e: FormEvent) => {
    e.preventDefault()
    if (!validContact) { setContactError(true); focusFirstInvalid(); return }
    setContactError(false)
    if (!(await requestCode())) return
    setCode(''); setCodeError(null); setResent(false); setStage('code')
  }
  const enterLocal = () => {
    if (mode === 'create') {
      setAuth({ signedIn: true, onboarded: false, onboardingStep: 1, contact: masked })
      nav('/setup/1')
    } else {
      setAuth({ signedIn: true, contact: masked })
      nav(auth.onboarded ? '/today' : `/setup/${auth.onboardingStep}`)
    }
  }
  const verify = async (e: FormEvent) => {
    e.preventDefault()
    if (code.length !== 6) { setCodeError('incomplete'); focusFirstInvalid(); return }
    if (backend === 'local') {
      // API unreachable: on-device demo codes, nothing is checked by a server.
      if (code === EXPIRED_CODE) { setCodeError('expired'); return }
      if (code !== DEMO_CODE) { setCodeError('incorrect'); return }
      enterLocal()
      return
    }
    setBusy(true)
    try {
      const r = await authApi.verifyCode(method, contact, code, lang)
      // Load this account's record; the session itself already stands if this fails.
      await loadSession().catch(() => null)
      setAuth({ signedIn: true, onboarded: r.onboarded, onboardingStep: r.onboardingStep, contact: r.contact })
      nav(r.user.role === 'clinician' ? '/clinic' : r.onboarded ? '/today' : `/setup/${r.onboardingStep}`)
    } catch (err) {
      if (!isApiError(err) || err.unreachable) showToast(t('The server could not be reached. Check your connection and try again.', 'Seva haipatikani. Kagua mtandao wako kisha ujaribu tena.'), 'error')
      else if (err.code === 'code_expired') setCodeError('expired')
      else if (err.code === 'too_many_attempts') { setCodeError('expired'); showToast(t('Too many incorrect attempts. Send a new code.', 'Umejaribu mara nyingi bila mafanikio. Tuma namba mpya.'), 'error') }
      else if (err.code === 'rate_limited') showToast(t('Too many attempts. Wait a few minutes and try again.', 'Umejaribu mara nyingi. Subiri dakika chache kisha ujaribu tena.'), 'error')
      else setCodeError('incorrect')
    } finally { setBusy(false) }
  }
  const resend = async () => {
    if (!(await requestCode())) return
    setCode(''); setCodeError(null); setResent(true); showToast(t('A new code is on its way', 'Namba mpya ya uthibitisho inatumwa'))
  }
  const change = () => { setStage('contact'); setCode(''); setCodeError(null) }
  const switchMode = (m: Mode) => { setMode(m); change() }
  const switchMethod = (m: Method) => { setMethod(m); setContactError(false) }

  return (
    <div className="min-h-dvh flex flex-col bg-canvas">
      <header className="h-[64px] md:h-[72px] shrink-0 border-b border-outline-variant bg-surface px-step-4 md:px-step-8 flex items-center justify-between gap-step-3">
        <Logo to="/" />
        <LanguageSwitch compact />
      </header>

      <div className="flex-1 grid grid-cols-1 rail:grid-cols-2">
      <main className="w-full max-w-[480px] mx-auto px-step-4 py-step-6 md:py-step-12 flex flex-col gap-step-5">
        <PageTitle sub={mode === 'signin' ? t('Pick up where you left off.', 'Endelea ulipoishia.') : t('It takes about three minutes to set up your plan.', 'Inachukua takribani dakika tatu kuandaa mpango wako.')}>
          {mode === 'signin' ? t('Welcome back', 'Karibu tena') : t('Create your account', 'Fungua akaunti yako')}
        </PageTitle>

        <Card className="flex flex-col gap-step-5">
          <Tabs label={t('Account access', 'Kuingia kwenye akaunti')} value={mode} onChange={switchMode}
            tabs={[{ id: 'signin', label: t('Sign in', 'Ingia') }, { id: 'create', label: t('Create account', 'Fungua akaunti') }]} />

          {stage === 'contact' ? (
            <form onSubmit={submitContact} noValidate className="flex flex-col gap-step-5">
              <Segmented label={t('Sign-in method', 'Njia ya kuingia')} value={method} onChange={switchMethod}
                options={[{ id: 'phone', label: t('Phone', 'Simu') }, { id: 'email', label: t('Email', 'Barua pepe') }]} />
              {method === 'phone' ? (
                <Field label={t('Mobile number', 'Namba ya simu')} htmlFor="mobile" hint={t('Nine digits after +255. We send a one-time code.', 'Tarakimu tisa baada ya +255. Tutakutumia namba ya uthibitisho.')}
                  error={contactError ? t('Enter the nine digits of your mobile number.', 'Weka tarakimu tisa za namba yako ya simu.') : undefined}>
                  <div className="flex gap-step-2">
                    <span className="h-[48px] px-step-3 shrink-0 inline-flex items-center gap-step-2 rounded-control border border-outline-variant bg-surface-container font-mono text-mono-data tnum text-on-surface" aria-label={t('Tanzania, plus 255', 'Tanzania, jumlisha 255')}>
                      <Smartphone className="w-4 h-4" strokeWidth={1.75} aria-hidden />+255
                    </span>
                    <Input id="mobile" type="tel" inputMode="numeric" autoComplete="tel-national" mono invalid={contactError} value={phone} onChange={(e) => { setPhone(e.target.value); setContactError(false) }} />
                  </div>
                </Field>
              ) : (
                <Field label={t('Email address', 'Anwani ya barua pepe')} htmlFor="email" hint={t('We send a one-time code.', 'Tutakutumia namba ya uthibitisho.')}
                  error={contactError ? t('Enter a valid email address.', 'Weka anwani sahihi ya barua pepe.') : undefined}>
                  <Input id="email" type="email" inputMode="email" autoComplete="email" invalid={contactError} value={email} onChange={(e) => { setEmail(e.target.value); setContactError(false) }} />
                </Field>
              )}
              <Button type="submit" full busy={busy}>{busy ? t('Sending your code…', 'Inatuma namba…') : t('Continue', 'Endelea')}</Button>
            </form>
          ) : (
            <form onSubmit={verify} noValidate className="enter flex flex-col gap-step-5">
              <div className="flex flex-col gap-step-1">
                <h2 className="font-headline text-headline-section-mobile md:text-headline-section">{t('Enter your code', 'Weka namba ya uthibitisho')}</h2>
                <Meta>{t('Six digits, sent to', 'Tarakimu sita, zimetumwa kwa')} <Mono as="span">{masked}</Mono></Meta>
              </div>
              <Field label={t('Six-digit code', 'Namba ya tarakimu sita')} htmlFor="otp" hint={t('You can paste the whole code.', 'Unaweza kubandika namba yote.')}
                error={codeError === 'incomplete' ? t('Enter all six digits of the code.', 'Weka tarakimu zote sita za namba.') : codeError === 'incorrect' ? t('That code is not correct. Check it and try again.', 'Namba hiyo si sahihi. Ikague kisha ujaribu tena.') : codeError === 'expired' ? t('That code has expired. Send a new code to continue.', 'Namba hiyo imeisha muda. Tuma namba mpya ili kuendelea.') : undefined}>
                <Input id="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" mono autoFocus invalid={!!codeError}
                  className="text-center tracking-[0.4em] text-[22px]" value={code}
                  onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setCodeError(null) }} />
              </Field>
              {resent && !codeError && <Notice icon={method === 'phone' ? Smartphone : Mail} role="status">{t('A new code was sent. The earlier code no longer works.', 'Namba mpya imetumwa. Namba ya awali haifanyi kazi tena.')}</Notice>}
              {codeError === 'expired'
                ? <Button full busy={busy} onClick={resend}>{t('Send a new code', 'Tuma namba mpya')}</Button>
                : <Button type="submit" full busy={busy}>{busy ? t('Checking…', 'Inakagua…') : t('Verify', 'Thibitisha')}</Button>}
              <div className="flex flex-wrap justify-between gap-x-step-5">
                {codeError !== 'expired' && <TextButton disabled={busy} onClick={resend} className="disabled:opacity-45">{t('Send a new code', 'Tuma namba mpya')}</TextButton>}
                <TextButton onClick={change}>{method === 'phone' ? t('Change number', 'Badili namba') : t('Change email', 'Badili barua pepe')}</TextButton>
              </div>
            </form>
          )}
        </Card>

        {backend === 'local' && (
          <Notice icon={FlaskConical} tone="teal">
            {t('Offline demo: the server cannot be reached, so nothing is checked or saved to an account.', 'Majaribio bila seva: seva haipatikani, kwa hiyo hakuna kinachothibitishwa wala kuhifadhiwa kwenye akaunti.')}{' '}
            {t('Prototype: use code 246810. 000000 shows the expired state.', 'Toleo la majaribio: tumia namba 246810. 000000 huonyesha hali ya namba iliyoisha muda.')}{' '}
            {t('No message is sent.', 'Hakuna ujumbe unaotumwa.')}
          </Notice>
        )}
        {backend === 'server' && devCode && stage === 'code' && (
          <Notice icon={FlaskConical} tone="teal">
            {t('Development server: your code is', 'Seva ya majaribio: namba yako ni')} <Mono as="span">{devCode}</Mono>. {t('No message is sent.', 'Hakuna ujumbe unaotumwa.')}
          </Notice>
        )}

        <div className="flex flex-col items-start gap-step-1 border-t border-outline-variant pt-step-4">
          <TextLink to="/">{t('Explore without an account', 'Tazama bila akaunti')}</TextLink>
          <Meta>{t('Public education only. Plans and reminders need an account.', 'Elimu ya umma tu. Ratiba na vikumbusho vinahitaji akaunti.')}</Meta>
        </div>
      </main>
      <div className="hidden rail:block relative isolate overflow-hidden bg-primary" aria-hidden>
        <Backdrop src={PHOTOS.dhow} sizes="100vw" className="-z-10" />
        <span className="khanga absolute inset-x-0 bottom-0 h-[10px]" />
      </div>
      </div>
      <Toast />
    </div>
  )
}
