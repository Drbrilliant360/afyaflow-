/**
 * The animated exercise guide. The figure is drawn in the browser, so it needs no video download
 * and works offline. The 3D code arrives in its own chunk the first time a guide is shown.
 */
import { Component, lazy, Suspense, useState, type ReactNode } from 'react'
import { useStore } from '../store'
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
  /** A clip played once before `clip`: a greeting. Left out with reduced motion. */
  intro?: ClipId
  /** The picture alone, with no scrubber or controls and nothing to handle: a figure to be seen, not studied. */
  bare?: boolean
  /** Play the movement through once, then stand at rest. */
  once?: boolean
  /** Size of the picture, e.g. an aspect ratio. */
  className?: string
  /** Shown in a strip under the picture, e.g. status pills. */
  children?: ReactNode
}
/** The strip under the picture. The loading placeholder keeps the same room, so nothing jumps when the guide arrives. */
export const CAPTION = 'min-h-[39px] flex flex-wrap items-center justify-between gap-x-step-3 gap-y-step-1 px-step-3 py-step-2 border-t border-outline-variant'
/** The strip with the scrubber, between the picture and its caption: a line of phase names over a 44 px row. */
export const STRIP = 'min-h-[81px] flex flex-col px-step-3 pt-step-2 pb-step-1 border-t border-outline-variant'
/** The line the first-time hint takes at the foot of the scrubber strip. */
export const HINT = 'min-h-[24px] pb-step-1 flex items-center gap-step-1 font-label text-label-small text-on-surface-variant'
/**
 * The view and speed controls arrange themselves by the room they are given, not by the width of the screen:
 * three rows in a narrow dialog (under 284 px), two on a phone, one from 608 px, which is what the longer Kiswahili
 * labels need. The placeholder keeps the same heights, with one row more where reduced motion adds "Play movement"
 * on a row of its own (it joins the others from 800 px).
 */
const CONTROLS_ROOM = 'h-[140px] [@container_(min-width:284px)]:h-[92px] [@container_(min-width:608px)]:h-[44px]'
const CONTROLS_ROOM_REDUCED = 'h-[188px] [@container_(min-width:284px)]:h-[140px] [@container_(min-width:608px)]:h-[96px] [@container_(min-width:800px)]:h-[44px]'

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
  const hint = !useStore((s) => s.prefs.guideHintSeen)
  const reduced = useStore((s) => s.prefs.reducedMotion) || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [failed, setFailed] = useState(false)
  const fail = () => { setFailed(true); onUnavailable?.() }
  if (failed || !webglAvailable()) return <>{fallback}</>
  return (
    <Catch onError={fail}>
      <Suspense fallback={p.bare ? <div className={p.className} /> : (
        <div role="status" className="flex flex-col gap-step-2 min-w-0 [container-type:inline-size]">
          <div className="overflow-hidden rounded-media border border-outline-variant">
            <div className={cn('skeleton', p.className)} />
            <div className={STRIP}><div className="h-[68px]" />{hint && <div className={HINT} />}</div>
            {p.children && <div className={CAPTION} />}
          </div>
          <div className={reduced ? CONTROLS_ROOM_REDUCED : CONTROLS_ROOM} />
          <span className="sr-only">{t('Loading the animated guide', 'Inapakia mwongozo wa michoro hai')}</span>
        </div>
      )}>
        <Guide3D {...p} onFail={fail} />
      </Suspense>
    </Catch>
  )
}
