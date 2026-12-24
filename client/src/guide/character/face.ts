/**
 * The face that moves: eyes that blink and turn, brows, cheeks and a mouth that ease between a calm look, a smile
 * and the look of effort. Each part is a small surface laid on the head; when it changes, only its points are worked out again.
 */
import { MathUtils, Mesh, Vector3, type Color, type Object3D } from 'three'
import { hex, lerp, Live, shade, smooth, type Point } from './build'
import { EYE, EYE_BED, onFace, skinAt } from './head'
import { TONE, type Kit } from './kit'
import type { Face, Mood } from '../rig'

/**
 * What a mood does to the face: how far the mouth corners lift, how much wider the mouth is and how far it opens,
 * how full the lips are, how far the lower lids and the cheeks rise, and where the brows sit. Lengths in metres.
 */
interface Look { corner: number; wide: number; gap: number; full: number; squint: number; cheek: number; brow: number; inner: number }
const LOOKS: Record<Mood, Look> = {
  // At rest the face is open and soft: the corners of the mouth turn up a little.
  calm: { corner: 0.0016, wide: 0.0004, gap: 0, full: 1, squint: 0.15, cheek: 0.15, brow: 0.0002, inner: 0.0003 },
  smile: { corner: 0.0056, wide: 0.0034, gap: 0, full: 0.93, squint: 0.9, cheek: 1, brow: 0.0011, inner: 0.0008 },
  // Concentration: lips parted on the breath out, eyes a little narrowed, brows level. Never a frown.
  effort: { corner: 0.001, wide: -0.0008, gap: 0.0022, full: 0.97, squint: 0.45, cheek: 0.1, brow: -0.0003, inner: -0.0005 },
}
const MOODS = Object.keys(LOOKS) as Mood[], FIELDS = Object.keys(LOOKS.calm) as (keyof Look)[]

// The eye, measured on the eyeball: half its width as an angle, how far the lids' skin runs past the corners, and the layers from the white outward.
const HALF = 0.0165 / EYE.r, PAST = 1.5, WHITE = EYE.r, IRIS = EYE.r + 0.0004, GLINT = EYE.r + 0.0008, LID = EYE.r + 0.0012
const IRIS_RINGS = [0, 0.0031, 0.0038, 0.0062, 0.0074], GAZE = { yaw: 20, up: 14, down: 16 }
const UPPER_ROWS = 8, LOWER_ROWS = 4
const MOUTH_Y = 0.036, MOUTH_HALF = 0.0225, UPPER_LIP = 0.0092, LOWER_LIP = 0.0112
const BLINK = { close: 0.05, hold: 0.02, open: 0.06 }

const forward = new Vector3(), right = new Vector3(), up = new Vector3(), target = new Vector3()
const arch = (s: number, power: number, round: number) => Math.max(0, 1 - Math.abs(s) ** power) ** round

/** The edges of the left eye at `s` (-1 at the inner corner, 1 at the outer), as heights on the eyeball. */
function lidEdges(s: number, blink: number, squint: number) {
  const c = MathUtils.clamp(s, -1, 1), corner = 0.0009 * c * (1 - smooth(1, PAST, Math.abs(s)))
  const upper = corner + 0.0084 * arch(c, 2.3, 0.8) * (1 - 0.1 * c * (1 - c * c)), lower = corner - 0.0057 * arch(c, 2.2, 0.85) * (1 + 0.12 * c * (1 - c * c))
  // Closed, the lids meet low on the eye. A smile lifts the lower lid a little.
  const shut = lerp(lower, corner, 0.3), lift = 0.0012 * squint * arch(c, 2, 1)
  return { corner, upper: lerp(upper - 0.0005 * squint * arch(c, 2, 1), shut + 0.0001, blink), lower: lerp(lower + lift, shut, blink * 0.9) }
}
/** A point on or near the left eyeball: `angle` to the side, `height` up it, `far` from its middle. */
function fromEye(angle: number, height: number, far: number, out: Vector3) {
  const tilt = height / EYE.r
  return out.set(EYE.x + far * Math.sin(angle) * Math.cos(tilt), EYE.y + far * Math.sin(tilt), EYE.z + far * Math.cos(angle) * Math.cos(tilt))
}

export function buildFace(head: Object3D, kit: Kit, liftCheeks: (smile: number) => void): Face {
  const live = new Live()
  const lash = hex(0x17110e), browTint = hex(0x2a1d17), lipUpper = hex(0x70392f), lipLower = hex(0x8c4a40), mouthDark = hex(0x2e1612)
  const mirrored = (point: Point): Point => (u, v, out) => { point(u, v, out); out.x = -out.x }
  /** A grid for the left of the face and its mirror image for the right. */
  const pair = (nu: number, nv: number, paint: Color | ((u: number, v: number) => Color), flip = false) => [live.grid(nu, nv, paint, flip), live.grid(nu, nv, paint, !flip)]
  const fillPair = (ids: number[], left: Point, rightSide: Point = left) => { live.fill(ids[0], left); live.fill(ids[1], mirrored(rightSide)) }
  const spot = new Vector3()
  /** The colour of the skin under a point of a shape, so that a piece of skin laid on the head does not show at its edges. */
  const skinUnder = (shape: Point, u: number, v: number) => { shape(u, v, spot); return skinAt(spot) }

  // ---- shapes ----
  const across = (u: number) => lerp(-PAST, PAST, u)
  const lid = (upperLid: boolean, blink: number, squint: number): Point => (u, v, out) => {
    const s = across(u), edges = lidEdges(s, blink, squint), wide = lidEdges(s, 0, 0), reach = Math.sqrt(Math.max(0, 1 - (s / PAST) ** 2))
    const rim = edges.corner + (upperLid ? 0.0165 : -0.0125) * reach
    let height: number, past: number, proud = 0
    if (upperLid) {
      // Up the lid from the lashes: the dark line of the lashes, the lid itself, and the fold where it runs in under the brow.
      // The fold stays where it is when the lid comes down.
      const open = arch(s, 2, 0.5), lashes = 0.0003 + (0.001 + 0.0004 * smooth(0.1, 0.9, s)) * open, fold = wide.upper + 0.0006 + 0.003 * open, k = Math.round(v * UPPER_ROWS)
      const skin = edges.upper + lashes + 0.0003, under = Math.max(skin + 0.0006, fold - 0.0013), crease = Math.max(fold, under + 0.0003), over = crease + 0.0006 + 0.0014 * open
      // Three rows share out the lid between the lashes and the fold, so that it stays round over the eye when it is drawn down.
      const rows = [edges.upper, edges.upper + lashes, skin, lerp(skin, under, 1 / 3), lerp(skin, under, 2 / 3), under, crease, over, Math.max(rim, over + 0.0005)]
      height = rows[k]; past = smooth(fold - 0.0004, fold + 0.0018, height); proud = k < 2 ? 0.0004 : 0
    } else {
      height = lerp(edges.lower, rim, v ** 1.15); past = smooth(wide.lower - 0.0006, wide.lower - 0.004, height)
    }
    // The lid has the thickness of its edge at the lashes; past where the open eye ends it thins away into the skin over the eyeball.
    fromEye(s * HALF, height, lerp(LID, EYE_BED - 0.0005, Math.max(past, smooth(1, PAST, Math.abs(s)))) + proud, out)
  }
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
  // A brow set well above the eye, with a gentle arch that is highest past its middle and a fine tail.
  const brow = (look: Look): Point => (u, v, out) => {
    const centre = 0.1244 + 0.0036 * Math.sin(Math.PI * u ** 1.25) - 0.0026 * u + look.brow + look.inner * (1 - u) ** 2
    const thick = 0.0021 * (1 - 0.62 * u ** 1.8) * (0.42 + 0.58 * smooth(0, 0.24, u))
    onFace(lerp(0.0155, 0.0515, u), centre + (v * 2 - 1) * thick, 0.0007 + 0.0006 * Math.sin(Math.PI * v), out)
  }
  const mouth = (look: Look) => {
    const half = MOUTH_HALF + look.wide
    // The line where the lips meet: it dips a little under the middle of the upper lip and turns up toward the corners.
    const seam = (s: number) => MOUTH_Y + look.corner * Math.abs(s) ** 1.6 - 0.0007 * Math.exp(-((s / 0.3) ** 2)), parted = (s: number) => (look.gap / 2) * arch(s, 2, 0.8)
    // The upper lip has its two peaks and the dip between them; the lower lip is fuller and rounder.
    const upper: Point = (u, v, out) => {
      const s = u * 2 - 1, from = seam(s) + parted(s), to = from + UPPER_LIP * look.full * arch(s, 2.2, 0.85) * (1 - 0.2 * Math.exp(-((s / 0.13) ** 2)))
      onFace(s * half, lerp(from, to, v), 0.0006 + 0.0026 * Math.sin(Math.PI * v ** 0.75) * arch(s, 2.5, 1), out)
    }
    const lower: Point = (u, v, out) => {
      const s = u * 2 - 1, from = seam(s) - parted(s), to = from - LOWER_LIP * look.full * arch(s, 2.6, 0.7)
      onFace(s * half, lerp(from, to, v), 0.0006 + 0.0036 * Math.sin(Math.PI * v ** 0.7) * arch(s, 2.5, 1), out)
    }
    // The dark between the lips, fining away to nothing at each corner.
    const line: Point = (u, v, out) => {
      const s = (u * 2 - 1) * 1.02, margin = 0.0005 * arch(s / 1.02, 6, 0.5)
      onFace(s * half, lerp(seam(s) - parted(s) - margin, seam(s) + parted(s) + margin, v), 0.0009 - 0.0005 * arch(s, 2, 1) * Math.min(1, look.gap / 0.001), out)
    }
    live.fill(upperLip, upper); live.fill(lowerLip, lower); live.fill(mouthLine, line)
  }

  // ---- grids, each with its colours ----
  const whites = pair(12, 4, (u, v) => shade(TONE.white, (1 - 0.2 * smooth(0.5, 1, v)) * (1 - 0.12 * Math.abs(u * 2 - 1) ** 3)))
  const irises = pair(16, IRIS_RINGS.length - 1, (_, v) => { const ring = Math.round(v * (IRIS_RINGS.length - 1)); return ring < 2 ? TONE.pupil : ring === 2 ? shade(TONE.iris, 1.2) : ring === 3 ? TONE.iris : shade(TONE.iris, 0.5) }, true)
  const glints = pair(8, 1, hex(0xffffff), true)
  // The lids take the colour of the skin they lie on, so their rims do not show. The lashes are a dark line along the upper lid,
  // and the fold above it a soft shadow.
  const upperLids = pair(18, UPPER_ROWS, (u, v) => {
    const k = Math.round(v * UPPER_ROWS), s = across(u), under = skinUnder(lid(true, 0, 0), u, v)
    return k < 2 ? (s > -1.03 && s < 1.12 ? lash : under) : shade(under, k === 6 ? lerp(1, 0.64, smooth(1.05, 0.8, Math.abs(s))) : k < 6 ? 0.95 : 1)
  })
  const lowerLids = pair(18, LOWER_ROWS, (u, v) => shade(skinUnder(lid(false, 0, 0), u, v), v < 0.1 && Math.abs(across(u)) < 1 ? 0.84 : 1), true)
  const brows = pair(12, 2, browTint)
  // Lips: a deeper tone at the line between them, their own colour through the middle, and a soft edge into the skin.
  const lipTint = (base: Color, glow: number) => (u: number, v: number) => base.clone().lerp(TONE.skin, 0.55 * smooth(0.55, 1, v))
    .multiplyScalar(lerp(0.8, 1, smooth(0, 0.35, v)) * (1 + glow * Math.exp(-(((u * 2 - 1) / 0.45) ** 2)) * Math.sin(Math.PI * v) ** 2))
  const upperLip = live.grid(20, 4, lipTint(lipUpper, 0.04)), lowerLip = live.grid(20, 4, lipTint(lipLower, 0.14), true), mouthLine = live.grid(20, 2, mouthDark)
  live.seal()
  const mesh = new Mesh(kit.keep(live.geometry), kit.skin)
  mesh.name = 'face'
  // Its parts move about inside the head's outline, so it is always drawn with the head.
  mesh.frustumCulled = false
  head.add(mesh)

  // ---- state ----
  const weight: Record<Mood, number> = { calm: 0, smile: 1, effort: 0 }
  const look: Look = { ...LOOKS.smile }, drawn: Look = { ...LOOKS.smile, corner: NaN }, shown = { blink: -1, squint: -1, yaw: 9, pitch: 9 }
  let blinkIn = 3 + 3 * Math.random(), blinkAt = -1, yaw = 0, pitch = 0, glanceIn = 2, glanceYaw = 0, glancePitch = 0

  const draw = (blink: number) => {
    let changed = false
    for (const k of FIELDS) if (!(Math.abs(look[k] - drawn[k]) < 1e-5)) { drawn[k] = look[k]; changed = true }
    if (changed) { mouth(look); fillPair(brows, brow(look)); liftCheeks(look.cheek) }
    if (Math.abs(blink - shown.blink) > 1e-3 || Math.abs(look.squint - shown.squint) > 1e-3) {
      shown.blink = blink; shown.squint = look.squint
      fillPair(upperLids, lid(true, blink, look.squint)); fillPair(lowerLids, lid(false, blink, look.squint))
    }
    if (Math.abs(yaw - shown.yaw) > 1e-4 || Math.abs(pitch - shown.pitch) > 1e-4) {
      shown.yaw = yaw; shown.pitch = pitch
      // Both eyes look the same way. The right eye is drawn as the mirror of the left, so its turn is mirrored first.
      fillPair(irises, disc(yaw, pitch, IRIS_RINGS, IRIS), disc(-yaw, pitch, IRIS_RINGS, IRIS))
      fillPair(glints, disc(yaw, pitch, [0, 0.0014], GLINT, 0.0023, 0.0025), disc(-yaw, pitch, [0, 0.0014], GLINT, -0.0023, 0.0025))
    }
  }
  fillPair(whites, white)
  draw(0)

  return {
    update(dt, { gaze = null, mood = 'smile', still = false }) {
      // Mood: the brows, cheeks and mouth ease across in about a third of a second.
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
