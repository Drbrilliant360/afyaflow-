/**
 * The animated exercise guide. The figure is drawn in the browser, so it needs no video download
 * and works offline. The 3D code arrives in its own chunk the first time a guide is shown.
 */
import { Component, lazy, Suspense, useState, type ReactNode } from 'react'
import { useT } from '../lib/i18n'
import { cn } from '../ui'
import { webglAvailable, type ClipId } from './catalog'

export interface GuideProps {
  clip: ClipId
  /** Follow someone else's play and pause (the session player). Leave out for a guide with its own Pause. */
  playing?: boolean
  /** Change this number to start the movement again. */
  restart?: number
  /** Show the guide's own Replay button. */
  replay?: boolean
  /** Told the speed of the movement: 1 is normal. */
  onTempo?: (tempo: number) => void
  /** Size of the picture, e.g. an aspect ratio. */
  className?: string
  /** Shown in a strip under the picture, e.g. status pills. */
  children?: ReactNode
}
/** The strip under the picture. The loading placeholder keeps the same room, so nothing jumps when the guide arrives. */
export const CAPTION = 'min-h-[39px] flex flex-wrap items-center justify-between gap-x-step-3 gap-y-step-1 px-step-3 py-step-2 border-t border-outline-variant'

const Guide3D = lazy(() => import('./Guide3D'))

class Catch extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onError() }
  render() { return this.state.failed ? null : this.props.children }
}

/** Shows `fallback` instead when this browser cannot draw 3D or the guide fails to load. */
export function ExerciseGuide({ fallback, onUnavailable, ...p }: GuideProps & { fallback: ReactNode; onUnavailable?: () => void }) {
  const t = useT()
  const [failed, setFailed] = useState(false)
  const fail = () => { setFailed(true); onUnavailable?.() }
  if (failed || !webglAvailable()) return <>{fallback}</>
  return (
    <Catch onError={fail}>
      <Suspense fallback={(
        <div role="status" className="overflow-hidden rounded-media border border-outline-variant">
          <div className={cn('skeleton', p.className)} />
          {p.children && <div className={CAPTION} />}
          <span className="sr-only">{t('Loading the animated guide', 'Inapakia mwongozo wa michoro hai')}</span>
        </div>
      )}>
        <Guide3D {...p} onFail={fail} />
      </Suspense>
    </Catch>
  )
}
