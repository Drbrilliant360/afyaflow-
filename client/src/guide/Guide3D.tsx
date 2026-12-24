/** The canvas, its scrubber and its view controls. Loaded only when a page shows the guide; see ExerciseGuide. */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { CaretsToAxisDashedVertical as MirrorIcon, Hand, Pause, Play, Rotate3d, RotateCcw, Scan, Square } from 'lucide-react'
import { useStore } from '../store'
import { pick, useT } from '../lib/i18n'
import { Button, cn, IconButton, Pill } from '../ui'
import { CLIP_INFO, GUIDE_TEMPO, type ClipId, type GuideSpeed } from './catalog'
import { CLIPS, type Phase } from './clips'
import { CAPTION, HINT, STRIP, type GuideProps } from './ExerciseGuide'
import { attachHands } from './hands'
import { GuideStage } from './stage'

type View = 'front' | 'side' | 'back' | 'quarter' | 'rear'
/** Names a camera angle, so the pressed button and the spoken status match what is on screen. */
const viewAt = (deg: number): View => {
  const near = (a: number) => Math.abs(((deg - a + 540) % 360) - 180) <= 12
  return near(0) ? 'front' : near(90) || near(270) ? 'side' : near(180) ? 'back' : deg < 90 || deg > 270 ? 'quarter' : 'rear'
}
const osReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** The named part of the movement a moment falls in, or -1 when the clip names none. */
const partAt = (phases: Phase[] | undefined, seconds: number) => {
  if (!phases?.length) return -1
  let i = 0
  while (i < phases.length - 1 && phases[i + 1].at <= seconds) i++
  return i
}
/** The keys that move a slider. */
const SLIDER_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'])

export default function Guide3D({ clip, intro, bare = false, once = false, playing, restart = 0, replay = true, onTempo, onFail, className, children }: GuideProps & { onFail: () => void }) {
  const t = useT()
  const lang = useStore((s) => s.lang)
  const reduced = useStore((s) => s.prefs.reducedMotion) || osReduced()
  const speed = useStore((s) => s.prefs.guideSpeed), mirror = useStore((s) => s.prefs.guideMirror), setPrefs = useStore((s) => s.setPrefs)
  const box = useRef<HTMLDivElement>(null), slider = useRef<HTMLInputElement>(null)
  const stage = useRef<GuideStage | null>(null)
  const helpId = useId()
  const [self, setSelf] = useState(true)
  // With reduced motion the figure waits in its key pose until the person asks for the movement.
  const [allowed, setAllowed] = useState(false)
  const [view, setView] = useState<View>('quarter')
  const [zoom, setZoom] = useState(1)
  const [part, setPart] = useState(0)
  // While someone has hold of the scrubber: the moment they have put it at, to the tenth of a second.
  const [put, setPut] = useState<number | null>(null)
  // The hint is for someone who has never handled the figure. `gone` keeps its line, so nothing below jumps when it goes.
  const [hint, setHint] = useState<'show' | 'gone' | 'never'>(() => (useStore.getState().prefs.guideHintSeen ? 'never' : 'show'))
  // A greeting plays once in place of the movement, then gives way to it. Not with reduced motion, and not once another movement is asked for.
  const [greeting, setGreeting] = useState(() => !!intro && !reduced)
  const showing: ClipId = greeting && intro && !reduced ? intro : clip
  const info = CLIP_INFO[showing], phases = CLIPS[showing].phases, duration = CLIPS[showing].duration
  /** The guide runs its own playback, with its own Pause. In a session, the session's Pause governs. */
  const own = playing === undefined
  const moving = (playing ?? self) && (!reduced || allowed)
  const canToggle = own && (!reduced || allowed)
  const live = useRef({ clip: showing, moving, reduced, mirror, canToggle, greeting, once })
  live.current = { clip: showing, moving, reduced, mirror, canToggle, greeting, once }
  const scrub = useRef<{ was: boolean } | null>(null)
  const shownPart = useRef(0)
  const letGo = useRef<(() => void) | null>(null)
  const hinting = useRef(hint === 'show')

  /** Tells the rest of the controls where the camera has come to rest. Called when a hand lets go, never on every frame. */
  const report = (s: GuideStage) => { setView(viewAt(s.heading)); setZoom(Math.round(s.zoom * 10) / 10) }

  useEffect(() => {
    const host = box.current!
    const canvas = document.createElement('canvas')
    // Up and down still scrolls the page; across turns the figure. The focus ring is drawn inside the frame, which clips anything outside it.
    canvas.className = bare ? 'block w-full h-full' : 'block w-full h-full touch-pan-y select-none [-webkit-touch-callout:none] cursor-grab active:cursor-grabbing focus-visible:outline-offset-[-3px]'
    canvas.setAttribute('role', 'img')
    if (!bare) canvas.tabIndex = 0
    host.prepend(canvas)
    let s: GuideStage
    try { s = new GuideStage(canvas, live.current.clip, () => live.current.reduced) } catch { canvas.remove(); onFail(); return }
    stage.current = s
    // In development only: lets an automated check read the clip clock and the camera.
    if (import.meta.env.DEV) (canvas as HTMLCanvasElement & { __guide?: GuideStage }).__guide = s
    // The scrubber follows the movement without a render on every frame; only a change of phase is state.
    s.onTime = (seconds) => {
      if (slider.current && !scrub.current) slider.current.value = String(seconds)
      const i = partAt(CLIPS[s.clipId].phases, seconds)
      if (i !== shownPart.current) { shownPart.current = i; setPart(i) }
    }
    s.onRest = () => report(s)
    // At the end of its one time through, a greeting gives way to the movement, and a movement asked for once stands at rest.
    s.onLoop = () => { if (live.current.greeting) setGreeting(false); else if (live.current.once) { s.pause(); s.setTime(0); setSelf(false) } }
    if (live.current.moving) s.play(); else s.setTime(s.poster)
    report(s)
    // A bare picture is only looked at: nothing to drag, tap or focus.
    const detach = bare ? () => {} : attachHands(canvas, s, {
      mirrored: () => live.current.mirror,
      tap: () => { if (!live.current.canToggle) return false; setSelf((on) => !on); return true },
      // The first time the picture is handled, on any screen, the hint has done its job and is not shown again.
      used: () => { if (!hinting.current) return; hinting.current = false; setHint('gone'); useStore.getState().setPrefs({ guideHintSeen: true }) },
      settled: () => report(s),
    })
    return () => { detach(); letGo.current?.(); stage.current = null; s.dispose(); canvas.remove() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const canvas = box.current?.querySelector('canvas')
    canvas?.setAttribute('aria-label', `${t('Animated guide', 'Mwongozo wa michoro hai')}: ${pick(lang, info.name)}. ${pick(lang, info.shows)}`)
    if (!bare) canvas?.setAttribute('aria-describedby', helpId)
  }, [info, lang, t, helpId, bare])
  // As in a mirror: the whole picture is turned over, so the figure's left is drawn on the left.
  useEffect(() => { box.current?.querySelector('canvas')?.classList.toggle('-scale-x-100', mirror) }, [mirror])
  // A new step or a replay starts the movement again from the top.
  const first = useRef(true)
  useEffect(() => {
    const s = stage.current
    if (!s) return
    if (first.current) { first.current = false; return }
    s.setClip(showing)
    s.setTime(live.current.moving ? 0 : s.poster)
    report(s)
    // The line a dismissed hint was keeping is given up now, while the picture is changing anyway.
    setHint((h) => (h === 'gone' ? 'never' : h))
  }, [showing, restart]) // eslint-disable-line react-hooks/exhaustive-deps
  // Choosing another movement ends a greeting that was still playing.
  const asked = useRef(clip)
  useEffect(() => { if (asked.current !== clip) { asked.current = clip; setGreeting(false) } }, [clip])
  // When the movement runs again, a moment that was held on screen gives way to the clock.
  useEffect(() => { const s = stage.current; if (!s) return; if (moving) { s.peek(null); s.play() } else s.pause() }, [moving])
  // With reduced motion, a movement that was stopped goes back to its key pose.
  useEffect(() => { const s = stage.current; if (s && reduced && !allowed) s.setTime(s.poster) }, [reduced, allowed])
  // The speed is the person's own setting, remembered on this device. Whoever listens (the session's music) is told.
  const tempo = GUIDE_TEMPO[speed] ?? 1
  useEffect(() => { if (stage.current) stage.current.tempo = tempo; onTempo?.(tempo) }, [tempo]) // eslint-disable-line react-hooks/exhaustive-deps

  // A click eases the camera round. A key press cuts straight to the new view: `detail` is 0 for a click made from the keyboard.
  const face = (deg: number, e: MouseEvent) => { const s = stage.current; if (!s) return; s.turnTo(deg, e.detail === 0); report(s) }
  // In the mirror a turn runs the other way, so "left" stays left on the screen.
  const spin = (deg: number, e: MouseEvent) => { const s = stage.current; if (!s) return; s.turnBy(mirror ? -deg : deg, e.detail === 0); report(s) }
  const home = (e: MouseEvent) => { const s = stage.current; if (!s) return; s.resetView(e.detail === 0); setView(viewAt(s.heading)); setZoom(1) }
  // Replay starts the movement from the top; with reduced motion and no movement asked for, it stays on the key pose.
  const again = () => { const s = stage.current; s?.setTime(reduced && !allowed ? s.poster : 0); if (own) setSelf(true) }

  // ---- the scrubber: taking hold pauses, moving it shows that moment, letting go carries on ----
  const hold = () => { const s = stage.current; if (!s || scrub.current) return; scrub.current = { was: s.playing }; if (own) s.pause() }
  const show = (seconds: number) => {
    const s = stage.current
    if (!s) return
    // The guide's own clock is moved. A session's clock is not: the moment is only shown, and the session is left alone.
    if (own) s.setTime(seconds); else s.peek(seconds)
    setPut(Math.round(seconds * 10) / 10)
  }
  const release = () => {
    const s = stage.current, held = scrub.current
    scrub.current = null
    setPut(null)
    if (!s || !held) return
    if (own) { if (held.was && live.current.moving) s.play() } else if (s.playing) s.peek(null)
  }
  const grab = () => {
    hold()
    // The pointer may come up anywhere on the page.
    const done = () => { removeEventListener('pointerup', done, true); removeEventListener('pointercancel', done, true); letGo.current = null; release() }
    letGo.current?.()
    letGo.current = done
    addEventListener('pointerup', done, true); addEventListener('pointercancel', done, true)
  }
  const moved = (seconds: number) => { const loose = !scrub.current; if (loose) hold(); show(seconds); if (loose) release() }
  const keyDown = (e: KeyboardEvent) => { if (SLIDER_KEYS.has(e.key)) hold() }
  const keyUp = (e: KeyboardEvent) => { if (SLIDER_KEYS.has(e.key)) release() }

  const viewName = {
    front: t('Front', 'Mbele'), side: t('Side', 'Pembeni'), back: t('Back', 'Nyuma'),
    quarter: t('Front three-quarter', 'Robo tatu ya mbele'), rear: t('Back three-quarter', 'Robo tatu ya nyuma'),
  }[view]
  const speeds: { id: GuideSpeed; label: string }[] = [{ id: 'slow', label: t('Slower', 'Polepole') }, { id: 'normal', label: t('Normal', 'Kawaida') }, { id: 'fast', label: t('Faster', 'Haraka') }]
  // Each name once, in the order the movement meets them: a clip that changes sides goes through the same parts twice.
  const names = (phases ?? []).filter((p, i, all) => all.findIndex((q) => q.name.en === p.name.en) === i)
  const now = part >= 0 ? phases?.[part] : undefined
  // In the mirror the figure's left is its right.
  const sideName = now?.side ? ((now.side === 'L') !== mirror ? t('left', 'kushoto') : t('right', 'kulia')) : ''
  const partName = now ? [pick(lang, now.name), sideName].filter(Boolean).join(', ') : t('Continuous movement', 'Mwendo endelevu')
  const valueText = put === null ? partName : `${partName}: ${t(`${put.toFixed(1)} of ${duration.toFixed(1)} seconds`, `sekunde ${put.toFixed(1)} kati ya ${duration.toFixed(1)}`)}`
  const coarse = matchMedia('(pointer: coarse)').matches
  // The key that turns the wheel into a zoom: Command on a Mac, Ctrl elsewhere (either works everywhere).
  const zoomKey = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'
  const pressed = (on: boolean) => cn(on && '!border-primary !bg-primary-container !text-on-primary-container')
  // Front and Side take what room is left on their row; in a wide row every control keeps its own width.
  const stretch = 'grow [@container_(min-width:608px)]:grow-0'
  const viewButton = '!px-[6px] [@container_(min-width:608px)]:!px-step-2'
  // Ends a row. It has no height and no margin, so it adds no space of its own.
  const rowBreak = 'basis-full h-0 !mt-0'
  // Reset and Mirror are named in words where there is room for a row of their own, and shrink to their icon beside the others.
  const iconOnly = '[@container_(min-width:284px)]:grow-0 [@container_(min-width:284px)]:w-[44px] [@container_(min-width:284px)]:!px-0'

  if (bare) return <div ref={box} className={className} />
  return (
    <div className="flex flex-col gap-step-2 min-w-0">
      <div className="overflow-hidden rounded-media border border-outline-variant bg-white">
        <div ref={box} className={className} />
        <p id={helpId} hidden>
          {t(`Drag to turn, pinch or hold ${zoomKey} and scroll to zoom, double tap to reset. Keys: Left and Right arrows turn, plus and minus zoom, Home resets the view.`, `Buruta kuzungusha, bana au shikilia ${zoomKey} na usogeze kukuza, gusa mara mbili kurudisha. Vitufe: mishale ya kushoto na kulia huzungusha, kujumlisha na kutoa hukuza, Home hurudisha mwonekano.`)}
          {own && ` ${t('Space or a tap pauses and plays the movement.', 'Space au mguso husitisha na kucheza mwendo.')}`}
        </p>
        {/* Labels go under the picture: laid over it, they would cover the figure on a small screen. */}
        <div className={STRIP}>
          <div className="min-h-[24px] flex flex-wrap items-center justify-between gap-x-step-2 gap-y-step-1">
            <p className="flex flex-wrap items-center font-label text-label-small text-on-surface-variant">
              {names.length === 0 ? <span className="px-step-1">{t('Continuous movement', 'Mwendo endelevu')}</span> : names.map((p, i) => (
                <span key={p.name.en} className="inline-flex items-center">
                  {i > 0 && <span aria-hidden className="px-[2px]">·</span>}
                  <span data-current={now?.name.en === p.name.en || undefined} className={cn('px-step-1 rounded-tick', now?.name.en === p.name.en && 'bg-primary-container text-on-primary-container')}>{pick(lang, p.name)}</span>
                </span>
              ))}
            </p>
            {mirror && <Pill icon={MirrorIcon}>{t('Mirror view', 'Mwonekano wa kioo')}</Pill>}
          </div>
          <div className="flex items-center gap-step-2">
            {canToggle && <IconButton icon={self ? Pause : Play} label={self ? t('Pause', 'Sitisha') : t('Play', 'Cheza')} onClick={() => setSelf(!self)} />}
            <input ref={slider} type="range" min={0} max={duration} step={0.05} defaultValue={0} className="flex-1 min-w-0 h-11 accent-primary"
              aria-label={t('Position in the movement', 'Mahali kwenye mwendo')} aria-valuetext={valueText}
              onPointerDown={grab} onChange={(e) => moved(Number(e.target.value))} onKeyDown={keyDown} onKeyUp={keyUp} onBlur={release} />
            {replay && <IconButton icon={RotateCcw} label={t('Replay', 'Rudia')} onClick={again} />}
          </div>
          {hint !== 'never' && (
            <p data-hint className={cn(HINT, 'transition-opacity duration-200 ease-out motion-reduce:transition-none', hint === 'gone' && 'opacity-0')} aria-hidden={hint === 'gone'}>
              <Hand className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden />
              {coarse ? t('Drag to turn · pinch to zoom', 'Buruta kuzungusha · bana kukuza') : t(`Drag to turn · ${zoomKey} + scroll to zoom`, `Buruta kuzungusha · ${zoomKey} + gurudumu kukuza`)}
            </p>
          )}
        </div>
        {children && <div className={CAPTION}>{children}</div>}
      </div>
      {/*
        The controls arrange themselves by the room they are given, not by the width of the screen. Under 284 px (a dialog
        on a small phone) three rows: views, Reset and Mirror in words, speed. Up to 608 px two rows: views with Reset,
        then Mirror with speed. From there one row. The loading placeholder in ExerciseGuide keeps the same heights.
      */}
      <div role="group" aria-label={t('Guide view and speed', 'Mwonekano na kasi ya mwongozo')} className="[container-type:inline-size]">
        <div className="flex flex-wrap items-center -mt-step-1 gap-x-step-1 [&>*]:mt-step-1 [@container_(min-width:608px)]:gap-x-step-2">
          {/* With reduced motion the figure waits in its key pose: the movement plays when asked for, and can be sent back. */}
          {reduced && (
            <span className="flex basis-full [@container_(min-width:800px)]:basis-auto">
              {allowed
                ? <Button variant="secondary" size="sm" icon={Square} onClick={() => setAllowed(false)}>{t('Stop movement', 'Simamisha mwendo')}</Button>
                : <Button variant="secondary" size="sm" icon={Play} onClick={() => setAllowed(true)}>{t('Play movement', 'Onyesha mwendo')}</Button>}
            </span>
          )}
          {/* Dragging the picture does all of this; the buttons do the same from the keyboard, and show where the view is. */}
          <Button variant="secondary" size="sm" aria-pressed={view === 'front'} className={cn(viewButton, stretch, pressed(view === 'front'))} onClick={(e) => face(0, e)}>{t('Front', 'Mbele')}</Button>
          <Button variant="secondary" size="sm" aria-pressed={view === 'side'} className={cn(viewButton, stretch, pressed(view === 'side'))} onClick={(e) => face(90, e)}>{t('Side', 'Pembeni')}</Button>
          <IconButton icon={Rotate3d} label={t('Rotate left', 'Zungusha kushoto')} onClick={(e) => spin(30, e)} className="!border-outline" />
          <IconButton icon={Rotate3d} label={t('Rotate right', 'Zungusha kulia')} onClick={(e) => spin(-30, e)} className="!border-outline [&>svg]:-scale-x-100" />
          <span aria-hidden className={cn(rowBreak, '[@container_(min-width:284px)]:hidden')} />
          <Button variant="secondary" size="sm" icon={Scan} aria-label={t('Reset view', 'Rudisha mwonekano')} title={t('Reset view', 'Rudisha mwonekano')} className={cn('grow !px-step-2', iconOnly)} onClick={home}>
            <span className="[@container_(min-width:284px)]:sr-only">{t('Reset', 'Rudisha')}</span>
          </Button>
          <span aria-hidden className={cn(rowBreak, 'hidden [@container_(min-width:284px)]:block [@container_(min-width:608px)]:hidden')} />
          <Button variant="secondary" size="sm" icon={MirrorIcon} aria-pressed={mirror} aria-label={t('Mirror view', 'Mwonekano wa kioo')} title={t('Mirror view', 'Mwonekano wa kioo')}
            className={cn('grow !px-step-2', iconOnly, pressed(mirror))} onClick={() => setPrefs({ guideMirror: !mirror })}>
            <span className="[@container_(min-width:284px)]:sr-only">{t('Mirror', 'Kioo')}</span>
          </Button>
          {/* One control, three steps. The one in use is marked, and said aloud when it changes. */}
          <div role="group" aria-label={t('Speed of the movement', 'Kasi ya mwendo')} className={cn('inline-flex', stretch)}>
            {speeds.map((o) => (
              <Button key={o.id} variant="secondary" size="sm" aria-pressed={speed === o.id} title={`${o.label} (${GUIDE_TEMPO[o.id]}×)`} onClick={() => setPrefs({ guideSpeed: o.id })}
                className={cn('flex-1 !px-step-2 [@container_(min-width:608px)]:!px-step-3 -ml-px first:ml-0 !rounded-none first:!rounded-l-control last:!rounded-r-control', speed === o.id && 'relative', pressed(speed === o.id))}>{o.label}</Button>
            ))}
          </div>
        </div>
      </div>
      {/* Each part is said when it changes, and only that part. */}
      <p className="sr-only" aria-live="polite">
        <span>{t('View', 'Mwonekano')}: {viewName}{zoom > 1 ? `, ${t(`enlarged ${zoom} times`, `umekuzwa mara ${zoom}`)}` : ''}. </span>
        <span>{t('Speed', 'Kasi')}: {speeds.find((o) => o.id === speed)?.label ?? speeds[1].label}. </span>
        <span>{mirror ? t('Mirror view on: left and right are swapped.', 'Mwonekano wa kioo umewashwa: kushoto na kulia vimebadilishana.') : t('Mirror view off.', 'Mwonekano wa kioo umezimwa.')}</span>
      </p>
    </div>
  )
}
