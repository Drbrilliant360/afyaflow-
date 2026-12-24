import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { CircleAlert, FlaskConical, Hourglass, Smartphone } from 'lucide-react'
import { loadSession, useStore } from '../../store'
import { auth as authApi, isApiError } from '../../lib/api'
import { useT } from '../../lib/i18n'
import { LanguageSwitch, Toast } from '../../shell/shells'
import { PHOTOS } from '../../lib/photos'
import { Backdrop, Button, Card, Field, focusFirstInvalid, Input, Logo, Meta, Notice, PageTitle, Tabs, TextButton, TextLink } from '../../ui'
import { PasswordField, PasswordRule, passwordIssue, passwordLength, PASSWORD_MIN, usePasswordText } from '../../ui/password'

type Mode = 'signin' | 'create'
/** 'server': the API checks the number and password. 'local': the API cannot be reached, so only the on-device demo can open. */
type Backend = 'unknown' | 'server' | 'local'
/** What the server said about the last attempt. */
type Refusal =
  | null
  | { kind: 'credentials' | 'taken' | 'phone' | 'weak' | 'failed' }
  | { kind: 'rate'; minutes: number }
  /** Sign-in for one number is paused until a time, whatever password is typed. `minutes` is the wait when the answer came. */
  | { kind: 'locked'; digits: string; until: number; minutes: number }

/** The nine national digits of a Tanzanian mobile number, however it was typed: 0712…, 712… or +255 712… */
function nationalDigits(raw: string): string {
  const d = raw.replace(/\D/g, '')
  if (d.length === 12 && d.startsWith('255')) return d.slice(3)
  return d.replace(/^0/, '')
}
const toMinutes = (seconds: number) => Math.max(1, Math.ceil(seconds / 60))

/** W03 · Account access: a mobile number and a password. The number is never echoed in full. */
export default function SignIn() {
  const t = useT(), nav = useNavigate(), text = usePasswordText()
  const auth = useStore((s) => s.auth)
  const setAuth = useStore((s) => s.setAuth)
  const showToast = useStore((s) => s.showToast)
  const lang = useStore((s) => s.lang)
  const [mode, setMode] = useState<Mode>('signin')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  /** Field errors stay quiet until the first submit, then follow the typing. */
  const [tried, setTried] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>(null)
  const [backend, setBackend] = useState<Backend>('unknown')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  // Find out early whether a server is there, so the right notice shows before the first submit.
  useEffect(() => {
    let live = true
    authApi.config().then(() => { if (live) setBackend('server') }).catch((e: unknown) => { if (live) setBackend(isApiError(e) && !e.unreachable ? 'server' : 'local') })
    return () => { live = false }
  }, [])

  // While a number is locked, count the wait down and let go of the lock when it has run out.
  useEffect(() => {
    if (refusal?.kind !== 'locked') return
    const until = refusal.until
    const id = setInterval(() => {
      if (Date.now() >= until) setRefusal((r) => (r?.kind === 'locked' && r.until === until ? null : r))
      else setNow(Date.now())
    }, 5000)
    return () => clearInterval(id)
  }, [refusal])

  const digits = nationalDigits(phone)
  const phoneOk = /^[67]\d{8}$/.test(digits)
  const issue = mode === 'create' ? passwordIssue(password, digits) : null
  const locked = refusal?.kind === 'locked' && refusal.digits === digits && refusal.until > now ? refusal : null
  const minutesLeft = locked ? toMinutes((locked.until - now) / 1000) : 0

  const phoneError = (tried && !phoneOk) || refusal?.kind === 'phone' ? t('Enter the nine digits of your mobile number. It starts with 6 or 7.', 'Weka tarakimu tisa za namba yako ya simu. Inaanza na 6 au 7.') : undefined
  const passwordError = mode === 'signin'
    ? tried && !password ? t('Enter your password.', 'Weka nenosiri lako.') : undefined
    : tried && issue ? text[issue] : refusal?.kind === 'weak' ? text.weak : undefined
  const confirmError = mode === 'create' && tried && confirm !== password ? text.mismatch : undefined

  /** A lock belongs to its number and outlives edits; every other answer is about what was just sent. */
  const edited = () => { if (refusal && refusal.kind !== 'locked') setRefusal(null) }
  const switchMode = (m: Mode) => { setMode(m); setConfirm(''); setTried(false); edited() }

  const enterLocal = () => {
    const masked = `+255 ••• ••• •${digits.slice(-2)}`
    if (mode === 'create') {
      setAuth({ signedIn: true, onboarded: false, onboardingStep: 1, contact: masked })
      nav('/setup/1')
    } else {
      setAuth({ signedIn: true, contact: masked })
      nav(auth.onboarded ? '/today' : `/setup/${auth.onboardingStep}`)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setTried(true)
    // The last answer goes away while the new one is fetched, so the same answer twice is announced twice.
    setRefusal(null)
    if (!phoneOk || (mode === 'signin' ? !password : !!issue || confirm !== password)) { focusFirstInvalid(); return }
    setBusy(true)
    try {
      const r = mode === 'create' ? await authApi.register(`+255${digits}`, password, lang) : await authApi.login(`+255${digits}`, password)
      setBackend('server')
      // Load this account's record; the session itself already stands if this fails.
      await loadSession().catch(() => null)
      setAuth({ signedIn: true, onboarded: r.onboarded, onboardingStep: r.onboardingStep, contact: r.contact })
      nav(r.user.role === 'clinician' ? '/clinic' : r.onboarded ? '/today' : `/setup/${r.onboardingStep}`)
    } catch (err) {
      if (!isApiError(err) || err.unreachable) {
        // No server. The first time, say so and leave the choice to the person; once the notice is showing, the button opens the on-device demo.
        if (backend === 'local') { enterLocal(); return }
        setBackend('local')
        showToast(t('The server could not be reached. Nothing was checked.', 'Seva haipatikani. Hakuna kilichothibitishwa.'), 'error')
        return
      }
      setBackend('server')
      const wait = err.retryAfterSeconds
      if (err.code === 'invalid_credentials') { setRefusal({ kind: 'credentials' }); document.getElementById('password')?.focus() }
      else if (err.code === 'too_many_attempts') { setNow(Date.now()); setRefusal({ kind: 'locked', digits, until: Date.now() + (wait ?? 15 * 60) * 1000, minutes: toMinutes(wait ?? 15 * 60) }) }
      else if (err.code === 'rate_limited') setRefusal({ kind: 'rate', minutes: toMinutes(wait ?? 10 * 60) })
      else if (err.code === 'phone_taken') setRefusal({ kind: 'taken' })
      else if (err.code === 'weak_password') { setRefusal({ kind: 'weak' }); focusFirstInvalid() }
      else if (err.code === 'invalid_phone') { setRefusal({ kind: 'phone' }); focusFirstInvalid() }
      else setRefusal({ kind: 'failed' })
    } finally { setBusy(false) }
  }

  const action = backend === 'local' ? t('Open the offline demo', 'Fungua majaribio bila seva')
    : mode === 'signin' ? (busy ? t('Signing in…', 'Inaingia…') : t('Sign in', 'Ingia'))
    : busy ? t('Creating your account…', 'Inafungua akaunti yako…') : t('Create account', 'Fungua akaunti')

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

          <form onSubmit={submit} noValidate className="flex flex-col gap-step-5">
            <Field label={t('Mobile number', 'Namba ya simu')} htmlFor="mobile" hint={t('Nine digits after +255.', 'Tarakimu tisa baada ya +255.')} error={phoneError}>
              <div className="flex gap-step-2">
                <span className="h-[48px] px-step-3 shrink-0 inline-flex items-center gap-step-2 rounded-control border border-outline-variant bg-surface-container font-mono text-mono-data tnum text-on-surface" aria-label={t('Tanzania, plus 255', 'Tanzania, jumlisha 255')}>
                  <Smartphone className="w-4 h-4" strokeWidth={1.75} aria-hidden />+255
                </span>
                <Input id="mobile" name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" mono className="min-w-0" value={phone} onChange={(e) => { setPhone(e.target.value); edited() }} />
              </div>
            </Field>

            <PasswordField id="password" name="password" label={t('Password', 'Nenosiri')} value={password} onChange={(v) => { setPassword(v); edited() }}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} error={passwordError}
              showLabel={t('Show password', 'Onyesha nenosiri')} hideLabel={t('Hide password', 'Ficha nenosiri')}
              rule={mode === 'create' ? <PasswordRule met={passwordLength(password) >= PASSWORD_MIN}>{text.rule}</PasswordRule> : undefined} />

            {mode === 'create' && (
              <PasswordField id="confirm-password" name="confirm-password" label={t('Confirm password', 'Thibitisha nenosiri')} value={confirm} onChange={(v) => { setConfirm(v); edited() }}
                autoComplete="new-password" error={confirmError}
                showLabel={t('Show confirmation', 'Onyesha uthibitisho')} hideLabel={t('Hide confirmation', 'Ficha uthibitisho')}
                rule={<PasswordRule met={confirm.length > 0 && confirm === password}>{text.match}</PasswordRule>} />
            )}

            {refusal?.kind === 'credentials' && (
              <Notice icon={CircleAlert} tone="warn" role="alert">{t('The number or password is not correct. Check both and try again.', 'Namba au nenosiri si sahihi. Kagua vyote viwili kisha ujaribu tena.')}</Notice>
            )}
            {locked && (
              <Notice icon={Hourglass} tone="warn">
                {/* Only the first line is announced: the countdown under it changes quietly. */}
                <p role="alert">{t(`Too many incorrect attempts. Sign-in for this number is paused for about ${locked.minutes} min, even with the right password.`, `Umejaribu mara nyingi bila mafanikio. Kuingia kwa namba hii kumesitishwa kwa takribani dakika ${locked.minutes}, hata kwa nenosiri sahihi.`)}</p>
                {minutesLeft < locked.minutes && <p>{t(`About ${minutesLeft} min left.`, `Zimebaki takribani dakika ${minutesLeft}.`)}</p>}
              </Notice>
            )}
            {refusal?.kind === 'rate' && (
              <Notice icon={Hourglass} tone="warn" role="alert">{t(`Too many attempts. Wait about ${refusal.minutes} min and try again.`, `Umejaribu mara nyingi. Subiri takribani dakika ${refusal.minutes} kisha ujaribu tena.`)}</Notice>
            )}
            {refusal?.kind === 'taken' && (
              <Notice icon={CircleAlert} tone="warn" role="alert">
                <p>{t('An account already uses this number.', 'Tayari kuna akaunti inayotumia namba hii.')}</p>
                <TextButton onClick={() => switchMode('signin')} className="!text-warn">{t('Sign in instead', 'Ingia badala yake')}</TextButton>
              </Notice>
            )}
            {refusal?.kind === 'failed' && (
              <Notice icon={CircleAlert} tone="warn" role="alert">{t('That did not work, and nothing was changed. Check the number and password, then try again.', 'Haikufanikiwa, na hakuna kilichobadilishwa. Kagua namba na nenosiri kisha ujaribu tena.')}</Notice>
            )}

            <Button type="submit" full busy={busy}>{action}</Button>
          </form>
        </Card>

        {backend === 'local' && (
          <Notice icon={FlaskConical} tone="teal" role="status">
            {t('Offline demo: the server cannot be reached, so nothing is checked or saved to an account.', 'Majaribio bila seva: seva haipatikani, kwa hiyo hakuna kinachothibitishwa wala kuhifadhiwa kwenye akaunti.')}{' '}
            {t('Any number and password open the prototype on this device. The password is not kept.', 'Namba na nenosiri lolote hufungua toleo la majaribio kwenye kifaa hiki. Nenosiri halihifadhiwi.')}
          </Notice>
        )}

        <Meta>
          {mode === 'signin'
            ? t('Forgot your password? Contact AfyaFlow support to reset it. It cannot be reset from this screen.', 'Umesahau nenosiri? Wasiliana na huduma ya AfyaFlow ili libadilishwe. Haliwezi kubadilishwa kutoka kwenye skrini hii.')
            : t('Choose a password you will remember. If you forget it, only AfyaFlow support can reset it.', 'Chagua nenosiri utakalolikumbuka. Ukilisahau, ni huduma ya AfyaFlow pekee inayoweza kulibadilisha.')}
        </Meta>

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
