/** The canvas and its view controls. Loaded only when a page shows the guide; see ExerciseGuide. */
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Pause, Play, Rotate3d, RotateCcw, Square } from 'lucide-react'
import { useStore } from '../store'
import { pick, useT } from '../lib/i18n'
import { Button, cn, IconButton } from '../ui'
import { CLIP_INFO, GUIDE_TEMPO, type GuideSpeed } from './catalog'
import { CAPTION, type GuideProps } from './ExerciseGuide'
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
  const speed = useStore((s) => s.prefs.guideSpeed), setPrefs = useStore((s) => s.setPrefs)
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<GuideStage | null>(null)
  const [self, setSelf] = useState(true)
  // With reduced motion the figure waits in its key pose until the person asks for the movement.
  const [allowed, setAllowed] = useState(false)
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
    // In development only: lets an automated check read the clip clock and the camera.
    if (import.meta.env.DEV) (canvas as HTMLCanvasElement & { __guide?: GuideStage }).__guide = s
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
  // With reduced motion, a movement that was stopped goes back to its key pose.
  useEffect(() => { const s = stage.current; if (s && reduced && !allowed) s.setTime(s.poster) }, [reduced, allowed])
  // The speed is the person's own setting, remembered on this device. Whoever listens (the session's music) is told.
  const tempo = GUIDE_TEMPO[speed] ?? 1
  useEffect(() => { if (stage.current) stage.current.tempo = tempo; onTempo?.(tempo) }, [tempo]) // eslint-disable-line react-hooks/exhaustive-deps

  // A click eases the camera round. A key press cuts straight to the new view: `detail` is 0 for a click made from the keyboard.
  const face = (deg: number, e: MouseEvent) => { const s = stage.current; if (!s) return; s.turnTo(deg, e.detail === 0); setView(viewAt(s.heading)) }
  const spin = (deg: number, e: MouseEvent) => { const s = stage.current; if (!s) return; s.turnBy(deg, e.detail === 0); setView(viewAt(s.heading)) }
  // Replay starts the movement from the top; with reduced motion and no movement asked for, it stays on the key pose.
  const again = () => { const s = stage.current; s?.setTime(reduced && !allowed ? s.poster : 0); if (playing === undefined) setSelf(true) }
  const viewName = {
    front: t('Front', 'Mbele'), side: t('Side', 'Pembeni'), back: t('Back', 'Nyuma'),
    quarter: t('Front three-quarter', 'Robo tatu ya mbele'), rear: t('Back three-quarter', 'Robo tatu ya nyuma'),
  }[view]
  const pressed = (on: boolean) => cn(on && '!border-primary !bg-primary-container !text-on-primary-container')
  const speeds: { id: GuideSpeed; label: string }[] = [{ id: 'slow', label: t('Slower', 'Polepole') }, { id: 'normal', label: t('Normal', 'Kawaida') }, { id: 'fast', label: t('Faster', 'Haraka') }]
  // With its own Replay and Pause the row is full, so the two turn buttons show their icon only.
  const wide = playing !== undefined
  const rotate = (label: string, deg: number) => (
    <>
      <IconButton icon={Rotate3d} label={label} onClick={(e) => spin(deg, e)} className={cn('!border-outline', wide && 'sm:hidden', deg < 0 && '[&>svg]:-scale-x-100')} />
      {wide && <Button variant="secondary" size="sm" icon={Rotate3d} onClick={(e) => spin(deg, e)} className={cn('hidden sm:inline-flex', deg < 0 && '[&>svg]:-scale-x-100')}>{label}</Button>}
    </>
  )

  return (
    <div className="flex flex-col gap-step-2 min-w-0">
      <div className="overflow-hidden rounded-media border border-outline-variant bg-white">
        <div ref={box} className={className} />
        {/* Labels go under the picture: laid over it, they would cover the figure on a small screen. */}
        {children && <div className={CAPTION}>{children}</div>}
      </div>
      <div role="group" aria-label={t('Guide view and speed', 'Mwonekano na kasi ya mwongozo')} className="flex flex-wrap items-center gap-step-2">
        {/* With reduced motion the figure waits in its key pose: the movement plays when asked for, and can be sent back. */}
        {reduced && (allowed
          ? <Button variant="secondary" size="sm" icon={Square} onClick={() => setAllowed(false)}>{t('Stop movement', 'Simamisha mwendo')}</Button>
          : <Button size="sm" icon={Play} onClick={() => setAllowed(true)}>{t('Play movement', 'Onyesha mwendo')}</Button>)}
        <Button variant="secondary" size="sm" aria-pressed={view === 'front'} className={pressed(view === 'front')} onClick={(e) => face(0, e)}>{t('Front', 'Mbele')}</Button>
        <Button variant="secondary" size="sm" aria-pressed={view === 'side'} className={pressed(view === 'side')} onClick={(e) => face(90, e)}>{t('Side', 'Pembeni')}</Button>
        {rotate(t('Rotate left', 'Zungusha kushoto'), 30)}
        {rotate(t('Rotate right', 'Zungusha kulia'), -30)}
        {/* One control, three steps. The one in use is marked, and said aloud when it changes. */}
        <div role="group" aria-label={t('Speed of the movement', 'Kasi ya mwendo')} className="inline-flex">
          {speeds.map((o) => (
            <Button key={o.id} variant="secondary" size="sm" aria-pressed={speed === o.id} onClick={() => setPrefs({ guideSpeed: o.id })}
              className={cn('!px-step-3 -ml-px first:ml-0 !rounded-none first:!rounded-l-control last:!rounded-r-control', speed === o.id && 'relative', pressed(speed === o.id))}>{o.label}</Button>
          ))}
        </div>
        {replay && <Button variant="secondary" size="sm" icon={RotateCcw} onClick={again}>{t('Replay', 'Rudia')}</Button>}
        {playing === undefined && (!reduced || allowed) && (
          <Button variant="secondary" size="sm" icon={self ? Pause : Play} onClick={() => setSelf(!self)}>{self ? t('Pause', 'Sitisha') : t('Play', 'Cheza')}</Button>
        )}
        <p className="sr-only" aria-live="polite">{t('View', 'Mwonekano')}: {viewName}. {t('Speed', 'Kasi')}: {speeds.find((o) => o.id === speed)?.label ?? speeds[1].label}.</p>
      </div>
    </div>
  )
}
