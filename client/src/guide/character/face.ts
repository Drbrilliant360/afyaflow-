/**
 * The face that moves: eyes that blink and turn, brows and a mouth that ease between a calm look, a smile and
 * the look of effort. Each part is a small surface laid on the head; when it changes, only its points are worked out again.
 */
import { MathUtils, Mesh, Vector3, type Color, type Object3D } from 'three'
import { hex, lerp, Live, shade, smooth, type Point } from './build'
import { EYE, EYE_BED, onFace, skinAt } from './head'
import { TONE, type Kit } from './kit'
import type { Face, Mood } from '../rig'

/** What a mood does to the face: mouth corners, width and opening, lip fullness, how far the lower lids rise, and the brows. Lengths in metres. */
interface Look { corner: number; wide: number; gap: number; full: number; squint: number; brow: number; inner: number }
const LOOKS: Record<Mood, Look> = {
  calm: { corner: 0.001, wide: 0, gap: 0, full: 1, squint: 0, brow: 0, inner: 0 },
  smile: { corner: 0.0046, wide: 0.0024, gap: 0, full: 0.9, squint: 0.8, brow: 0.001, inner: 0.0006 },
  // Lips parted on the breath out, brows drawn a little together: working, not straining.
  effort: { corner: 0.0002, wide: -0.0012, gap: 0.0024, full: 0.95, squint: 0.35, brow: -0.0008, inner: -0.0012 },
}
const MOODS = Object.keys(LOOKS) as Mood[], FIELDS = Object.keys(LOOKS.calm) as (keyof Look)[]

// The eye, measured on the eyeball: half its width as an angle, how far the lids' skin runs past the corners, and the layers from the white outward.
const HALF = 0.0153 / EYE.r, PAST = 1.5, WHITE = EYE.r, IRIS = EYE.r + 0.0004, GLINT = EYE.r + 0.0008, LID = EYE.r + 0.0012
const IRIS_RINGS = [0, 0.003, 0.0036, 0.0059, 0.007], GAZE = { yaw: 20, up: 14, down: 16 }
const MOUTH_Y = 0.036, MOUTH_HALF = 0.023, UPPER_LIP = 0.0078, LOWER_LIP = 0.0102
const BLINK = { close: 0.05, hold: 0.02, open: 0.06 }

const forward = new Vector3(), right = new Vector3(), up = new Vector3(), target = new Vector3()
const arch = (s: number, power: number, round: number) => Math.max(0, 1 - Math.abs(s) ** power) ** round

/** The edges of the open left eye at `s` (-1 at the inner corner, 1 at the outer), as heights on the eyeball. */
function lidEdges(s: number, blink: number, squint: number) {
  const c = MathUtils.clamp(s, -1, 1), corner = 0.0009 * c * (1 - smooth(1, PAST, Math.abs(s)))
  const upper = corner + 0.0071 * arch(c, 2.3, 0.8) * (1 - 0.1 * c * (1 - c * c)), lower = corner - 0.005 * arch(c, 2.2, 0.85) * (1 + 0.12 * c * (1 - c * c))
  // Closed, the lids meet low on the eye. A smile lifts the lower lid a little.
  const shut = lerp(lower, corner, 0.3), lift = 0.0011 * squint * arch(c, 2, 1)
  return { corner, upper: lerp(upper - 0.0004 * squint * arch(c, 2, 1), shut + 0.0001, blink), lower: lerp(lower + lift, shut, blink * 0.9) }
}
/** A point on or near the left eyeball: `angle` to the side, `height` up it, `far` from its middle. */
function fromEye(angle: number, height: number, far: number, out: Vector3) {
  const tilt = height / EYE.r
  return out.set(EYE.x + far * Math.sin(angle) * Math.cos(tilt), EYE.y + far * Math.sin(tilt), EYE.z + far * Math.cos(angle) * Math.cos(tilt))
}

export function buildFace(head: Object3D, kit: Kit): Face {
  const live = new Live()
  const { skin } = TONE, lash = hex(0x1b1411), browTint = hex(0x261a15), lipUpper = hex(0x6b382f), lipLower = hex(0x83473c), mouthDark = hex(0x2e1612)
  const mirrored = (point: Point): Point => (u, v, out) => { point(u, v, out); out.x = -out.x }
  /** A grid for the left of the face and its mirror image for the right. */
  const pair = (nu: number, nv: number, paint: Color | ((u: number, v: number) => Color), flip = false) => [live.grid(nu, nv, paint, flip), live.grid(nu, nv, paint, !flip)]
  const fillPair = (ids: number[], left: Point, rightSide: Point = left) => { live.fill(ids[0], left); live.fill(ids[1], mirrored(rightSide)) }

  // ---- grids ----
  const across = (u: number) => lerp(-PAST, PAST, u), spot = new Vector3()
  const lid = (upperLid: boolean, blink: number, squint: number): Point => (u, v, out) => {
    const s = across(u), edges = lidEdges(s, blink, squint), reach = Math.sqrt(Math.max(0, 1 - (s / PAST) ** 2))
    const edge = upperLid ? edges.upper : edges.lower, rim = edges.corner + (upperLid ? 0.0165 : -0.0125) * reach
    const height = lerp(edge, rim, v ** 1.15)
    // The lid has the thickness of its edge at the lashes. Past where the open eye ends it thins away into the skin over the eyeball:
    // above the eye that is the fold of the lid, which stays where it is when the lid comes down.
    const wide = lidEdges(s, 0, 0), past = upperLid ? smooth(wide.upper + 0.0008, wide.upper + 0.0045, height) : smooth(wide.lower - 0.0006, wide.lower - 0.004, height)
    fromEye(s * HALF, height, lerp(LID, EYE_BED - 0.0005, Math.max(past, smooth(1, PAST, Math.abs(s)))) + (upperLid && v < 0.3 ? 0.0004 : 0), out)
  }
  const whites = pair(12, 4, (u, v) => shade(TONE.white, (1 - 0.22 * smooth(0.5, 1, v)) * (1 - 0.14 * Math.abs(u * 2 - 1) ** 3)))
  const irises = pair(16, IRIS_RINGS.length - 1, (_, v) => { const ring = Math.round(v * (IRIS_RINGS.length - 1)); return ring < 2 ? TONE.pupil : ring === 2 ? shade(TONE.iris, 1.15) : ring === 3 ? TONE.iris : shade(TONE.iris, 0.55) }, true)
  const glints = pair(8, 1, hex(0xffffff), true)
  // The lids take the colour of the skin they lie on, so their rims do not show.
  const lidSkin = (upperLid: boolean, u: number, v: number) => { lid(upperLid, 0, 0)(u, v, spot); return skinAt(spot) }
  const upperLids = pair(16, 6, (u, v) => (v < 0.3 && Math.abs(across(u)) < 1.04 ? lash : shade(lidSkin(true, u, v), v < 0.4 ? 0.86 : 1)))
  const lowerLids = pair(16, 4, (u, v) => shade(lidSkin(false, u, v), v < 0.1 && Math.abs(across(u)) < 1 ? 0.74 : 1), true)
  const brows = pair(10, 2, browTint)
  const lipTint = (base: Color) => (_: number, v: number) => base.clone().lerp(skin, 0.5 * smooth(0.55, 1, v)).multiplyScalar(lerp(0.86, 1, smooth(0, 0.4, v)))
  const upperLip = live.grid(18, 3, lipTint(lipUpper)), lowerLip = live.grid(18, 3, lipTint(lipLower), true), mouthLine = live.grid(18, 2, mouthDark)
  live.seal()
  const mesh = new Mesh(kit.keep(live.geometry), kit.skin)
  mesh.name = 'face'
  // Its parts move about inside the head's outline, so it is always drawn with the head.
  mesh.frustumCulled = false
  head.add(mesh)

  // ---- shapes ----
  const white: Point = (u, v, out) => {
    const s = lerp(-1.04, 1.04, u), edges = lidEdges(s, 0, 0)
    fromEye(s * HALF, lerp(edges.lower - 0.0004, edges.upper + 0.0004, v), WHITE, out)
  }
  /** A disc on the eyeball round the direction the eye looks: `rings` are the distances of its circles from the middle. */
  const disc = (yaw: number, pitch: number, rings: number[], far: number, dx = 0, dy = 0): Point => (u, v, out) => {
    forward.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    right.set(Math.cos(yaw), 0, -Math.sin(yaw)); up.crossVectors(forward, right)
    forward.addScaledVector(right, dx / EYE.r).addScaledVector(up, dy / EYE.r).normalize()
    const ring = rings[Math.round(v * (rings.length - 1))] / EYE.r, turn = u * Math.PI * 2
    out.copy(forward).multiplyScalar(Math.cos(ring)).addScaledVector(right, Math.sin(ring) * Math.cos(turn)).addScaledVector(up, Math.sin(ring) * Math.sin(turn)).multiplyScalar(far).add(EYE_AT)
  }
  const brow = (look: Look): Point => (u, v, out) => {
    const centre = 0.1195 + 0.0034 * (4 * u * (1 - u)) ** 0.85 - 0.0026 * u ** 2.2 + look.brow + look.inner * (1 - u) ** 2
    const thick = 0.0027 * (1 - 0.66 * u ** 1.6) * (0.6 + 0.4 * smooth(0, 0.14, u))
    onFace(lerp(0.0125, 0.051, u), centre + (v * 2 - 1) * thick, 0.0007 + 0.0006 * Math.sin(Math.PI * v), out)
  }
  const mouth = (look: Look) => {
    const half = MOUTH_HALF + look.wide
    const seam = (s: number) => MOUTH_Y + look.corner * Math.abs(s) ** 1.7 - 0.0006 * (1 - s * s), parted = (s: number) => (look.gap / 2) * arch(s, 2, 0.8)
    const upper: Point = (u, v, out) => {
      const s = u * 2 - 1, from = seam(s) + parted(s), to = from + UPPER_LIP * look.full * arch(s, 2.6, 0.7) * (1 - 0.17 * Math.exp(-((s / 0.11) ** 2)))
      onFace(s * half, lerp(from, to, v), 0.0006 + 0.0022 * Math.sin(Math.PI * v ** 0.8) * arch(s, 3, 1), out)
    }
    const lower: Point = (u, v, out) => {
      const s = u * 2 - 1, from = seam(s) - parted(s), to = from - LOWER_LIP * look.full * arch(s, 2.2, 0.62)
      onFace(s * half, lerp(from, to, v), 0.0006 + 0.003 * Math.sin(Math.PI * v ** 0.8) * arch(s, 3, 1), out)
    }
    // The line where the lips meet, or the dark between them when they part. It ends in a small shadow at each corner.
    const line: Point = (u, v, out) => {
      const s = u * 2 - 1, margin = 0.0005 * arch(s, 6, 0.5)
      onFace(s * (half - 0.0004), lerp(seam(s) - parted(s) - margin, seam(s) + parted(s) + margin, v), 0.0009 - 0.0005 * arch(s, 2, 1) * Math.min(1, look.gap / 0.001), out)
    }
    live.fill(upperLip, upper); live.fill(lowerLip, lower); live.fill(mouthLine, line)
  }

  // ---- state ----
  const weight: Record<Mood, number> = { calm: 0, smile: 1, effort: 0 }
  const look: Look = { ...LOOKS.smile }, drawn: Look = { ...LOOKS.smile, corner: NaN }, shown = { blink: -1, squint: -1, yaw: 9, pitch: 9 }
  let blinkIn = 3 + 3 * Math.random(), blinkAt = -1, yaw = 0, pitch = 0, glanceIn = 2, glanceYaw = 0, glancePitch = 0

  const draw = (blink: number) => {
    let changed = false
    for (const k of FIELDS) if (!(Math.abs(look[k] - drawn[k]) < 1e-5)) { drawn[k] = look[k]; changed = true }
    if (changed) { mouth(look); fillPair(brows, brow(look)) }
    if (Math.abs(blink - shown.blink) > 1e-3 || Math.abs(look.squint - shown.squint) > 1e-3) {
      shown.blink = blink; shown.squint = look.squint
      fillPair(upperLids, lid(true, blink, look.squint)); fillPair(lowerLids, lid(false, blink, look.squint))
    }
    if (Math.abs(yaw - shown.yaw) > 1e-4 || Math.abs(pitch - shown.pitch) > 1e-4) {
      shown.yaw = yaw; shown.pitch = pitch
      // Both eyes look the same way. The right eye is drawn as the mirror of the left, so its turn is mirrored first.
      fillPair(irises, disc(yaw, pitch, IRIS_RINGS, IRIS), disc(-yaw, pitch, IRIS_RINGS, IRIS))
      fillPair(glints, disc(yaw, pitch, [0, 0.0013], GLINT, 0.0021, 0.0023), disc(-yaw, pitch, [0, 0.0013], GLINT, -0.0021, 0.0023))
    }
  }
  fillPair(whites, white)
  draw(0)

  return {
    update(dt, { gaze = null, mood = 'smile', still = false }) {
      // Mood: the brows and the mouth ease across in about a third of a second.
      const ease = still ? 1 : 1 - Math.exp(-dt / 0.12)
      for (const m of MOODS) weight[m] += ((m === mood ? 1 : 0) - weight[m]) * ease
      for (const k of FIELDS) { look[k] = 0; for (const m of MOODS) look[k] += weight[m] * LOOKS[m][k] }

      // Blinks come at their own uneven pace.
      let blink = 0
      if (still) { blinkAt = -1 } else {
        if (blinkAt < 0 && (blinkIn -= dt) <= 0) { blinkAt = 0; blinkIn = 3 + 3 * Math.random() } else if (blinkAt >= 0) blinkAt += dt
        if (blinkAt >= BLINK.close + BLINK.hold + BLINK.open) blinkAt = -1
        if (blinkAt >= 0) blink = blinkAt < BLINK.close ? smooth(0, BLINK.close, blinkAt) : 1 - smooth(BLINK.close + BLINK.hold, BLINK.close + BLINK.hold + BLINK.open, blinkAt)
      }

      // The eyes turn toward what they look at, as far as eyes do; past that they rest looking ahead.
      let wantYaw = 0, wantPitch = 0
      if (gaze && !still) {
        head.worldToLocal(target.copy(gaze)).sub(BETWEEN)
        const flat = Math.hypot(target.x, target.z), off = Math.acos(MathUtils.clamp(target.z / (target.length() || 1), -1, 1)) * MathUtils.RAD2DEG, keep = 1 - smooth(40, 75, off)
        wantYaw = MathUtils.clamp(Math.atan2(target.x, target.z) * MathUtils.RAD2DEG, -GAZE.yaw, GAZE.yaw) * keep
        wantPitch = MathUtils.clamp(Math.atan2(target.y, flat) * MathUtils.RAD2DEG, -GAZE.down, GAZE.up) * keep
        // Now and then the eyes shift a little, as eyes at rest do.
        if ((glanceIn -= dt) <= 0) { glanceIn = 1.4 + 2.2 * Math.random(); glanceYaw = (Math.random() - 0.5) * 3.2; glancePitch = (Math.random() - 0.5) * 2 }
        wantYaw += glanceYaw; wantPitch += glancePitch
      }
      const turn = still ? 1 : 1 - Math.exp(-dt / 0.07)
      yaw += (wantYaw * MathUtils.DEG2RAD - yaw) * turn
      pitch += (wantPitch * MathUtils.DEG2RAD - pitch) * turn
      draw(blink)
    },
  }
}
const EYE_AT = new Vector3(EYE.x, EYE.y, EYE.z), BETWEEN = new Vector3(0, EYE.y, EYE.z)
