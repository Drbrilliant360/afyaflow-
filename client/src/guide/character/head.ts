/**
 * The head: its shape, the ears, the cornrows with their bun, and the earrings. The face that moves is in face.ts.
 * Everything is measured from the head joint at the top of the neck: y up, z toward the face, x toward the left ear.
 */
import { Group, Vector3, type Object3D } from 'three'
import { curve, hex, lerp, placed, shade, Shape, smooth } from './build'
import { TONE, type Kit } from './kit'

/** The middle of the head. The surface is described by how far it lies from here in each direction. */
const CENTRE = new Vector3(0, 0.105, 0)
/** The eyeball: the middle of the left one, and its radius. The right eye is its mirror image. */
export const EYE = { x: 0.0325, y: 0.0985, z: 0.0655, r: 0.0205 }
/** The skin under the eye's layers: the head's own surface over the eyeball. */
export const EYE_BED = EYE.r - 0.0006
const DEG = Math.PI / 180

/** An outline drawn as `[height, distance from the upright axis]`, read as distance from the centre at each angle down from the crown. */
const outline = (points: [number, number][]) => curve(points.map(([y, off]) => [Math.atan2(off, y - CENTRE.y), Math.hypot(off, y - CENTRE.y)]))
// Seen from the side, the face without the nose: forehead, the hollow at the eyes, the mouth, the chin, and under the jaw.
// Every outline ends inside the top of the neck.
const FRONT = outline([
  [0.2135, 0], [0.2095, 0.034], [0.199, 0.061], [0.185, 0.0795], [0.169, 0.0905], [0.152, 0.0955], [0.135, 0.097], [0.1195, 0.0965], [0.107, 0.0875], [0.0985, 0.083],
  [0.085, 0.0875], [0.07, 0.093], [0.058, 0.0955], [0.047, 0.0965], [0.037, 0.0955], [0.027, 0.0935], [0.018, 0.0895], [0.008, 0.091], [-0.002, 0.086], [-0.008, 0.072],
  [-0.0105, 0.058], [-0.0105, 0.045], [-0.004, 0.028], [0.006, 0.012], [0.01, 0],
])
// Seen from the front: the width of the skull, the cheekbones, and the jaw rising to its corner under the ear.
const SIDE = outline([
  [0.2135, 0], [0.2085, 0.034], [0.197, 0.056], [0.178, 0.0705], [0.155, 0.0775], [0.13, 0.0785], [0.105, 0.0765], [0.085, 0.074], [0.065, 0.0705],
  [0.045, 0.063], [0.03, 0.054], [0.02, 0.044], [0.014, 0.032], [0.011, 0.018], [0.01, 0],
])
// The back of the head, kept a braid's height inside where the head rests on the mat.
const BACK = outline([
  [0.2135, 0], [0.2075, 0.038], [0.193, 0.062], [0.172, 0.074], [0.147, 0.078], [0.12, 0.0795], [0.095, 0.0785], [0.07, 0.072], [0.045, 0.062], [0.03, 0.054],
  [0.02, 0.044], [0.014, 0.03], [0.011, 0.015], [0.01, 0],
])
// How square each level of the face is, by its angle down from the crown: full at the cheeks, drawn in toward the chin.
const SQUARE = curve([[0.9, 2], [1.4, 2.22], [1.75, 2.25], [2.1, 2.12], [2.45, 2.05], [3.14, 2]])
// The nose: how far its ridge stands out at each height, and how wide it is there.
const NOSE = curve([[0.052, 0], [0.0565, 0.001], [0.0595, 0.009], [0.0625, 0.0185], [0.0665, 0.0226], [0.072, 0.02], [0.08, 0.0168], [0.09, 0.013], [0.1, 0.0085], [0.11, 0.004], [0.124, 0]])
const NOSE_WIDTH = curve([[0.052, 0.013], [0.0625, 0.0128], [0.07, 0.0112], [0.085, 0.0082], [0.1, 0.0075], [0.124, 0.012]])
const bell = (v: number, width: number) => Math.exp(-0.5 * (v / width) ** 2)

/** The soft forms of the face, as a height added to the surface at a point seen from the front. */
function relief(x: number, y: number) {
  const ax = Math.abs(x)
  return NOSE(y) * bell(x, NOSE_WIDTH(y))
    + 0.004 * bell(ax - 0.0138, 0.0064) * bell(y - 0.0622, 0.0058) // the wings of the nose
    - 0.006 * bell(ax - 0.031, 0.0165) * bell(y - 0.099, 0.012) // the eye sockets
    + 0.002 * bell(ax - 0.031, 0.022) * bell(y - 0.1195, 0.0065) // the brow
    + 0.0038 * bell(ax - 0.043, 0.02) * bell(y - 0.068, 0.018) // the cheeks
    + 0.003 * bell(x, 0.027) * bell(y - 0.037, 0.017) // the mouth
    + 0.0026 * bell(x, 0.017) * bell(y - 0.007, 0.011) // the chin
    - 0.001 * bell(x, 0.0038) * bell(y - 0.051, 0.006) // the groove under the nose
}

/** How far the surface of the head lies from its centre, in the direction `d` (a unit vector). */
function skull(d: Vector3) {
  const angle = Math.acos(Math.min(1, Math.max(-1, d.y))), flat = Math.hypot(d.x, d.z), c = flat > 1e-9 ? d.z / flat : 1, s = flat > 1e-9 ? d.x / flat : 0
  // Each level is a rounded outline through its front, side and back.
  const n = c > 0 ? SQUARE(angle) : 2
  const r = (Math.abs(c) ** n / (c > 0 ? FRONT(angle) : BACK(angle)) ** n + Math.abs(s) ** n / SIDE(angle) ** n) ** (-1 / n)
  if (d.z < 0.05) return r
  const face = r + relief(r * d.x, CENTRE.y + r * d.y) * smooth(0.05, 0.4, d.z)
  // Each eye is a ball set into its socket. Where the ball stands proud of the face it becomes the surface: the closed lid.
  const along = Math.abs(d.x) * EYE.x + d.y * (EYE.y - CENTRE.y) + d.z * EYE.z, reach = along * along - (EYE.x ** 2 + (EYE.y - CENTRE.y) ** 2 + EYE.z ** 2 - EYE_BED ** 2)
  if (reach <= 0) return face
  // The two surfaces run into each other over a few millimetres rather than meeting in a crease.
  const ball = along + Math.sqrt(reach), near = Math.max(0, 1 - Math.abs(face - ball) / 0.003)
  return Math.max(face, ball) + near * near * 0.00075
}

/** The colour of the skin at a point on the head. A little shade is painted where the light would not reach: the eye sockets, beside and under the nose, under the lower lip. */
export function skinAt(p: Vector3) {
  if (p.z < 0.03) return TONE.skin
  const ax = Math.abs(p.x)
  return shade(TONE.skin, 1 - 0.14 * bell(ax - EYE.x, 0.017) * bell(p.y - EYE.y - 0.003, 0.012) - 0.2 * bell(ax - 0.0185, 0.0038) * bell(p.y - 0.0655, 0.008)
    - 0.3 * bell(p.x, 0.014) * bell(p.y - 0.0568, 0.003) - 0.12 * bell(p.x, 0.018) * bell(p.y - 0.0205, 0.005) + 0.07 * bell(p.x, 0.005) * bell(p.y - 0.074, 0.012))
}

const aim = new Vector3()
/** The point of the face seen at `x`, `y` from the front, raised `lift` above the skin. */
export function onFace(x: number, y: number, lift: number, out: Vector3) {
  const dy = y - CENTRE.y
  let z = 0.09
  // Move in and out along the line of sight until the surface is met.
  for (let k = 0; k < 6; k++) { const r = skull(aim.set(x, dy, z).normalize()); z = Math.sqrt(Math.max(1e-6, r * r - x * x - dy * dy)) }
  aim.set(x, dy, z)
  const far = aim.length()
  return out.copy(aim).multiplyScalar((far + lift) / far).add(CENTRE)
}

/** A braid's place on the scalp: `across` is its angle to the side at the crown, `along` runs from the brow (0) over the crown to the nape. */
function scalp(across: number, along: number, out: Vector3) {
  // The rows run straight back side by side, then draw together at the nape.
  const side = across * lerp(1, 0.16, smooth(140, 226, along)) * DEG, g = along * DEG
  return out.set(Math.sin(side), Math.cos(side) * Math.sin(g), Math.cos(side) * Math.cos(g))
}
const BRAIDS = 11, SPREAD = 72, NAPE = 221
const hairline = (across: number) => 33 + 27 * (Math.abs(across) / SPREAD) ** 2

/**
 * Builds the head on the head joint and returns the group it is in. The head is drawn a tenth larger than life,
 * as a figure's is, so that the face reads when the whole figure is small; it is moved forward by as much as
 * that pushes the back of it out, so the head still rests on the mat where it did.
 */
export function buildHead(joint: Object3D, kit: Kit) {
  const { skin } = TONE
  const d = new Vector3(), head = new Group()
  head.scale.setScalar(1.1)
  head.position.z = 0.004
  joint.add(head)

  // ---- the head itself, with the ears ----
  const shape = new Shape().surface(64, 48, (u, v, out) => {
    // More of the grid goes to the face than to the back of the head or the crown.
    const around = u * Math.PI * 2 - 0.36 * Math.sin(u * Math.PI * 2), down = v * Math.PI + 0.14 * Math.sin(v * Math.PI * 2)
    d.set(Math.sin(down) * Math.sin(around), Math.cos(down), Math.sin(down) * Math.cos(around))
    out.copy(d).multiplyScalar(skull(d)).add(CENTRE)
  }, { paint: skinAt, closed: true, flip: true })
  for (const side of [1, -1] as const) {
    const at = placed(side * 0.0735, 0.093, -0.009, [-8, side * -20, side * -3], [side, 1, 1])
    shape.ball(0, 0, 0, 0.0046, 0.0265, 0.0145, skin, { around: 14, rows: 10, at })
    shape.ball(0.0031, -0.002, 0.002, 0.0027, 0.016, 0.0075, shade(skin, 0.72), { around: 12, rows: 8, at })
  }
  kit.mesh(head, kit.geometry(shape), kit.skin)

  // ---- cornrows: rows of braid from the hairline over the crown, drawn into a small bun at the nape ----
  const hair = new Shape(), dark = TONE.hair, flatHair = hex(0x241b17), step = (2 * SPREAD) / (BRAIDS - 1)
  for (let k = 0; k < BRAIDS; k++) {
    const across = -SPREAD + k * step, from = hairline(across), plaits = Math.round((NAPE - from) / 11.5), rows = plaits * 3
    hair.surface(6, rows + 1, (u, v, out) => {
      // The first row tucks the front of the band into the skin; the rest run back along the scalp.
      const w = Math.max(0, (v * (rows + 1) - 1) / rows), along = lerp(from, NAPE, w), t = (u - 0.5) * 2
      // A flat band of hair drawn tight to the scalp, with the braid standing up along its middle. A line of scalp shows between one band and the next.
      const ridge = Math.max(0, 1 - (t / 0.5) ** 2) ** 1.2, height = 0.0008 + 0.0049 * ridge * smooth(-0.01, 0.045, w) * (0.74 + 0.26 * Math.abs(Math.sin(w * plaits * Math.PI)))
      // The front of each band is rounded off.
      scalp(across + t * (step / 2 - 0.9) * (1 - 0.45 * (1 - smooth(-0.004, 0.03, w)) ** 2), along - (v === 0 ? 1.2 : 0) + 3 * t * t * (1 - smooth(0, 0.05, w)), d)
      out.copy(d).multiplyScalar(skull(d) + (Math.abs(t) > 0.99 || v === 0 ? -0.0008 : height)).add(CENTRE)
    }, { paint: (_, u) => (Math.abs(u - 0.5) < 0.2 ? dark : flatHair) })
  }
  // The bun is small and sits low and close, in the hollow of the nape: when the figure lies down it is clear of the mat.
  const bun = new Vector3(0, 0.033, -0.058)
  hair.ball(bun.x, bun.y, bun.z, 0.0225, 0.019, 0.018, dark, { around: 18, rows: 12 })
  for (const [tilt, size] of [[62, 1], [38, 0.8], [82, 0.58]]) hair.hoop(0.0175 * size, 0.0175 * size, 0.0042, flatHair, { around: 20, sides: 6, at: placed(bun.x, bun.y, bun.z - 0.003, [tilt, 0, 0]) })
  // The hair lies within the head's outline, so the head's shadow serves for both.
  kit.mesh(head, kit.geometry(hair), kit.hair, { shadow: false })

  // ---- small gold hoops ----
  const gold = new Shape()
  for (const side of [1, -1]) gold.hoop(0.0098, 0.0098, 0.0012, TONE.gold, { around: 20, sides: 6, at: placed(side * 0.0752, 0.0575, -0.0085, [0, side * 24, 0]).multiply(placed(0, 0, 0, [0, 0, 90])) })
  kit.mesh(head, kit.geometry(gold), kit.metal, { shadow: false })
  return head
}
