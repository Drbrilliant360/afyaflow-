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
export const EYE = { x: 0.033, y: 0.0985, z: 0.0655, r: 0.0205 }
/** The skin under the eye's layers: the head's own surface over the eyeball. */
export const EYE_BED = EYE.r - 0.0006
const DEG = Math.PI / 180

/** An outline drawn as `[height, distance from the upright axis]`, read as distance from the centre at each angle down from the crown. */
const outline = (points: [number, number][]) => curve(points.map(([y, off]) => [Math.atan2(off, y - CENTRE.y), Math.hypot(off, y - CENTRE.y)]))
// Seen from the side: a rounded forehead down to the brow; then the face as it would be without the nose, with the hollow
// between the eyes; then the mouth, a soft chin, and the underside of the jaw rising to the neck. Every outline ends inside the top of the neck.
const BROW: [number, number][] = [[0.2135, 0], [0.2095, 0.034], [0.199, 0.061], [0.185, 0.0792], [0.169, 0.0905], [0.152, 0.0965], [0.135, 0.0985], [0.1195, 0.0962]]
const JAW: [number, number][] = [
  [0.047, 0.0965], [0.037, 0.0955], [0.027, 0.0935], [0.018, 0.0905], [0.009, 0.09], [0.001, 0.0872], [-0.005, 0.0805],
  [-0.008, 0.071], [-0.0072, 0.059], [-0.003, 0.046], [0.003, 0.031], [0.008, 0.015], [0.01, 0],
]
const FRONT = outline([...BROW, [0.107, 0.089], [0.0985, 0.0855], [0.085, 0.0885], [0.07, 0.093], [0.058, 0.0955], ...JAW])
// The same outline with the nose on it: a low, gentle bridge, a rounded tip, and the underside running back to the lip.
const RIDGE = outline([
  ...BROW, [0.11, 0.0925], [0.1, 0.0905], [0.091, 0.0945], [0.082, 0.1], [0.074, 0.1055], [0.068, 0.1095], [0.064, 0.1115], [0.0605, 0.1108], [0.0575, 0.1075], [0.0555, 0.1025], [0.0525, 0.0963], ...JAW,
])
// Seen from the front: the width of the skull, round cheeks, and a jaw that turns in smoothly to a small chin.
const SIDE = outline([
  [0.2135, 0], [0.2085, 0.034], [0.197, 0.056], [0.178, 0.0705], [0.155, 0.0775], [0.13, 0.0785], [0.105, 0.0768], [0.085, 0.0752], [0.065, 0.072],
  [0.048, 0.0665], [0.034, 0.0575], [0.023, 0.0455], [0.015, 0.032], [0.011, 0.018], [0.01, 0],
])
// The back of the head, kept a braid's height inside where the head rests on the mat.
const BACK = outline([
  [0.2135, 0], [0.2075, 0.038], [0.193, 0.062], [0.172, 0.074], [0.147, 0.078], [0.12, 0.0795], [0.095, 0.0785], [0.07, 0.072], [0.045, 0.062], [0.03, 0.054],
  [0.02, 0.044], [0.014, 0.03], [0.011, 0.015], [0.01, 0],
])
// How square each level of the face is, by its angle down from the crown: full at the cheeks, drawn in to a rounded chin.
const SQUARE = curve([[0.9, 2], [1.4, 2.2], [1.75, 2.3], [2.05, 2.2], [2.4, 2.02], [3.14, 2]])
// How wide the nose is at each angle down from the crown: slim between the eyes, full at the tip, slim again under it.
const NOSE_WIDTH = curve([[1.41, 0.009], [1.62, 0.0066], [1.8, 0.007], [1.885, 0.0082], [1.94, 0.0088], [1.99, 0.0078], [2.04, 0.0064], [2.12, 0.006]])
// The wings of the nose, one on each side of its tip: where the middle of each is, and its angle down from the crown.
const WING = { x: 0.0148, y: 0.059, z: 0.103, angle: 0 }
WING.angle = Math.acos((WING.y - CENTRE.y) / Math.hypot(WING.x, WING.y - CENTRE.y, WING.z))
const bell = (v: number, width: number) => Math.exp(-0.5 * (v / width) ** 2)

/** How far the nose stands out from the face, at an angle down from the crown and `x` to the side of the middle. */
function nose(angle: number, x: number) {
  if (angle < 1.4 || angle > 2.13) return 0
  const ax = Math.abs(x)
  return Math.max(0, RIDGE(angle) - FRONT(angle)) * bell(x, NOSE_WIDTH(angle))
    + 0.0062 * bell(ax - WING.x, 0.0046) * bell(angle - WING.angle, 0.042) // its wings
    - 0.0011 * bell(ax - 0.0225, 0.003) * bell(angle - WING.angle + 0.01, 0.055) // and the crease behind each
}

/** The soft forms of the face, as a height added to the surface at a point seen from the front. `smile` (0 to 1) lifts the cheeks. */
function relief(x: number, y: number, smile: number) {
  const ax = Math.abs(x)
  return -0.004 * bell(ax - 0.0315, 0.0165) * bell(y - 0.1, 0.012) // the eye sockets,
    - 0.0024 * bell(ax - 0.0185, 0.0065) * bell(y - 0.0985, 0.009) // the hollow at the inner corner of each eye,
    + 0.003 * bell(ax - 0.054, 0.011) * bell(y - 0.097, 0.014) // and the rim of the socket at its outer corner
    + 0.0016 * bell(ax - 0.031, 0.022) * bell(y - 0.1225, 0.007) // the brow
    + 0.0056 * bell(ax - 0.041, 0.021) * bell(y - 0.067, 0.019) // the cheeks
    + 0.0019 * smile * bell(ax - 0.043, 0.016) * bell(y - 0.0705, 0.013) // and their lift in a smile
    + 0.003 * bell(x, 0.027) * bell(y - 0.037, 0.017) // the mouth
    + 0.002 * bell(x, 0.019) * bell(y - 0.007, 0.012) // the chin
    - 0.001 * bell(x, 0.0038) * bell(y - 0.049, 0.005) // the groove under the nose
}

/** How far the surface of the head lies from its centre, in the direction `d` (a unit vector). */
function skull(d: Vector3, smile = 0) {
  const angle = Math.acos(Math.min(1, Math.max(-1, d.y))), flat = Math.hypot(d.x, d.z), c = flat > 1e-9 ? d.z / flat : 1, s = flat > 1e-9 ? d.x / flat : 0
  // Each level is a rounded outline through its front, side and back.
  const n = c > 0 ? SQUARE(angle) : 2
  const r = (Math.abs(c) ** n / (c > 0 ? FRONT(angle) : BACK(angle)) ** n + Math.abs(s) ** n / SIDE(angle) ** n) ** (-1 / n)
  if (d.z < 0.05) return r
  const face = r + (nose(angle, r * d.x) + relief(r * d.x, CENTRE.y + r * d.y, smile)) * smooth(0.05, 0.4, d.z)
  // Each eye is a ball set into its socket. Where the ball stands proud of the face it becomes the surface: the closed lid.
  const along = Math.abs(d.x) * EYE.x + d.y * (EYE.y - CENTRE.y) + d.z * EYE.z, reach = along * along - (EYE.x ** 2 + (EYE.y - CENTRE.y) ** 2 + EYE.z ** 2 - EYE_BED ** 2)
  if (reach <= 0) return face
  // The two surfaces run into each other over a few millimetres rather than meeting in a crease.
  const ball = along + Math.sqrt(reach), near = Math.max(0, 1 - Math.abs(face - ball) / 0.003)
  return Math.max(face, ball) + near * near * 0.00075
}

/**
 * The colour of the skin at a point on the head. A little shade is painted where the light would not reach:
 * above the eyes, down the sides of the nose, round its wings and under it, under the lower lip.
 */
export function skinAt(p: Vector3) {
  if (p.z < 0.03) return TONE.skin
  const ax = Math.abs(p.x), round = Math.hypot(ax - WING.x, p.y - WING.y)
  return shade(TONE.skin, 1 - 0.07 * bell(ax - EYE.x, 0.017) * bell(p.y - EYE.y - 0.009, 0.008) + 0.035 * bell(ax - EYE.x, 0.015) * bell(p.y - EYE.y + 0.015, 0.006)
    - 0.14 * bell(round - 0.0082, 0.002) * smooth(-0.002, 0.004, ax - WING.x) * smooth(0.012, 0.004, p.y - WING.y)
    - 0.07 * bell(p.x, 0.011) * bell(p.y - 0.0518, 0.0022) - 0.1 * bell(p.x, 0.018) * bell(p.y - 0.0205, 0.005)
    - 0.02 * bell(ax - 0.0115, 0.0035) * bell(p.y - 0.08, 0.009)
    + 0.06 * bell(p.x, 0.0045) * bell(p.y - 0.08, 0.012) + 0.05 * bell(p.x, 0.005) * bell(p.y - 0.0645, 0.004))
}

/**
 * Angles for the rows or columns of a grid, closer together where `density` is higher. `density` is a list of
 * `[up to this angle, weight]` in degrees; the result is `count + 1` angles from 0 to the last of them, in radians.
 */
function spaced(density: [number, number][], count: number) {
  const weight = (deg: number) => density.find(([upTo]) => deg <= upTo)?.[1] ?? density[density.length - 1][1]
  const end = density[density.length - 1][0], total: number[] = [0]
  for (let deg = 0; deg < end; deg += 0.25) total.push(total[total.length - 1] + weight(deg + 0.125))
  return Array.from({ length: count + 1 }, (_, k) => {
    const want = (total[total.length - 1] * k) / count
    let i = 0
    while (i < total.length - 2 && total[i + 1] < want) i++
    return (i + (want - total[i]) / (total[i + 1] - total[i])) * 0.25 * DEG
  })
}

const aim = new Vector3()
/** The point of the face seen at `x`, `y` from the front, raised `lift` above the skin. `smile` is how far the cheeks are lifted. */
export function onFace(x: number, y: number, lift: number, out: Vector3, smile = 0) {
  const dy = y - CENTRE.y
  // How far the surface is in front of or behind a point at depth `z` on the line of sight.
  const off = (z: number) => { const r = skull(aim.set(x, dy, z).normalize(), smile); return Math.sqrt(Math.max(1e-6, r * r - x * x - dy * dy)) - z }
  // Move in and out along the line of sight until the surface is met: one plain step, then steps that learn from the last two.
  let before = 0.09, was = off(before), z = before + was
  for (let k = 0; k < 5; k++) {
    const now = off(z)
    if (Math.abs(now) < 2e-6) break
    const next = Math.abs(now - was) > 1e-9 ? z - (now * (z - before)) / (now - was) : z + now
    before = z; was = now; z = Math.min(0.16, Math.max(0.02, next))
  }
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
 * Builds the head on the head joint and returns the group it is in, with the way to lift its cheeks. The head is drawn a tenth larger than life,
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
  // More of the grid goes to the face than to the crown or the back of the head, and most of all to the nose and the eyes.
  const ROWS = 64, COLS = 92
  const down = spaced([[60, 1], [78, 1.5], [100, 2.2], [104, 3], [120, 4.6], [130, 2.4], [150, 1.5], [180, 0.8]], ROWS)
  const half = spaced([[14, 5], [42, 2.8], [75, 1.6], [120, 1], [180, 0.6]], COLS / 2)
  const around = (k: number) => (k <= COLS / 2 ? half[k] : Math.PI * 2 - half[COLS - k])
  // The head has a second form with the cheeks lifted, for a smile.
  const surface = (smile: number) => (u: number, v: number, out: Vector3) => {
    const g = down[Math.round(v * ROWS)], h = around(Math.round(u * COLS) % COLS)
    d.set(Math.sin(g) * Math.sin(h), Math.cos(g), Math.sin(g) * Math.cos(h))
    out.copy(d).multiplyScalar(skull(d, smile)).add(CENTRE)
  }
  const shape = new Shape().surface(COLS, ROWS, surface(0), { paint: skinAt, closed: true, flip: true, other: surface(1) })
  for (const side of [1, -1] as const) {
    const at = placed(side * 0.0735, 0.093, -0.009, [-8, side * -20, side * -3], [side, 1, 1])
    // An ear: a shallow shell, the darker hollow in it, and the rolled rim round its edge.
    shape.ball(0, 0, 0, 0.0046, 0.0258, 0.0138, skin, { around: 14, rows: 10, at })
    shape.ball(0.0031, -0.002, 0.002, 0.0027, 0.016, 0.0075, shade(skin, 0.72), { around: 12, rows: 8, at })
    shape.hoop(0.0242, 0.0126, 0.0025, skin, { around: 16, sides: 5, at: at.clone().multiply(placed(0.0022, 0.0004, -0.0006, [0, 0, 90])) })
  }
  // The nostrils: a small dark hollow on each side under the tip of the nose, fading into the skin round it.
  const hollow = shade(skin, 0.3), RINGS = [0, 0.35, 0.6, 0.82, 1], spot = new Vector3()
  for (const side of [1, -1]) {
    const nostril = (smile: number) => (u: number, v: number, out: Vector3) => {
      const ring = RINGS[Math.round(v * (RINGS.length - 1))], turn = u * Math.PI * 2, across = 0.0022 * ring * Math.cos(turn), along = 0.002 * ring * Math.sin(turn)
      // Proud of the skin in the middle and under it at the rim, so that its edge does not show.
      onFace(side * (0.0066 + across - 0.3 * along), 0.0553 + along, 0.0008 * (1 - ring * ring) - 0.0006 * ring ** 4, out, smile)
    }
    shape.surface(12, RINGS.length - 1, nostril(0), {
      paint: (_, u, v) => { nostril(0)(u, v, spot); return hollow.clone().lerp(skinAt(spot), smooth(0.25, 0.82, RINGS[Math.round(v * (RINGS.length - 1))])) }, flip: side > 0, other: nostril(1),
    })
  }
  // A soft hairline: a band of hair laid flat along the forehead and the temples, fading into the skin at its lower edge.
  const dark = TONE.hair, flatHair = hex(0x241b17), EDGE = [[-3.2, 0], [-1.6, 0.3], [-0.2, 0.75], [1.4, 1], [4.5, 1]]
  const hairEdge = (smile: number) => (u: number, v: number, out: Vector3) => {
    const across = lerp(-(SPREAD + 13), SPREAD + 13, u)
    scalp(across, hairline(across) + EDGE[Math.round(v * (EDGE.length - 1))][0], d)
    out.copy(d).multiplyScalar(skull(d, smile) + 0.0005).add(CENTRE)
  }
  shape.surface(44, EDGE.length - 1, hairEdge(0), { paint: (_, u, v) => skin.clone().lerp(flatHair, EDGE[Math.round(v * (EDGE.length - 1))][1] * smooth(1, 0.84, Math.abs(u * 2 - 1))), other: hairEdge(1) })
  const skinned = kit.mesh(head, kit.geometry(shape), kit.skin)

  // ---- cornrows: rows of braid from the hairline over the crown, drawn into a small bun at the nape ----
  const hair = new Shape(), step = (2 * SPREAD) / (BRAIDS - 1)
  for (let k = 0; k < BRAIDS; k++) {
    const across = -SPREAD + k * step, from = hairline(across) + 0.8, plaits = Math.round((NAPE - from) / 12), rows = plaits * 3
    hair.surface(6, rows + 1, (u, v, out) => {
      // The first row tucks the front of the band into the hairline; the rest run back along the scalp.
      const w = Math.max(0, (v * (rows + 1) - 1) / rows), along = lerp(from, NAPE, w), column = Math.round(u * 6), grown = smooth(0, 0.07, w)
      // Hair drawn tight to the scalp, with the braid a round rope along the middle of it. Each braid begins fine and low at the
      // hairline, close against its neighbours, and fills out a little way back, where a line of scalp opens between one and the next.
      const foot = lerp(0.4, 0.8, grown), t = [-1, -foot, -0.52 * foot, 0, 0.52 * foot, foot, 1][column]
      const height = 0.0009 + [0, 0, 0.73, 1, 0.73, 0, 0][column] * 0.0047 * grown * (0.74 + 0.26 * Math.abs(Math.sin(w * plaits * Math.PI)))
      scalp(across + t * (step / 2 - smooth(0.015, 0.08, w)), along - (v === 0 ? 1.2 : 0), d)
      out.copy(d).multiplyScalar(skull(d) + (Math.abs(t) === 1 || v === 0 ? -0.0008 : height)).add(CENTRE)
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
  return { head, liftCheeks: (smile: number) => { skinned.morphTargetInfluences![0] = smile } }
}
