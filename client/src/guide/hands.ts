/**
 * Hands on the picture: drag to turn it (and tilt it a little), pinch or Ctrl + wheel to zoom, tap, double tap,
 * and the keys that do the same for someone without a pointer. There is no React here: it drives the stage
 * directly and tells its host only what the rest of the page needs to hear.
 */
import type { GuideStage } from './stage'

export interface Hands {
  /** The picture is shown as in a mirror, so a turn has to run the other way to follow the hand. */
  mirrored: () => boolean
  /** A press and release in one place, or the Space key. Answers false where that does nothing (a session keeps its own Pause). */
  tap: () => boolean
  /** The person has handled the picture: the first-time hint has done its job. */
  used: () => void
  /** The hand let go, or a key or wheel step ended: the page may now say where the camera is. */
  settled: () => void
}

/** Degrees for each pixel dragged: round the figure, and up or down. */
const TURN = 0.45, RAISE = 0.22
/** How far a press may wander and still be a tap, and how far a drag must go up or down before it tilts, in pixels. */
const SLOP: Record<string, number> = { mouse: 4, pen: 6, touch: 10 }, RISE: Record<string, number> = { mouse: 10, pen: 14, touch: 24 }
/** A press held longer than this is not a tap. A second tap this soon and this near the first is a double tap. */
const TAP_MS = 700, DOUBLE = { ms: 320, px: 30 }
/**
 * A drag let go while still moving carries the turn on. "Still moving" means the hand moved within `fresh` ms of
 * letting go; the speed is taken over the last `span` ms. Both are wide enough for a phone that draws ten frames a second.
 */
const FLING = { fresh: 130, span: 220 }
/** One press of an arrow key, and of + or -. */
const KEY_TURN = 15, KEY_ZOOM = 1.25

export function attachHands(canvas: HTMLCanvasElement, stage: GuideStage, host: Hands) {
  const down = new Map<number, { x: number; y: number }>()
  let drag: { id: number; x: number; y: number; fromX: number; fromY: number; since: number; moved: boolean; rise: number; trail: [number, number][] } | null = null
  /** The distance between two fingers at their last move, while a pinch is on. */
  let pinch: number | null = null
  let lastTap: { x: number; y: number; at: number } | null = null
  let wheelRest = 0, spaceTaken = false

  const way = () => (host.mirrored() ? 1 : -1)
  /** Height in the picture, from -1 at its bottom edge to 1 at the top. */
  const heightAt = (clientY: number) => { const r = canvas.getBoundingClientRect(); return r.height ? 1 - (2 * (clientY - r.top)) / r.height : 0 }
  const spread = () => { const [a, b] = [...down.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }

  const press = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // A hand on the picture takes over from a turn that was still easing or coasting.
    stage.halt()
    down.set(e.pointerId, { x: e.clientX, y: e.clientY })
    try { canvas.setPointerCapture(e.pointerId) } catch { /* the pointer is already gone */ }
    if (down.size === 1) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, fromX: e.clientX, fromY: e.clientY, since: e.timeStamp, moved: false, rise: 0, trail: [] }
    else { drag = null; pinch = spread(); host.used() }
  }
  const move = (e: PointerEvent) => {
    const p = down.get(e.pointerId)
    if (!p) return
    p.x = e.clientX; p.y = e.clientY
    if (pinch !== null) {
      if (down.size < 2) return
      const now = spread(), [a, b] = [...down.values()]
      if (pinch > 0 && now > 0) stage.zoomBy(now / pinch, heightAt((a.y + b.y) / 2))
      pinch = now
      return
    }
    if (!drag || drag.id !== e.pointerId) return
    if (!drag.moved) {
      const slop = SLOP[e.pointerType] ?? 6, far = Math.hypot(e.clientX - drag.fromX, e.clientY - drag.fromY)
      if (far < slop) return
      // A finger going up or down is about to scroll the page (the browser takes the touch away a moment later): that is not a drag.
      if (e.pointerType === 'touch' && Math.abs(e.clientY - drag.fromY) > Math.abs(e.clientX - drag.fromX)) return
      // The drag is counted from where it left the slop, so the picture does not jump by the distance it took to be sure.
      drag.moved = true
      drag.x = drag.fromX + ((e.clientX - drag.fromX) * slop) / far; drag.y = drag.fromY + ((e.clientY - drag.fromY) * slop) / far
      drag.trail.push([drag.since, drag.x])
      host.used()
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y
    drag.x = e.clientX; drag.y = e.clientY
    drag.rise += dy
    // Dragging down looks from higher up, but only once the hand has clearly gone up or down.
    stage.orbit(way() * dx * TURN, Math.abs(drag.rise) > (RISE[e.pointerType] ?? 14) ? dy * RAISE : 0)
    drag.trail.push([e.timeStamp, e.clientX])
    if (drag.trail.length > 8) drag.trail.shift()
  }
  const release = (e: PointerEvent) => {
    if (!down.delete(e.pointerId)) return
    if (pinch !== null) {
      // When one finger of a pinch lifts, the other does not start dragging: that would jump.
      if (down.size < 2) { pinch = null; drag = null; host.settled() }
      return
    }
    const d = drag
    drag = null
    if (!d || d.id !== e.pointerId) return
    if (d.moved) {
      // The speed the hand had as it let go carries the turn on for a moment. A hand that had stopped leaves it where it is.
      const last = d.trail[d.trail.length - 1], from = d.trail.find(([at]) => e.timeStamp - at < FLING.span)
      if (last && from && e.timeStamp - last[0] < FLING.fresh && last[0] > from[0]) stage.coast((way() * (last[1] - from[1]) * TURN * 1000) / (last[0] - from[0]))
      host.settled()
      return
    }
    if (e.timeStamp - d.since > TAP_MS) return
    const twice = !!lastTap && e.timeStamp - lastTap.at < DOUBLE.ms && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < DOUBLE.px
    lastTap = twice ? null : { x: e.clientX, y: e.clientY, at: e.timeStamp }
    host.used()
    host.tap()
    // A double tap is two taps, so the movement ends up playing or paused as it was, and the view goes back to where it began.
    if (twice) { stage.resetView(); host.settled() }
  }
  /** The browser took the gesture for itself, to scroll the page. */
  const cancel = (e: PointerEvent) => {
    if (!down.delete(e.pointerId)) return
    const moved = drag?.moved || pinch !== null
    if (down.size < 2) pinch = null
    drag = null
    if (moved) host.settled()
  }
  const wheel = (e: WheelEvent) => {
    const key = e.ctrlKey || e.metaKey
    // A plain wheel belongs to the page, unless the picture has been clicked or has focus.
    if (!key && document.activeElement !== canvas) return
    const dy = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 300 : 1)
    if (!dy) return
    // A pinch on a trackpad arrives as Ctrl + wheel in steps of a few units; a mouse wheel in notches of about a hundred.
    const changed = stage.zoomBy(Math.exp(-dy * (key && Math.abs(dy) < 40 ? 0.012 : 0.0022)), heightAt(e.clientY))
    // At a limit a plain wheel goes back to scrolling the page. With the key held it must never zoom the whole browser page.
    if (changed || key) e.preventDefault()
    if (!changed) return
    host.used()
    window.clearTimeout(wheelRest)
    wheelRest = window.setTimeout(host.settled, 220)
  }
  const key = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const side = host.mirrored() ? -1 : 1
    if (e.key === ' ') {
      // Held down, Space would flick between playing and paused. Where it does nothing here, it scrolls the page as usual.
      if (!e.repeat) { spaceTaken = host.tap(); if (spaceTaken) host.used() }
      if (spaceTaken) e.preventDefault()
      return
    }
    // A key press goes straight there: nothing eases on the keyboard.
    if (e.key === 'ArrowLeft') stage.turnBy(side * KEY_TURN, true)
    else if (e.key === 'ArrowRight') stage.turnBy(-side * KEY_TURN, true)
    else if (e.key === '+' || e.key === '=') stage.zoomBy(KEY_ZOOM)
    else if (e.key === '-' || e.key === '_') stage.zoomBy(1 / KEY_ZOOM)
    else if (e.key === 'Home') stage.resetView(true)
    else return
    e.preventDefault()
    host.used()
    host.settled()
  }

  canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', cancel)
  canvas.addEventListener('wheel', wheel, { passive: false })
  canvas.addEventListener('keydown', key)
  return () => {
    window.clearTimeout(wheelRest)
    canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', release); canvas.removeEventListener('pointercancel', cancel)
    canvas.removeEventListener('wheel', wheel)
    canvas.removeEventListener('keydown', key)
  }
}
