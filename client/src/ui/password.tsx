/**
 * Password fields, shared by sign-in and Settings so both ask for the same thing:
 * an input with a show/hide button, the quiet rule line under it, and the checks
 * this device can make before the server has the last word.
 */
import { useState, type ReactNode } from 'react'
import { Check, Circle, Eye, EyeOff } from 'lucide-react'
import { useT } from '../lib/i18n'
import { Field, IconButton, Input } from './index'

export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128
/** Length in characters as a person counts them, which is how the server counts. */
export const passwordLength = (password: string) => [...password].length

export type PasswordIssue = 'short' | 'long' | 'phone'
/**
 * What the server would refuse, as far as this device can tell. `nationalDigits` is the
 * number being registered, without country code. The short list of too-common passwords
 * lives on the server only.
 */
export function passwordIssue(password: string, nationalDigits = ''): PasswordIssue | null {
  const length = passwordLength(password)
  if (length < PASSWORD_MIN) return 'short'
  if (length > PASSWORD_MAX) return 'long'
  const typed = password.replace(/[\s().+-]/g, '')
  if (nationalDigits && /^\d+$/.test(typed) && [nationalDigits, `0${nationalDigits}`, `255${nationalDigits}`].includes(typed)) return 'phone'
  return null
}

/** The words both screens use about passwords. */
export function usePasswordText() {
  const t = useT()
  return {
    rule: t('8 or more characters', 'Herufi 8 au zaidi'),
    match: t('Both passwords are the same', 'Manenosiri yote mawili yanafanana'),
    short: t('Use 8 or more characters.', 'Tumia herufi 8 au zaidi.'),
    long: t('Use 128 characters or fewer.', 'Tumia herufi 128 au pungufu.'),
    phone: t('Do not use your phone number as your password.', 'Usitumie namba yako ya simu kama nenosiri.'),
    /** The server refused it and this device cannot tell why more exactly (usually: too common). */
    weak: t('That password is too easy to guess. Choose another one.', 'Nenosiri hilo ni rahisi kukisia. Chagua jingine.'),
    mismatch: t('The two passwords are not the same.', 'Manenosiri hayo mawili hayafanani.'),
    met: t('Done.', 'Imetimizwa.'),
    unmet: t('Not yet.', 'Bado.'),
  }
}

/** One requirement, ticked off as it is met. Never red: it informs while typing, the field error speaks after a submit. */
export function PasswordRule({ met, children }: { met: boolean; children: ReactNode }) {
  const text = usePasswordText()
  return (
    <p className="flex items-start gap-step-1 font-label text-label-meta text-on-surface-variant">
      {met ? <Check className="w-4 h-4 shrink-0 mt-[2px] text-primary" strokeWidth={2} aria-hidden /> : <Circle className="w-4 h-4 shrink-0 mt-[2px]" strokeWidth={1.75} aria-hidden />}
      <span>{children} <span className="sr-only">{met ? text.met : text.unmet}</span></span>
    </p>
  )
}

interface PasswordFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  /** `current-password` to prove who you are, `new-password` when choosing one, so password managers do the right thing. */
  autoComplete: 'current-password' | 'new-password'
  /** Names for the show/hide button, e.g. "Show password" and "Hide password". */
  showLabel: string
  hideLabel: string
  error?: string
  /** Shown under the input until there is an error, and read with the input. */
  rule?: ReactNode
  name?: string
  /** Only for a field that appears because the person asked for it (an opened form), never on page load. */
  autoFocus?: boolean
}

/** A password input with its own show/hide button. Hidden again whenever the field is remounted. */
export function PasswordField({ id, label, value, onChange, autoComplete, showLabel, hideLabel, error, rule, name, autoFocus }: PasswordFieldProps) {
  const [shown, setShown] = useState(false)
  return (
    <Field label={label} htmlFor={id} error={error}>
      <div className="flex gap-step-2">
        {/* Shown as text it is still a secret: no capitals, corrections or spell-check sent anywhere. */}
        <Input id={id} name={name} type={shown ? 'text' : 'password'} autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus={autoFocus}
          className="min-w-0" value={value} onChange={(e) => onChange(e.target.value)} {...(rule && !error ? { 'aria-describedby': `${id}-rule` } : {})} />
        <IconButton icon={shown ? EyeOff : Eye} label={shown ? hideLabel : showLabel} aria-controls={id} onClick={() => setShown((s) => !s)} className="!w-[48px] !h-[48px]" />
      </div>
      {rule && !error && <div id={`${id}-rule`}>{rule}</div>}
    </Field>
  )
}
