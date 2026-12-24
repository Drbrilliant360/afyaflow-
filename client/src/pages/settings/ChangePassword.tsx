import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, CircleAlert, KeyRound } from 'lucide-react'
import { useStore } from '../../store'
import { auth as authApi, isApiError } from '../../lib/api'
import { useT } from '../../lib/i18n'
import { Button, focusFirstInvalid, Meta, Notice } from '../../ui'
import { PasswordField, PasswordRule, passwordIssue, passwordLength, PASSWORD_MIN, usePasswordText } from '../../ui/password'

type Refusal = null | { kind: 'wrong' | 'weak' | 'unreachable' | 'failed' } | { kind: 'rate'; minutes: number }

/**
 * Settings → Account → Password. The password belongs to the account on the server,
 * so without a server session there is nothing to change and the form is not offered.
 */
export function ChangePassword() {
  const t = useT(), text = usePasswordText()
  const sessionUser = useStore((s) => s.sessionUser)
  const showToast = useStore((s) => s.showToast)
  const [open, setOpen] = useState(false)
  /** False for an account made before passwords existed: it sets a first one and has no current one to give. Null: not known yet. */
  const [hasPassword, setHasPassword] = useState<boolean | null>(null)
  /** An account that used to sign in by email: no number, so nothing a password could go with. */
  const [noNumber, setNoNumber] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [tried, setTried] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>(null)
  const [busy, setBusy] = useState(false)
  /** How many other sessions the last change ended; null until a change succeeds. */
  const [ended, setEnded] = useState<number | null>(null)
  const opener = useRef<HTMLButtonElement>(null)

  const hasAccount = !!sessionUser && !sessionUser.demo
  const accountId = sessionUser?.id
  useEffect(() => {
    if (!hasAccount) return
    let live = true
    authApi.me().then((me) => { if (live) { setHasPassword(me.hasPassword); setNoNumber(!me.contact) } }).catch(() => { /* the server has the last word when the form is sent */ })
    return () => { live = false }
  }, [hasAccount, accountId])
  const canChange = hasAccount && !noNumber

  const needsCurrent = hasPassword !== false
  const issue = passwordIssue(next)
  const same = needsCurrent && current.length > 0 && next === current
  const currentError = needsCurrent && tried && !current ? t('Enter your current password.', 'Weka nenosiri lako la sasa.')
    : refusal?.kind === 'wrong' ? t('The current password is not correct.', 'Nenosiri la sasa si sahihi.') : undefined
  const nextError = tried && issue ? text[issue]
    : tried && same ? t('Choose a password different from the current one.', 'Chagua nenosiri tofauti na la sasa.')
    : refusal?.kind === 'weak' ? text.weak : undefined
  const confirmError = tried && confirm !== next ? text.mismatch : undefined

  const reset = () => { setCurrent(''); setNext(''); setConfirm(''); setTried(false); setRefusal(null) }
  const close = () => { reset(); setOpen(false); requestAnimationFrame(() => opener.current?.focus()) }
  const edited = () => { if (refusal) setRefusal(null) }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setTried(true)
    setRefusal(null)
    if ((needsCurrent && !current) || issue || same || confirm !== next) { focusFirstInvalid(); return }
    setBusy(true)
    try {
      const r = await authApi.changePassword(needsCurrent ? current : undefined, next)
      setHasPassword(true)
      setEnded(r.otherSessionsEnded)
      showToast(t('Password changed', 'Nenosiri limebadilishwa'))
      close()
    } catch (err) {
      if (!isApiError(err) || err.unreachable) setRefusal({ kind: 'unreachable' })
      else if (err.unauthenticated) {
        // The session ended on the server (signed out elsewhere, or expired): this device is on local data now.
        useStore.getState().clearSession()
        showToast(t('Your sign-in has ended. Sign in again to change your password.', 'Muda wako wa kuingia umeisha. Ingia tena ili ubadili nenosiri.'), 'error')
      }
      else if (err.code === 'wrong_password') { setRefusal({ kind: 'wrong' }); focusFirstInvalid() }
      else if (err.code === 'weak_password') { setRefusal({ kind: 'weak' }); focusFirstInvalid() }
      else if (err.code === 'rate_limited') setRefusal({ kind: 'rate', minutes: Math.max(1, Math.ceil((err.retryAfterSeconds ?? 15 * 60) / 60)) })
      else if (err.code === 'no_password') { setNoNumber(true); reset(); setOpen(false) }
      // The account turned out to have a password after all: ask for it.
      else if (err.code === 'validation_failed' && !needsCurrent) { setHasPassword(true); setRefusal({ kind: 'failed' }) }
      else setRefusal({ kind: 'failed' })
    } finally { setBusy(false) }
  }

  const status = !sessionUser ? t('Sign in to an AfyaFlow account to change your password. This device is using demo data only.', 'Ingia kwenye akaunti ya AfyaFlow ili ubadili nenosiri. Kifaa hiki kinatumia data ya majaribio tu.')
    : sessionUser.demo ? t('The demo accounts have no password.', 'Akaunti za majaribio hazina nenosiri.')
    : noNumber ? t('This account has no mobile number, so it cannot have a password. Contact AfyaFlow support to add one.', 'Akaunti hii haina namba ya simu, kwa hiyo haiwezi kuwa na nenosiri. Wasiliana na huduma ya AfyaFlow ili iongezwe.')
    : hasPassword === false ? t('This account has no password yet. Set one now: after you sign out, a password is the only way back in.', 'Akaunti hii bado haina nenosiri. Weka sasa: ukishaondoka, nenosiri ndiyo njia pekee ya kuingia tena.')
    : t('You sign in with your mobile number and this password.', 'Unaingia kwa namba yako ya simu na nenosiri hili.')
  const title = hasPassword === false ? t('Set a password', 'Weka nenosiri') : t('Change password', 'Badili nenosiri')

  return (
    <div className="border-t border-outline-variant pt-step-3 mt-step-1 flex flex-col gap-step-3">
      <div className="flex flex-wrap items-center justify-between gap-x-step-4 gap-y-step-2">
        <div className="min-w-0 flex-1 basis-[220px]">
          <h3 className="font-label text-label-control text-on-surface">{t('Password', 'Nenosiri')}</h3>
          <Meta>{status}</Meta>
        </div>
        {canChange && !open && <Button ref={opener} variant="secondary" size="sm" icon={KeyRound} className="shrink-0" onClick={() => { setEnded(null); setOpen(true) }}>{title}</Button>}
      </div>

      {canChange && !open && ended !== null && (
        <Notice icon={Check} tone="teal" role="status">
          {t('Your password was changed.', 'Nenosiri lako limebadilishwa.')}{' '}
          {ended > 0 ? t('Your other devices were signed out.', 'Vifaa vyako vingine vimeondolewa kwenye akaunti.') : t('This device stays signed in.', 'Kifaa hiki kinabaki kimeingia.')}
        </Notice>
      )}

      {canChange && open && (
        <form onSubmit={submit} noValidate aria-label={title} className="flex flex-col gap-step-4">
          {needsCurrent && (
            <PasswordField id="current-password" name="current-password" label={t('Current password', 'Nenosiri la sasa')} value={current} onChange={(v) => { setCurrent(v); edited() }}
              autoComplete="current-password" error={currentError} autoFocus
              showLabel={t('Show current password', 'Onyesha nenosiri la sasa')} hideLabel={t('Hide current password', 'Ficha nenosiri la sasa')} />
          )}
          <PasswordField id="new-password" name="new-password" label={t('New password', 'Nenosiri jipya')} value={next} onChange={(v) => { setNext(v); edited() }}
            autoComplete="new-password" error={nextError} autoFocus={!needsCurrent}
            showLabel={t('Show new password', 'Onyesha nenosiri jipya')} hideLabel={t('Hide new password', 'Ficha nenosiri jipya')}
            rule={<PasswordRule met={passwordLength(next) >= PASSWORD_MIN}>{text.rule}</PasswordRule>} />
          <PasswordField id="confirm-new-password" name="confirm-new-password" label={t('Confirm new password', 'Thibitisha nenosiri jipya')} value={confirm} onChange={(v) => { setConfirm(v); edited() }}
            autoComplete="new-password" error={confirmError}
            showLabel={t('Show confirmation', 'Onyesha uthibitisho')} hideLabel={t('Hide confirmation', 'Ficha uthibitisho')}
            rule={<PasswordRule met={confirm.length > 0 && confirm === next}>{text.match}</PasswordRule>} />

          {refusal?.kind === 'rate' && <Notice icon={CircleAlert} tone="warn" role="alert">{t(`Too many attempts. Wait about ${refusal.minutes} min and try again.`, `Umejaribu mara nyingi. Subiri takribani dakika ${refusal.minutes} kisha ujaribu tena.`)}</Notice>}
          {refusal?.kind === 'unreachable' && <Notice icon={CircleAlert} tone="warn" role="alert">{t('The server could not be reached. Your password was not changed.', 'Seva haipatikani. Nenosiri lako halijabadilishwa.')}</Notice>}
          {refusal?.kind === 'failed' && <Notice icon={CircleAlert} tone="warn" role="alert">{t('Your password was not changed. Check the fields and try again.', 'Nenosiri lako halijabadilishwa. Kagua sehemu zote kisha ujaribu tena.')}</Notice>}

          <Meta>{t('Saving signs out every other device that is signed in to this account.', 'Ukihifadhi, vifaa vingine vyote vilivyoingia kwenye akaunti hii vitaondolewa.')}</Meta>
          <div className="flex flex-col sm:flex-row gap-step-2">
            <Button type="submit" busy={busy}>{busy ? t('Saving…', 'Inahifadhi…') : hasPassword === false ? t('Set password', 'Weka nenosiri') : t('Change password', 'Badili nenosiri')}</Button>
            <Button variant="secondary" onClick={close}>{t('Cancel', 'Ghairi')}</Button>
          </div>
        </form>
      )}
    </div>
  )
}
