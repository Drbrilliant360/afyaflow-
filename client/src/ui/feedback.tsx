/** Loading and failure surfaces shared by every screen. */
import { Component, type ReactNode } from 'react'
import { RotateCw, TriangleAlert } from 'lucide-react'
import { useStore } from '../store'
import { useT } from '../lib/i18n'
import { usePending } from '../lib/pending'
import { Button, ButtonLink, cn } from '.'

/** Thin bar at the top of the window while a page or the account record loads. Appears only after a short wait. */
export function TopProgress() {
  const t = useT()
  const busy = usePending((s) => s.n > 0)
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[60] h-[3px] pointer-events-none">
      {busy && <div className="top-progress h-full overflow-hidden bg-primary-container"><span className="top-progress-bar block h-full w-1/3 bg-primary" /><span className="sr-only">{t('Loading', 'Inapakia')}</span></div>}
    </div>
  )
}

const Bone = ({ className }: { className: string }) => <span className={cn('skeleton block rounded-control', className)} />

/** Placeholder rows for a list that is still on its way. */
export function SkeletonRows({ rows = 3, label }: { rows?: number; label?: string }) {
  const t = useT()
  return (
    <div role="status" className="late flex flex-col divide-y divide-outline-variant border-y border-outline-variant">
      <span className="sr-only">{label ?? t('Loading', 'Inapakia')}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="py-step-4 flex items-center justify-between gap-step-4" aria-hidden>
          <div className="flex-1 flex flex-col gap-step-2"><Bone className={i % 2 ? 'h-4 w-2/5' : 'h-4 w-1/2'} /><Bone className="h-3 w-1/4" /></div>
          <Bone className="h-6 w-20" />
        </div>
      ))}
    </div>
  )
}

/** First paint of the app, before any page code has arrived. */
export function PageSkeleton() {
  const t = useT()
  return (
    <div role="status" className="late min-h-dvh bg-canvas">
      <span className="sr-only">{t('Loading', 'Inapakia')}</span>
      <div className="h-[64px] md:h-[72px] border-b border-outline-variant px-step-4 md:px-step-8 flex items-center" aria-hidden><Bone className="h-8 w-32" /></div>
      <div className="max-w-[960px] mx-auto px-step-4 md:px-step-8 py-step-8 flex flex-col gap-step-5" aria-hidden>
        <Bone className="h-[160px] w-full !rounded-panel" /><Bone className="h-6 w-1/3" /><Bone className="h-4 w-2/3" /><Bone className="h-[120px] w-full !rounded-panel" />
      </div>
    </div>
  )
}

function Broken() {
  const t = useT()
  const online = navigator.onLine
  return (
    <main className="min-h-dvh bg-canvas flex items-center justify-center p-step-4">
      <div role="alert" className="max-w-[440px] bg-surface border border-outline-variant rounded-panel p-step-8 flex flex-col items-start gap-step-4">
        <TriangleAlert className="w-7 h-7 text-danger" strokeWidth={1.75} aria-hidden />
        <h1 className="font-headline text-headline-section">{t('This page did not load', 'Ukurasa huu haukupakia')}</h1>
        <p className="font-body text-body-reading text-on-surface-variant">
          {online
            ? t('AfyaFlow may have just been updated, or something went wrong on this page. Load it again to continue.', 'Huenda AfyaFlow imesasishwa sasa hivi, au kuna hitilafu kwenye ukurasa huu. Upakie tena ili kuendelea.')
            : t('You are offline. Connect to the internet, then load the page again.', 'Huna mtandao. Unganisha mtandao, kisha upakie ukurasa tena.')}
        </p>
        <div className="flex flex-wrap gap-step-2">
          <Button icon={RotateCw} onClick={() => window.location.reload()}>{t('Load again', 'Pakia tena')}</Button>
          <ButtonLink to="/" variant="secondary" reloadDocument>{t('Go to the start page', 'Nenda ukurasa wa mwanzo')}</ButtonLink>
        </div>
      </div>
    </main>
  )
}

/** Catches a page whose code failed to download or crashed, instead of leaving a blank screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <Broken /> : this.props.children }
}

/** Changes the server has not taken yet, with a way to send them again. */
export function UnsavedBar() {
  const t = useT()
  const unsaved = useStore((s) => s.unsaved), saving = useStore((s) => s.savingUnsaved), retry = useStore((s) => s.retryUnsaved)
  if (!unsaved) return null
  return (
    <div role="status" className="bg-warn-container border-b border-warn-outline text-warn px-step-4 rail:px-step-8 py-step-2 flex flex-wrap items-center justify-between gap-step-2 font-label text-label-meta">
      <span className="flex items-center gap-step-2"><TriangleAlert className="w-4 h-4 shrink-0" aria-hidden />{t('Your latest changes have not reached your account yet. Keep this page open.', 'Mabadiliko yako ya hivi karibuni bado hayajafika kwenye akaunti yako. Acha ukurasa huu wazi.')}</span>
      <Button size="sm" variant="secondary" icon={RotateCw} busy={saving} onClick={() => void retry()}>{saving ? t('Saving…', 'Inahifadhi…') : t('Try again', 'Jaribu tena')}</Button>
    </div>
  )
}
