/** The canvas and its view controls. Loaded only when a page shows the guide; see ExerciseGuide. */
import { useEffect, useRef, useState } from 'react'
import { Pause, Play, Rotate3d, RotateCcw } from 'lucide-react'
import { useStore } from '../store'
import { pick, useT } from '../lib/i18n'
import { Button, cn, IconButton } from '../ui'
import { CLIP_INFO } from './catalog'
import type { GuideProps } from './ExerciseGuide'
import { GuideStage } from './stage'

type View = 'front' | 'side' | 'back' | 'quarter' | 'rear'
/** Names a camera angle, so the pressed button and the spoken status match what is on screen. */
const viewAt = (deg: number): View => {
  const near = (a: number) => Math.abs(((deg - a + 540) % 360) - 180) <= 12
  return near(0) ? 'front' : near(90) || near(270) ? 'side' : near(180) ? 'back' : deg < 90 || deg > 270 ? 'quarter' : 'rear'
}
const osReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export default function Guide3D({ clip, playing, restart = 0, replay = true, onTempo, onFail, className, children }: GuideProps & { onFail: () => void }) {
  const t = useT()
  const lang = useStore((s) => s.lang)
  const reduced = useStore((s) => s.prefs.reducedMotion) || osReduced()
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<GuideStage | null>(null)
  const [self, setSelf] = useState(true)
  // With reduced motion the figure waits in its key pose until the person asks for the movement.
  const [allowed, setAllowed] = useState(false)
  const [slow, setSlow] = useState(false)
  const [view, setView] = useState<View>('quarter')
  const info = CLIP_INFO[clip]
  const moving = (playing ?? self) && (!reduced || allowed)
  const state = useRef({ clip, moving, reduced })
  state.current = { clip, moving, reduced }

  useEffect(() => {
    const host = box.current!
    const canvas = document.createElement('canvas')
    canvas.className = 'block w-full h-full touch-pan-y cursor-grab active:cursor-grabbing'
    canvas.setAttribute('role', 'img')
    host.prepend(canvas)
    let s: GuideStage
    try { s = new GuideStage(canvas, state.current.clip, () => state.current.reduced) } catch { canvas.remove(); onFail(); return }
    stage.current = s
    // For automated checks: lets a test read and set the clip time.
    ;(canvas as HTMLCanvasElement & { __guide?: GuideStage }).__guide = s
    if (state.current.moving) s.play(); else s.setTime(s.poster)
    setView(viewAt(s.heading))

    // Dragging across the picture turns the view. Up and down still scrolls the page.
    let dragX: number | null = null
    const down = (e: PointerEvent) => { dragX = e.clientX; canvas.setPointerCapture(e.pointerId) }
    const move = (e: PointerEvent) => { if (dragX === null) return; s.orbit((dragX - e.clientX) * 0.45); dragX = e.clientX; setView(viewAt(s.heading)) }
    const up = () => { dragX = null }
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
    return () => { stage.current = null; s.dispose(); canvas.remove() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { box.current?.querySelector('canvas')?.setAttribute('aria-label', `${t('Animated guide', 'Mwongozo wa michoro hai')}: ${pick(lang, info.name)}. ${pick(lang, info.shows)}`) }, [info, lang, t])
  // A new step or a replay starts the movement again from the top.
  const first = useRef(true)
  useEffect(() => {
    const s = stage.current
    if (!s) return
    if (first.current) { first.current = false; return }
    s.setClip(clip)
    s.setTime(state.current.moving ? 0 : s.poster)
    setView(viewAt(s.heading))
  }, [clip, restart])
  useEffect(() => { const s = stage.current; if (!s) return; if (moving) s.play(); else s.pause() }, [moving])
  useEffect(() => { if (stage.current) stage.current.tempo = slow ? 0.6 : 1; onTempo?.(slow ? 0.6 : 1) }, [slow]) // eslint-disable-line react-hooks/exhaustive-deps

  const face = (deg: number) => { const s = stage.current; if (!s) return; s.turnTo(deg); setView(viewAt(s.heading)) }
  const spin = (deg: number) => { const s = stage.current; if (!s) return; s.turnBy(deg); setView(viewAt(s.heading)) }
  const again = () => { stage.current?.setTime(0); if (playing === undefined) setSelf(true) }
  const viewName = {
    front: t('Front', 'Mbele'), side: t('Side', 'Pembeni'), back: t('Back', 'Nyuma'),
    quarter: t('Front three-quarter', 'Robo tatu ya mbele'), rear: t('Back three-quarter', 'Robo tatu ya nyuma'),
  }[view]
  const pressed = (on: boolean) => cn(on && '!border-primary !bg-primary-container !text-on-primary-container')
  // With its own Replay and Pause the row is full, so the two turn buttons show their icon only.
  const wide = playing !== undefined
  const rotate = (label: string, deg: number) => (
    <>
      <IconButton icon={Rotate3d} label={label} onClick={() => spin(deg)} className={cn('!border-outline', wide && 'sm:hidden', deg < 0 && '[&>svg]:-scale-x-100')} />
      {wide && <Button variant="secondary" size="sm" icon={Rotate3d} onClick={() => spin(deg)} className={cn('hidden sm:inline-flex', deg < 0 && '[&>svg]:-scale-x-100')}>{label}</Button>}
    </>
  )

  return (
    <div className="flex flex-col gap-step-2 min-w-0">
      <div ref={box} className={cn('relative overflow-hidden rounded-media border border-outline-variant bg-white', className)}>
        {reduced && !allowed && (
          <div className="absolute inset-x-0 bottom-step-3 flex justify-center">
            <Button size="sm" icon={Play} onClick={() => setAllowed(true)}>{t('Play movement', 'Onyesha mwendo')}</Button>
          </div>
        )}
        {children}
      </div>
      <div role="group" aria-label={t('Guide view and speed', 'Mwonekano na kasi ya mwongozo')} className="flex flex-wrap items-center gap-step-2">
        <Button variant="secondary" size="sm" aria-pressed={view === 'front'} className={pressed(view === 'front')} onClick={() => face(0)}>{t('Front', 'Mbele')}</Button>
        <Button variant="secondary" size="sm" aria-pressed={view === 'side'} className={pressed(view === 'side')} onClick={() => face(90)}>{t('Side', 'Pembeni')}</Button>
        {rotate(t('Rotate left', 'Zungusha kushoto'), 30)}
        {rotate(t('Rotate right', 'Zungusha kulia'), -30)}
        <Button variant="secondary" size="sm" aria-pressed={slow} className={pressed(slow)} onClick={() => setSlow(!slow)}>{t('Slower', 'Polepole')}</Button>
        {replay && <Button variant="secondary" size="sm" icon={RotateCcw} onClick={again}>{t('Replay', 'Rudia')}</Button>}
        {playing === undefined && (!reduced || allowed) && (
          <Button variant="secondary" size="sm" icon={self ? Pause : Play} onClick={() => setSelf(!self)}>{self ? t('Pause', 'Sitisha') : t('Play', 'Cheza')}</Button>
        )}
        <p className="sr-only" aria-live="polite">{t('View', 'Mwonekano')}: {viewName}. {slow ? t('Slower speed', 'Kasi ya polepole') : t('Normal speed', 'Kasi ya kawaida')}.</p>
      </div>
    </div>
  )
}
