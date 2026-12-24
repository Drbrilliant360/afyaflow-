/**
 * AfyaFlow UI kit. Every screen composes these; do not restyle one-off copies.
 * Motion rules (Emil Kowalski): press feedback via .pressable (scale .97, 140ms ease-out),
 * transitions on named properties only, nothing animates on keyboard-driven or
 * high-frequency actions (tabs, chips, nav), panels use interruptible transitions.
 * Entrances, scroll reveals and shared photos: see motion.tsx.
 */
import { createContext, forwardRef, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import clsx, { type ClassValue } from 'clsx'
import { Check, CircleAlert, ImageOff, LoaderCircle, X, type LucideIcon } from 'lucide-react'
import { useStore } from '../store'
import { photoAttrs } from '../lib/photos'

export const cn = (...a: ClassValue[]) => clsx(a)

// ---- Brand -----------------------------------------------------------------
/** The official "A" mark, cut from the supplied AfyaFlow logo (client/public/emblem.png). */
export function Emblem({ size = 38, className }: { size?: number; className?: string }) {
  return <img src="/emblem.png" alt="" aria-hidden="true" width={size} height={size} decoding="async" className={cn('shrink-0 select-none', className)} draggable={false} />
}
/** Official lockup: mark + serif wordmark, both from the supplied logo artwork. */
export function Logo({ to = '/today', size = 38, className }: { to?: string; size?: number; className?: string }) {
  const h = Math.round(size * 0.55)
  return (
    <Link to={to} className={cn('flex items-center gap-step-2 rounded-control', className)} aria-label="AfyaFlow">
      <Emblem size={size} />
      <img src="/wordmark.png" alt="" aria-hidden="true" height={h} width={Math.round(h * WORDMARK_RATIO)} decoding="async" className="select-none" draggable={false} />
    </Link>
  )
}
const WORDMARK_RATIO = 1135 / 268
/** Full stacked logo with the "Everyday health and lifestyle" line, for brand moments (footer, sign-in). */
export function LogoFull({ width = 200, className }: { width?: number; className?: string }) {
  return <img src="/logo.png" alt="AfyaFlow — Everyday health and lifestyle" width={width} height={Math.round(width * 898 / 1135)} decoding="async" className={cn('select-none', className)} draggable={false} />
}

// ---- Buttons ---------------------------------------------------------------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ink'
const variants: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  secondary: 'bg-surface text-on-surface border border-outline hover:bg-surface-container',
  ghost: 'text-on-surface hover:bg-surface-container',
  danger: 'bg-danger text-white hover:bg-danger-hover',
  ink: 'bg-ink text-on-ink hover:bg-ink-hover',
}
const btnBase = 'pressable inline-flex items-center justify-center gap-step-2 rounded-control font-label text-label-control select-none disabled:opacity-45 disabled:cursor-not-allowed'
const sizes = { md: 'min-h-[48px] px-step-5', sm: 'min-h-[44px] px-step-4 text-label-meta' }

interface BtnOwn { variant?: Variant; size?: 'md' | 'sm'; icon?: LucideIcon; iconRight?: LucideIcon; full?: boolean }
export const Spinner = ({ className }: { className?: string }) => <LoaderCircle className={cn('spin w-5 h-5 shrink-0', className)} strokeWidth={2} aria-hidden />
/** `busy`: this button's own work is running. It shows a spinner, ignores more clicks and keeps focus. */
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & BtnOwn & { busy?: boolean }>(function Button(
  { variant = 'primary', size = 'md', icon: I, iconRight: R, full, busy, className, children, type = 'button', onClick, ...p }, ref,
) {
  return (
    <button ref={ref} type={type} aria-busy={busy || undefined} aria-disabled={busy || undefined} onClick={busy ? (e) => e.preventDefault() : onClick}
      className={cn(btnBase, sizes[size], variants[variant], full && 'w-full', busy && 'cursor-progress', className)} {...p}>
      {busy ? <Spinner /> : I && <I className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden />}
      <span>{children}</span>
      {R && <R className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden />}
    </button>
  )
})
/** Same look as Button, but navigates. */
export function ButtonLink({ variant = 'primary', size = 'md', icon: I, iconRight: R, full, className, children, ...p }: LinkProps & BtnOwn) {
  return (
    <Link className={cn(btnBase, sizes[size], variants[variant], full && 'w-full', className)} {...p}>
      {I && <I className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden />}
      <span>{children as ReactNode}</span>
      {R && <R className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden />}
    </Link>
  )
}
export function IconButton({ icon: I, label, className, round, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; round?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} className={cn('pressable w-[44px] h-[44px] shrink-0 inline-flex items-center justify-center border border-outline-variant bg-surface text-on-surface hover:bg-surface-container', round ? 'rounded-full' : 'rounded-control', className)} {...p}>
      <I className="w-5 h-5" strokeWidth={1.75} aria-hidden />
    </button>
  )
}
const linkCls = 'inline-flex items-center gap-step-2 min-h-[44px] text-primary underline underline-offset-4 font-label text-label-meta hover:text-primary-hover rounded-control'
export function TextLink({ className, icon: I, children, ...p }: LinkProps & { icon?: LucideIcon }) {
  return <Link className={cn(linkCls, className)} {...p}>{I && <I className="w-4 h-4" strokeWidth={1.75} aria-hidden />}{children as ReactNode}</Link>
}
export function TextButton({ className, icon: I, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: LucideIcon }) {
  return <button type="button" className={cn(linkCls, className)} {...p}>{I && <I className="w-4 h-4" strokeWidth={1.75} aria-hidden />}{children}</button>
}

// ---- Chips, tabs -----------------------------------------------------------
export function Chip({ selected, children, className, icon: I, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean; icon?: LucideIcon }) {
  return (
    <button type="button" aria-pressed={!!selected} className={cn('pressable inline-flex items-center gap-step-1 min-h-[44px] px-step-4 rounded-full border font-label', selected ? 'bg-primary-container text-on-primary-container border-primary text-label-control' : 'bg-surface text-on-surface border-outline text-label-meta hover:bg-surface-container', 'disabled:opacity-45 disabled:cursor-not-allowed', className)} {...p}>
      {selected ? <Check className="w-4 h-4" strokeWidth={2} aria-hidden /> : I ? <I className="w-4 h-4" strokeWidth={1.75} aria-hidden /> : null}
      <span>{children}</span>
    </button>
  )
}
export function RemovableChip({ children, onRemove, removeLabel, tone }: { children: ReactNode; onRemove: () => void; removeLabel: string; tone?: 'teal' }) {
  return (
    <span className={cn('inline-flex items-center gap-step-1 min-h-[44px] pl-step-4 pr-step-1 rounded-full border font-label text-label-meta', tone === 'teal' ? 'bg-primary-container text-on-primary-container border-primary' : 'bg-surface text-on-surface border-outline')}>
      {children}
      <button type="button" aria-label={removeLabel} onClick={onRemove} className="w-9 h-9 rounded-full inline-flex items-center justify-center hover:bg-black/5"><X className="w-4 h-4" aria-hidden /></button>
    </span>
  )
}
/** Route-level tabs. Switching is instant by design (frequent, often keyboard-driven). */
export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string }[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex items-center gap-step-6 border-b border-outline-variant overflow-x-auto">
      {tabs.map((t) => (
        <button key={t.id} role="tab" type="button" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cn('min-h-[48px] -mb-px border-b-[3px] whitespace-nowrap font-label text-label-control', value === t.id ? 'border-primary text-primary' : 'border-transparent text-on-surface-variant hover:text-on-surface')}>
          {t.label}
        </button>
      ))}
    </div>
  )
}
export function Segmented<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T | null; onChange: (id: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex items-center rounded-control border border-outline-variant bg-surface p-step-1">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={cn('min-h-[36px] px-step-3 rounded-inner font-label text-label-meta', value === o.id ? 'bg-primary-container text-on-primary-container' : 'text-on-surface-variant hover:text-on-surface')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---- Surfaces --------------------------------------------------------------
export function Card({ elevated, tone, className, children, as: As = 'section', ...p }: { elevated?: boolean; tone?: 'teal'; className?: string; children: ReactNode; as?: 'section' | 'article' | 'div' | 'aside' } & React.HTMLAttributes<HTMLElement>) {
  return <As className={cn('bg-surface rounded-panel border p-step-4 md:p-step-6', tone === 'teal' ? 'border-primary' : 'border-outline-variant', elevated && 'shadow-panel', className)} {...p}>{children}</As>
}
export function PageTitle({ children, sub, className }: { children: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <header className={cn('flex flex-col gap-step-2', className)}>
      <h1 className="font-headline text-headline-page-mobile md:text-headline-page text-on-surface text-balance">{children}</h1>
      {sub && <p className="font-body text-body-reading text-on-surface-variant max-w-[65ch]">{sub}</p>}
    </header>
  )
}
export function SectionTitle({ children, id, right }: { children: ReactNode; id?: string; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-step-4">
      <h2 id={id} className="font-headline text-headline-section-mobile md:text-headline-section text-on-surface">{children}</h2>
      {right}
    </div>
  )
}
export const RowTitle = ({ children, className, as: As = 'h3' }: { children: ReactNode; className?: string; as?: 'h2' | 'h3' | 'p' | 'span' }) => <As className={cn('font-title text-title-row-mobile md:text-title-row text-on-surface', className)}>{children}</As>
export const Meta = ({ children, className }: { children: ReactNode; className?: string }) => <p className={cn('font-label text-label-meta text-on-surface-variant', className)}>{children}</p>
/** Figures, times and prices: Geist Mono with tabular digits. */
export const Mono = ({ children, className, as: As = 'p' }: { children: ReactNode; className?: string; as?: 'p' | 'span' }) => <As className={cn('font-mono text-mono-data tnum text-on-surface-variant', className)}>{children}</As>

/** `sizes` tells the browser how wide the photo is drawn, so small tiles fetch small files. */
export function Photo({ src, alt, className, sizes = '(min-width: 1024px) 50vw, 100vw', eager }: { src: string; alt: string; className?: string; sizes?: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const lowData = useStore((s) => s.prefs.lowData)
  if (failed) return <div role="img" aria-label={alt} className={cn('bg-primary-container text-primary/50 flex items-center justify-center', className)}><ImageOff className="w-6 h-6" strokeWidth={1.5} aria-hidden /></div>
  return <img {...photoAttrs(src, lowData, sizes)} alt={alt} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async"
    ref={(el) => { if (el?.complete && el.naturalWidth) setReady(true) }} onLoad={() => setReady(true)} onError={() => setFailed(true)} className={cn('object-cover bg-surface-container', !ready && 'skeleton', className)} />
}

/** Decorative photo that fills its positioned parent. Removed entirely in low-data mode. */
/** `drift` adds slow scroll parallax; the parent must use overflow-clip, not overflow-hidden (which would capture the scroll timeline). */
export function Backdrop({ src, className, sizes = '100vw', drift }: { src: string; className?: string; sizes?: string; drift?: boolean }) {
  const lowData = useStore((s) => s.prefs.lowData)
  const [failed, setFailed] = useState(false)
  if (lowData || failed) return null
  return <img {...photoAttrs(src, false, sizes)} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} className={cn('absolute inset-0 w-full h-full object-cover', drift && 'drift', className)} />
}
/**
 * Page heading on a photo. The teal scrim keeps white text readable whatever the photo is,
 * and the band stays solid teal if the photo is missing or switched off.
 */
export function PageBanner({ src, position, sub, children, className }: { src: string; position?: string; sub?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <header className={cn('page-banner relative isolate overflow-hidden rounded-panel bg-primary flex items-end min-h-[148px] md:min-h-[208px] p-step-5 md:p-step-8', className)}>
      <Backdrop src={src} className={cn('-z-20', position)} sizes="(min-width: 1024px) 1100px, 100vw" />
      <span className="scrim absolute inset-0 -z-10" aria-hidden />
      <span className="khanga absolute inset-x-0 bottom-0 h-[10px] -z-10" aria-hidden />
      <div className="flex flex-col gap-step-1 md:gap-step-2 pb-step-1">
        <h1 className="font-headline text-headline-page-mobile md:text-headline-page text-on-primary text-balance">{children}</h1>
        {sub && <p className="font-body text-body-reading text-on-primary/90 max-w-[46ch]">{sub}</p>}
      </div>
    </header>
  )
}

type Tone = 'neutral' | 'teal' | 'warn' | 'urgent'
const noticeTone: Record<Tone, string> = {
  neutral: 'bg-surface-container border-outline-variant text-on-surface-variant',
  teal: 'bg-primary-container border-primary/30 text-on-primary-container',
  warn: 'bg-warn-container border-warn-outline text-warn',
  urgent: 'bg-ink border-ink text-on-ink',
}
export function Notice({ icon: I, tone = 'neutral', children, className, role }: { icon?: LucideIcon; tone?: Tone; children: ReactNode; className?: string; role?: 'status' | 'alert' }) {
  return (
    <div role={role} className={cn('p-step-3 rounded-control border flex items-start gap-step-2 font-label text-label-meta', noticeTone[tone], className)}>
      {I && <I className="w-4 h-4 shrink-0 mt-[2px]" strokeWidth={1.75} aria-hidden />}
      <div className="min-w-0">{children}</div>
    </div>
  )
}
const pillTone: Record<Tone | 'done', string> = { neutral: 'bg-surface-container text-on-surface-variant', teal: 'bg-primary-container text-on-primary-container', warn: 'bg-warn-container text-warn', urgent: 'bg-ink text-on-ink', done: 'bg-primary text-on-primary' }
/** Status is always text + shape, never colour alone. */
export function Pill({ tone = 'neutral', icon: I, children }: { tone?: Tone | 'done'; icon?: LucideIcon; children: ReactNode }) {
  return <span className={cn('inline-flex items-center gap-step-1 px-step-2 py-[2px] rounded-full font-label text-label-small whitespace-nowrap', pillTone[tone])}>{I && <I className="w-3.5 h-3.5" strokeWidth={2} aria-hidden />}{children}</span>
}
export function EmptyState({ icon: I, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="rounded-panel border border-dashed border-outline-variant p-step-8 flex flex-col items-center text-center gap-step-3">
      <I className="w-7 h-7 text-on-surface-variant" strokeWidth={1.5} aria-hidden />
      <p className="font-title text-title-row-mobile text-on-surface text-balance">{title}</p>
      {children && <div className="flex flex-wrap justify-center gap-step-2">{children}</div>}
    </div>
  )
}
/** Large single-choice row (check-in, goals, onboarding). */
export function OptionCard({ selected, icon: I, title, description, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean; icon?: LucideIcon; title: string; description?: string }) {
  return (
    <button type="button" aria-pressed={!!selected} className={cn('pressable w-full text-left p-step-4 md:p-step-5 rounded-panel border flex items-start gap-step-3', selected ? 'border-primary bg-primary-container text-on-primary-container' : 'border-outline-variant bg-surface hover:bg-surface-container', className)} {...p}>
      {I && <I className="w-6 h-6 shrink-0 mt-[2px]" strokeWidth={selected ? 2 : 1.75} aria-hidden />}
      <span className="flex-1 min-w-0 flex flex-col gap-step-1">
        <span className="font-title text-title-row-mobile md:text-title-row">{title}</span>
        {description && <span className={cn('font-body text-label-meta md:text-body-reading', selected ? 'text-on-primary-container' : 'text-on-surface-variant')}>{description}</span>}
      </span>
      {selected && <Check className="w-5 h-5 shrink-0 mt-[2px]" strokeWidth={2} aria-hidden />}
    </button>
  )
}

// ---- Forms -----------------------------------------------------------------
const invalidCls = '!border-danger focus:!ring-danger bg-danger-container'
const inputCls = 'w-full h-[48px] px-step-4 rounded-control border border-outline bg-surface font-body text-body-reading text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary disabled:bg-surface-container disabled:text-on-surface-variant'
/** What a Field tells the control inside it, so errors are announced and marked without wiring each input. */
const FieldCtx = createContext<{ describedBy?: string; invalid?: boolean }>({})
/** Moves focus to the first field marked wrong. Call after a failed submit. */
export const focusFirstInvalid = (root: ParentNode = document) => requestAnimationFrame(() => root.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
export function Field({ label, hint, error, optional, htmlFor, children }: { label: string; hint?: string; error?: string; optional?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-step-2">
      <label htmlFor={htmlFor} className="font-label text-label-meta font-semibold text-on-surface">{label}{optional && <span className="font-normal text-on-surface-variant"> · {optional}</span>}</label>
      <FieldCtx.Provider value={{ describedBy: htmlFor && (error || hint) ? `${htmlFor}-note` : undefined, invalid: !!error }}>{children}</FieldCtx.Provider>
      {error ? <FieldError id={htmlFor && `${htmlFor}-note`}>{error}</FieldError> : hint ? <p id={htmlFor && `${htmlFor}-note`} className="font-label text-label-meta text-on-surface-variant">{hint}</p> : null}
    </div>
  )
}
export const FieldError = ({ id, children }: { id?: string; children: ReactNode }) => (
  <p id={id} role="alert" className="flex items-start gap-step-1 font-label text-label-meta text-danger"><CircleAlert className="w-4 h-4 shrink-0 mt-[2px]" strokeWidth={2} aria-hidden /><span>{children}</span></p>
)
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { mono?: boolean; invalid?: boolean }>(function Input({ className, mono, invalid, ...p }, ref) {
  const f = useContext(FieldCtx), bad = invalid || f.invalid
  return <input ref={ref} aria-invalid={bad || undefined} aria-describedby={f.describedBy} className={cn(inputCls, mono && 'font-mono tnum', bad && invalidCls, className)} {...p} />
})
export function Select({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  const f = useContext(FieldCtx)
  return <select aria-invalid={f.invalid || undefined} aria-describedby={f.describedBy} className={cn(inputCls, 'pr-step-8', f.invalid && invalidCls, className)} {...p} />
}
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const f = useContext(FieldCtx)
  return <textarea aria-invalid={f.invalid || undefined} aria-describedby={f.describedBy} className={cn(inputCls, 'h-auto min-h-[96px] py-step-3', f.invalid && invalidCls, className)} {...p} />
}
export function Switch({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  return (
    <label className={cn('flex items-center justify-between gap-step-4 min-h-[56px] py-step-2', disabled && 'opacity-50')}>
      <span className="flex flex-col">
        <span className="font-label text-label-control text-on-surface">{label}</span>
        {description && <span className="font-label text-label-meta text-on-surface-variant">{description}</span>}
      </span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
        className={cn('relative w-[52px] h-[32px] shrink-0 rounded-full transition-colors duration-press ease-out', checked ? 'bg-primary' : 'bg-outline')}>
        <span className={cn('absolute top-[4px] left-[4px] w-6 h-6 rounded-full bg-white transition-transform duration-press ease-out', checked && 'translate-x-5')} />
      </button>
    </label>
  )
}
export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-start gap-step-3 min-h-[44px] py-step-2 cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-[2px] w-5 h-5 rounded-tick border-outline text-primary focus:ring-primary" />
      <span className="font-body text-body-reading text-on-surface">{children}</span>
    </label>
  )
}

// ---- Overlays --------------------------------------------------------------
/**
 * Native <dialog>: focus trap, Esc and inert background for free.
 * `side` = 368px right panel on desktop (full screen on phones); default = centred confirm.
 */
export function Dialog({ open, onClose, title, side, children, footer }: { open: boolean; onClose: () => void; title: string; side?: boolean; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose() }} aria-label={title}
      className={cn('af-dialog bg-surface text-on-surface p-0 shadow-panel', side
        ? 'af-side m-0 ml-auto h-dvh max-h-none w-full max-w-none md:w-[400px] md:border-l border-outline-variant'
        : 'af-center w-[calc(100%-32px)] max-w-[480px] rounded-panel border border-outline-variant')}>
      <div className={cn('flex flex-col', side && 'h-full')}>
        <div className="flex items-center justify-between gap-step-4 p-step-4 md:p-step-6 border-b border-outline-variant">
          <h2 className="font-headline text-headline-section-mobile md:text-headline-section">{title}</h2>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className={cn('p-step-4 md:p-step-6 flex flex-col gap-step-4', side && 'flex-1 overflow-y-auto')}>{children}</div>
        {footer && <div className="p-step-4 md:p-step-6 border-t border-outline-variant flex flex-col-reverse sm:flex-row sm:justify-end gap-step-2 safe-b">{footer}</div>}
      </div>
    </dialog>
  )
}

/** One question before something that cannot be taken back. Focus starts on the safe choice. */
export function ConfirmDialog({ open, title, children, confirm, cancel, onConfirm, onClose }: { open: boolean; title: string; children: ReactNode; confirm: string; cancel: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={title}
      footer={<><Button variant="secondary" ref={(el) => el?.setAttribute('autofocus', '')} onClick={onClose}>{cancel}</Button><Button variant="danger" onClick={() => { onConfirm(); onClose() }}>{confirm}</Button></>}>
      <p className="font-body text-body-reading text-on-surface-variant">{children}</p>
    </Dialog>
  )
}

// ---- Signature: the day line ------------------------------------------------
export type MarkerState = 'done' | 'next' | 'scheduled' | 'rest' | 'skipped' | 'unrecorded'
/** Day-line marker. Shape carries the state so it reads without colour. */
export function Marker({ state, breathe }: { state: MarkerState; breathe?: boolean }) {
  const wrap = 'w-6 h-6 flex items-center justify-center shrink-0'
  if (state === 'done') return <span className={wrap} aria-hidden><span className="w-5 h-5 rounded-full bg-primary text-on-primary flex items-center justify-center"><Check className="w-3.5 h-3.5" strokeWidth={2.5} /></span></span>
  if (state === 'next') return <span className={cn(wrap, breathe && 'day-marker-breathe')} aria-hidden><span className="w-5 h-5 rounded-full border-2 border-primary bg-surface flex items-center justify-center"><span className="w-2.5 h-2.5 rounded-full bg-primary" /></span></span>
  if (state === 'rest') return <span className={wrap} aria-hidden><span className="w-5 h-5 rounded-full border border-outline-variant bg-surface-container flex items-center justify-center"><span className="w-2 h-[2px] rounded bg-on-surface-variant" /></span></span>
  if (state === 'skipped') return <span className={wrap} aria-hidden><span className="w-5 h-5 rounded-full border-2 border-outline bg-surface flex items-center justify-center"><X className="w-3 h-3 text-outline" strokeWidth={2.5} /></span></span>
  if (state === 'unrecorded') return <span className={wrap} aria-hidden><span className="w-4 h-4 rounded-full border-2 border-dashed border-outline-variant bg-surface" /></span>
  return <span className={wrap} aria-hidden><span className="w-4 h-4 rounded-full border-2 border-outline bg-surface" /></span>
}
export interface DayLineItem { id: string; time: string; title: string; status: string; state: MarkerState; to?: string }
/** One curved spine inspired by the crossbar of the A. Rows are links to their task. */
export function DayLine({ items }: { items: DayLineItem[] }) {
  return (
    <div className="relative grid grid-cols-[24px_1fr] gap-x-step-3 md:gap-x-step-4">
      <div className="relative" aria-hidden>
        <svg className="absolute inset-0 w-6 h-full" viewBox="0 0 24 280" preserveAspectRatio="none" fill="none">
          <path d="M12 18 C 9 65, 15 110, 12 155 C 9 200, 15 235, 12 262" stroke="#E4E4E7" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <ol className="flex flex-col gap-step-2 min-w-0">
        {items.map((it) => {
          const next = it.state === 'next'
          const inner = (
            <>
              <span className="flex items-center gap-step-3 md:gap-step-4 min-w-0">
                <span className={cn('font-mono text-mono-data tnum w-12 shrink-0', next ? 'text-on-primary-container' : 'text-on-surface-variant')}>{it.time}</span>
                <span className={cn('font-title text-title-row-mobile md:text-title-row line-clamp-2', next ? 'text-on-primary-container' : 'text-on-surface')}>{it.title}</span>
              </span>
              <span className={cn('font-label shrink-0', next ? 'text-label-control text-on-primary-container' : 'text-label-meta text-on-surface-variant')}>{it.status}</span>
            </>
          )
          const row = cn('w-full min-w-0 flex items-center justify-between gap-step-3 min-h-[56px] px-step-3 md:px-step-4 py-step-2 rounded-control border', next ? 'border-primary bg-primary-container' : 'border-outline-variant bg-surface', it.to && !next && 'hover:bg-surface-container')
          return (
            <li key={it.id} className="relative flex items-center min-w-0">
              <span className="absolute -left-[36px] md:-left-[40px]"><Marker state={it.state} breathe /></span>
              {it.to ? <Link to={it.to} className={cn(row, 'pressable')}>{inner}</Link> : <div className={row}>{inner}</div>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** 24-hour time picker (two selects). Native time inputs follow the device locale and may show AM/PM. */
export function Time24({ id, value, onChange, step = 5, label }: { id?: string; value: string; onChange: (v: string) => void; step?: number; label: string }) {
  const [h = '06', m = '00'] = value.split(':')
  const mins = Array.from({ length: 60 / step }, (_, i) => String(i * step).padStart(2, '0'))
  if (!mins.includes(m)) mins.push(m), mins.sort()
  const sel = 'h-[48px] w-[76px] pl-step-3 rounded-control border border-outline bg-surface font-mono tnum text-on-surface focus:border-primary focus:ring-2 focus:ring-primary'
  return (
    <div role="group" aria-label={label} className="flex items-center gap-step-2">
      <select id={id} aria-label={`${label}: hour`} value={h} onChange={(e) => onChange(`${e.target.value}:${m}`)} className={sel}>
        {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map((x) => <option key={x}>{x}</option>)}
      </select>
      <span className="font-mono text-on-surface-variant" aria-hidden>:</span>
      <select aria-label={`${label}: minute`} value={m} onChange={(e) => onChange(`${h}:${e.target.value}`)} className={sel}>
        {mins.map((x) => <option key={x}>{x}</option>)}
      </select>
    </div>
  )
}
