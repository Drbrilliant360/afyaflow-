import { createContext, useContext, type ReactNode } from 'react'
import { pick, useT, type Bi } from '../../../lib/i18n'
import { useStore } from '../../../store'
import { Chip } from '../../../ui'
import type { Tri } from './model'

/** On phones only the active question group renders; from `rail` up every group shows. */
export const GroupCtx = createContext<{ active: number; all: boolean }>({ active: 0, all: true })
export function Group({ i, children }: { i: number; children: ReactNode }) {
  const c = useContext(GroupCtx)
  if (!c.all && c.active !== i) return null
  return <div className="flex flex-col gap-step-6">{children}</div>
}

export function Q({ title, hint, optional, children }: { title: string; hint?: string; optional?: boolean; children: ReactNode }) {
  const t = useT()
  return (
    <fieldset className="flex flex-col gap-step-3 min-w-0">
      <legend className="font-title text-title-row-mobile md:text-title-row text-on-surface">
        {title}{optional && <span className="font-label text-label-meta font-normal text-on-surface-variant"> · {t('Optional', 'Si lazima')}</span>}
      </legend>
      {hint && <p className="font-label text-label-meta text-on-surface-variant max-w-[60ch]">{hint}</p>}
      {children}
    </fieldset>
  )
}

export type Opt = { id: string; label: Bi }
export const opts = (...pairs: [string, string][]): Opt[] => pairs.map(([en, sw]) => ({ id: en, label: { en, sw } }))

export function Choice({ options, value, onChange }: { options: Opt[]; value: string; onChange: (id: string) => void }) {
  const lang = useStore((s) => s.lang)
  return (
    <div className="flex flex-wrap gap-step-2">
      {options.map((o) => <Chip key={o.id} selected={value === o.id} onClick={() => onChange(o.id)}>{pick(lang, o.label)}</Chip>)}
    </div>
  )
}
export function Multi({ options, value, onChange }: { options: Opt[]; value: string[]; onChange: (v: string[]) => void }) {
  const lang = useStore((s) => s.lang)
  return (
    <div className="flex flex-wrap gap-step-2">
      {options.map((o) => <Chip key={o.id} selected={value.includes(o.id)} onClick={() => onChange(value.includes(o.id) ? value.filter((x) => x !== o.id) : [...value, o.id])}>{pick(lang, o.label)}</Chip>)}
    </div>
  )
}
export function YesNoUnsure({ label, value, onChange }: { label: string; value: Tri | null; onChange: (v: Tri) => void }) {
  const t = useT()
  const options: [Tri, string][] = [['yes', t('Yes', 'Ndiyo')], ['no', t('No', 'Hapana')], ['unsure', t('Unsure', 'Sina uhakika')]]
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-step-2">
      {options.map(([id, text]) => <Chip key={id} selected={value === id} onClick={() => onChange(id)}>{text}</Chip>)}
    </div>
  )
}
