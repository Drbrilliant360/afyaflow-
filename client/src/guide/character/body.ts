/**
 * The body and its clothes: a black T-shirt, wide-leg jeans and white sneakers, with the arms, hands and neck
 * showing. Every piece is rigid and rides on one joint; where two meet they overlap, so nothing opens when a joint bends.
 */
import { Matrix4, Object3D, Vector3, type Mesh } from 'three'
import { lerp, placed, shade, Shape, smooth, type Ring } from './build'
import { TONE, type Kit } from './kit'

type Joints = Record<'pelvis' | 'spine' | 'chest' | 'neck' | 'shL' | 'shR' | 'armL' | 'armR' | 'foreL' | 'foreR' | 'handL' | 'handR' | 'legL' | 'legR' | 'shinL' | 'shinR' | 'footL' | 'footR' | 'toeL' | 'toeR', Object3D>
interface Size { ankle: number; ball: number; toe: number; shin: number; thigh: number; upper: number; fore: number; hipDrop: number }

/** Lays a loft along z instead of y: a ring's `y` is then how far forward it is, `f` and `b` its reach up and down from the height `z`. */
const ALONG_Z = new Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1)
/** Lays a loft along x: a ring's `y` is then how far out it is, `w` its reach front and back, `f` and `b` up and down. */
const ALONG_X = new Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1)
const DEG = 180 / Math.PI

/**
 * Loose cloth hangs wide on a limb that is upright and lies close on one that is level, where it is pressed
 * between the limb and the seat, the mat or a hand. The piece has both forms and moves between them by its own slope.
 */
function drape(piece: Mesh) {
  const settle = piece.updateMatrixWorld.bind(piece)
  piece.updateMatrixWorld = (force?: boolean) => {
    settle(force)
    const e = piece.matrixWorld.elements, slope = Math.acos(Math.min(1, Math.abs(e[5]) / Math.hypot(e[4], e[5], e[6]))) * DEG
    piece.morphTargetInfluences![0] = smooth(35, 75, slope)
  }
}

/** How far a thigh is lifted forward of the pelvis, in radians. */
function lifted(leg: Object3D) { down.set(0, -1, 0).applyQuaternion(leg.quaternion); return Math.atan2(down.z, -down.y) }
/** A hinge across the hips that swings forward most of the way with whichever thigh is lifted higher: the thigh pushes the front of the shirt, it does not carry it. */
function swinging(pelvis: Object3D, y: number, legL: Object3D, legR: Object3D, share: number) {
  const node = new Object3D()
  node.position.set(0, y, 0)
  pelvis.add(node)
  const settle = node.updateMatrix.bind(node)
  node.updateMatrix = () => { node.rotation.x = -Math.min(1.25, share * Math.max(0, lifted(legL), lifted(legR))); settle() }
  return node
}
const down = new Vector3()

export function dress(j: Joints, kit: Kit, d: Size, ribSize: readonly [number, number, number]): { ribs: Mesh } {
  const { skin, tee, jeans, shoe, sole } = TONE, HIP = { y: -d.hipDrop }
  const teeIn = shade(tee, 0.45), jeansIn = shade(jeans, 0.4)
  const both = (name: 'sh' | 'arm' | 'fore' | 'hand' | 'leg' | 'shin' | 'foot' | 'toe', shape: Shape, material: Parameters<Kit['mesh']>[2]) => {
    const g = kit.geometry(shape)
    return [kit.mesh(j[`${name}L`], g, material), kit.mesh(j[`${name}R`], g, material, { mirror: true })]
  }

  // ---- trunk ----
  // The seat of the jeans. Its lowest point is where the body meets a chair.
  kit.mesh(j.pelvis, kit.geometry(new Shape().loft([
    { y: -0.096, w: 0.118, f: 0.07, b: 0.086 }, { y: -0.05, w: 0.15, f: 0.092, b: 0.1 }, { y: 0.01, w: 0.152, f: 0.094, b: 0.098 }, { y: 0.07, w: 0.146, f: 0.092, b: 0.094 },
  ], { paint: jeans, around: 24, start: { cap: 0.028 }, end: { cap: 0.02 } })), kit.cloth)
  // The T-shirt hangs in overlapping pieces: over the hips, round the waist and across the chest. Over the hips the
  // back is one piece with the pelvis, and the front is a flap over each thigh that swings forward when the thigh lifts.
  const hem = (y: number) => { const t = (y + 0.1) / 0.14; return { w: lerp(0.177, 0.168, t), f: lerp(0.116, 0.112, t) } }
  kit.mesh(j.pelvis, kit.geometry(new Shape().loft([
    { y: -0.1, w: 0.177, f: 0.104, b: 0.103, e: 2.15, tip: 0.07, dip: 0 }, { y: -0.02, w: 0.17, f: 0.106, b: 0.103, e: 2.15, tip: 0.02, dip: 0 }, { y: 0.07, w: 0.162, f: 0.11, b: 0.101, e: 2.15 }, { y: 0.12, w: 0.155, f: 0.104, b: 0.098 },
  ], { paint: tee, around: 28, start: { lip: 0.005, depth: 0.03, inside: teeIn }, end: { cap: 0.02 } })), kit.cloth)
  const FLAP = { from: -98, to: 98, thick: 0.005 }
  // Rows down the outside of the flap, round its edge and back up the inside: height, how far it is drawn in, and whether it is the inside.
  const flapRows = [[0.07, 0.12, 0], [0.04, 0.05, 0], [0.01, 0.006, 0], [-0.03, 0, 0], [-0.1, 0, 0], [-0.102, 0.4, 0], [-0.1, 1, 1], [-0.06, 1, 1], [-0.02, 1.2, 1], [0.03, 2.4, 1]]
  kit.mesh(swinging(j.pelvis, HIP.y, j.legL, j.legR, 0.8), kit.geometry(new Shape().surface(28, flapRows.length - 1, (u, v, out) => {
    const [y, inset, inside] = flapRows[Math.round(v * (flapRows.length - 1))], o = hem(Math.min(y, 0.04)), g = lerp(FLAP.from, FLAP.to, u) / DEG
    // Both ends of the arc turn in under the cloth at the sides, and the top turns in under the waist.
    const tuck = 0.05 * (1 - smooth(0, 0.1, u)) + 0.05 * smooth(0.9, 1, u)
    const k = 1 - tuck - (inside ? (inset * FLAP.thick * Math.sin(Math.PI * u) ** 0.4) / o.f : inset)
    const sin = Math.sin(g), cos = Math.cos(g)
    out.set(o.w * k * Math.sign(sin) * Math.abs(sin) ** (2 / 2.15), y - HIP.y, o.f * k * Math.sign(cos) * Math.abs(cos) ** (2 / 2.15))
  }, { paint: (_, __, v) => (flapRows[Math.round(v * (flapRows.length - 1))][2] ? teeIn : tee), flip: true })), kit.cloth)
  kit.mesh(j.spine, kit.geometry(new Shape().loft([
    { y: -0.06, w: 0.16, f: 0.108, b: 0.1, e: 2.15 }, { y: 0.03, w: 0.162, f: 0.11, b: 0.1, e: 2.15 }, { y: 0.12, w: 0.164, f: 0.11, b: 0.1, e: 2.15 }, { y: 0.19, w: 0.158, f: 0.104, b: 0.098 },
  ], { paint: tee, around: 28, start: { cap: 0.02 }, end: { cap: 0.02 } })), kit.cloth)
  // The chest is the piece that swells with each breath, so it is made to the measure the breath scales.
  const RIB_Y = 0.062
  const ribs = kit.mesh(j.chest, kit.geometry(new Shape().loft([
    { y: -0.13, w: 0.14, f: 0.072, b: 0.09, e: 2.15 }, { y: -0.04, w: 0.158, f: 0.1, b: 0.099, e: 2.15 }, { y: 0.04, w: 0.166, f: 0.112, b: 0.102, e: 2.15 }, { y: 0.09, w: 0.168, f: 0.114, b: 0.102, e: 2.15 }, { y: 0.15, w: 0.156, f: 0.094, b: 0.086 },
  ], { paint: tee, around: 28, start: { cap: 0.02 }, end: { cap: 0.03 }, at: placed(0, -RIB_Y / ribSize[1], 0, [0, 0, 0], [1 / ribSize[0], 1 / ribSize[1], 1 / ribSize[2]]) })), kit.cloth)
  ribs.position.y = RIB_Y
  ribs.scale.set(...ribSize)
  // The top of the shirt does not move with the breath: it slopes from the neck out to the shoulders and ends in a crew neck.
  kit.mesh(j.chest, kit.geometry(new Shape()
    .loft([
      { y: 0.09, w: 0.162, f: 0.098, b: 0.098, e: 2.15 }, { y: 0.15, w: 0.168, f: 0.103, b: 0.089, e: 2.15 }, { y: 0.19, w: 0.16, f: 0.09, b: 0.073 }, { y: 0.215, w: 0.12, f: 0.074, b: 0.06 }, { y: 0.234, w: 0.072, f: 0.064, b: 0.05 },
    ], { paint: tee, around: 28, start: { cap: 0.02 }, end: { cap: 0.006 } })
    .hoop(0.064, 0.056, 0.007, shade(tee, 1.25), { at: placed(0, 0.236, 0.007, [10, 0, 0]) })), kit.cloth)
  kit.mesh(j.chest, kit.geometry(new Shape().ball(0, 0.226, 0.006, 0.058, 0.02, 0.052, skin)), kit.skin)
  kit.mesh(j.neck, kit.geometry(new Shape().loft([
    { y: -0.05, w: 0.052, f: 0.052, b: 0.05 }, { y: 0.02, w: 0.045, f: 0.046, b: 0.048 }, { y: 0.095, w: 0.043, f: 0.044, b: 0.05 },
  ], { paint: skin, end: { cap: 0.01 } })), kit.skin)

  // ---- arms ----
  // The shoulder of the shirt lies along the collarbone and rises with a shrug. Its outer end sits inside the top of the sleeve.
  both('sh', new Shape().loft([
    { y: 0, w: 0.058, z: 0.014, f: 0.034, b: 0.05 }, { y: 0.06, w: 0.07, z: 0.011, f: 0.032, b: 0.055 }, { y: 0.12, w: 0.07, z: 0.006, f: 0.03, b: 0.05 }, { y: 0.17, w: 0.064, z: 0, f: 0.028, b: 0.045 },
  ], { paint: tee, around: 20, start: { cap: 0.01 }, end: { cap: 0.035 }, at: ALONG_X }), kit.cloth)
  // A loose sleeve to the middle of the upper arm, open at the end, with the arm coming out of its shadow.
  both('arm', new Shape().loft([
    { y: 0, w: 0.052, f: 0.058, b: 0.058 }, { y: -0.07, w: 0.06, f: 0.064, x: 0.003 }, { y: -0.145, w: 0.067, f: 0.069, x: 0.006 },
  ], { paint: tee, around: 22, start: { cap: 0.022 }, end: { lip: 0.006, depth: 0.03, inside: teeIn } }), kit.cloth)
  both('arm', new Shape().loft([
    { y: -0.06, w: 0.045, f: 0.047 }, { y: -0.12, w: 0.047, f: 0.05 }, { y: -0.2, w: 0.042, f: 0.044 }, { y: -d.upper, w: 0.038, f: 0.04 },
  ], { paint: skin, start: { cap: 0.02 }, end: { cap: 0.038 } }), kit.skin)
  both('fore', new Shape().loft([
    { y: 0, w: 0.038, f: 0.04 }, { y: -0.06, w: 0.04, f: 0.042 }, { y: -0.14, w: 0.035, f: 0.036 }, { y: -0.21, w: 0.027, f: 0.03 }, { y: -d.fore, w: 0.025, f: 0.029 },
  ], { paint: skin, start: { cap: 0.038 }, end: { cap: 0.02 } }), kit.skin)
  // A hand with the fingers together and the thumb apart. Its palm is flat where it rests on a chair back, a wall or the mat.
  const palm = (_: unknown, u: number) => skin.clone().lerp(TONE.palm, smooth(0.3, 0.12, Math.min(u, 1 - u)))
  both('hand', new Shape()
    .loft([
      { y: 0, w: 0.027, f: 0.031, b: 0.017 }, { y: -0.03, w: 0.038, f: 0.027, b: 0.015 }, { y: -0.065, w: 0.043, f: 0.024, b: 0.014, e: 2.4 },
      { y: -0.1, w: 0.04, f: 0.021, b: 0.012, e: 2.6 }, { y: -0.132, w: 0.034, f: 0.017, b: 0.01, e: 2.6 },
    ], { paint: palm, start: { cap: 0.012 }, end: { cap: 0.016 }, at: placed(0, 0, 0, [0, -90, 0]) })
    .loft([{ y: 0, w: 0.012, f: 0.011 }, { y: -0.03, w: 0.011, f: 0.0105 }, { y: -0.052, w: 0.009, f: 0.009 }], { paint: skin, around: 12, rows: 3, start: { cap: 0.011 }, end: { cap: 0.01 }, at: placed(-0.008, -0.026, 0.034, [-28, 0, 8]) }), kit.skin)

  // ---- legs ----
  // Wide-leg jeans. Standing, each leg is a broad column; lying or seated it settles onto the thigh and shin.
  const thigh: Ring[] = [{ y: 0, w: 0.056, f: 0.088, b: 0.084 }, { y: -0.08, w: 0.058, f: 0.09, b: 0.085 }, { y: -0.17, w: 0.078, f: 0.09, b: 0.086, x: 0.006 }, { y: -0.34, w: 0.086, f: 0.086, b: 0.08, x: 0.006 }, { y: -d.thigh, w: 0.086, f: 0.086, b: 0.08, x: 0.006 }]
  const thighClose: Ring[] = [{ y: 0, w: 0.066, f: 0.088, b: 0.084 }, { y: -0.08, w: 0.07, f: 0.083, b: 0.0792 }, { y: -0.17, w: 0.074, f: 0.078, b: 0.0737 }, { y: -0.34, w: 0.074, f: 0.072, b: 0.0634 }, { y: -d.thigh, w: 0.078, f: 0.074, b: 0.068 }]
  both('leg', new Shape().loft(thigh, { paint: jeans, around: 24, other: thighClose, start: { cap: 0.06 }, end: { cap: 0.075 } }), kit.cloth).forEach(drape)
  const shin: Ring[] = [{ y: 0, w: 0.086, f: 0.086, b: 0.08, x: 0.006 }, { y: -0.08, w: 0.086, f: 0.086, b: 0.08, x: 0.006 }, { y: -0.2, w: 0.089, f: 0.092, b: 0.08, x: 0.006 }, { y: -0.32, w: 0.092, f: 0.1, b: 0.08, x: 0.006 }, { y: -0.44, w: 0.096, f: 0.112, b: 0.078, x: 0.006, tip: 0.012 }]
  const shinClose: Ring[] = [{ y: 0, w: 0.078, f: 0.074, b: 0.068 }, { y: -0.08, w: 0.077, f: 0.07, b: 0.066 }, { y: -0.2, w: 0.076, f: 0.066, b: 0.062 }, { y: -0.32, w: 0.078, f: 0.07, b: 0.062 }, { y: -0.44, w: 0.086, f: 0.09, b: 0.066, tip: 0.012 }]
  both('shin', new Shape().loft(shin, { paint: jeans, around: 24, other: shinClose, start: { cap: 0.075 }, end: { lip: 0.007, depth: 0.05, inside: jeansIn } }), kit.cloth).forEach(drape)
  both('shin', new Shape().loft([{ y: -0.3, w: 0.036, f: 0.04 }, { y: -d.shin, w: 0.034, f: 0.038 }], { paint: skin, around: 12, rows: 2 }), kit.skin)

  // ---- sneakers ----
  // The sole lies on the floor from heel to ball; in front of that the toe has its own piece, and each ends in a
  // round about the toe joint so that the shoe can bend there with no gap and nothing dipping under the floor.
  const floor = -d.ankle, hinge = floor + d.toe, top = floor + 0.025
  const round = (deg: number, sign: 1 | -1, from: number, hingeY: number, topY: number, w: number): Ring => {
    const g = deg / DEG, low = hingeY - d.toe * Math.cos(g)
    return { y: from + sign * d.toe * Math.sin(g), w, z: (topY + low) / 2, f: (topY - low) / 2, e: 5 }
  }
  both('foot', new Shape()
    .loft([
      { y: -0.045, w: 0.031, z: (top + floor) / 2 + 0.00125, f: 0.01125, e: 5 }, { y: -0.02, w: 0.041, z: (top + floor) / 2 + 0.00025, f: 0.01225, e: 5 }, { y: 0.01, w: 0.044, z: (top + floor) / 2, f: 0.0125, e: 5 }, { y: 0.04, w: 0.046, z: (top + floor) / 2, f: 0.0125, e: 5 },
      { y: 0.09, w: 0.05, z: (top + floor) / 2, f: 0.0125, e: 5 }, { y: d.ball, w: 0.052, z: (top + floor) / 2, f: 0.0125, e: 5 },
      round(30, 1, d.ball, hinge, top, 0.052), round(60, 1, d.ball, hinge, top, 0.051), round(85, 1, d.ball, hinge, top, 0.05),
    ], { paint: sole, around: 24, rows: 3, start: { cap: 0.006 }, end: { cap: 0.002 }, at: ALONG_Z })
    .loft([
      { y: -0.046, w: 0.029, z: top - 0.002, f: 0.05, b: 0.001, e: 2.4 }, { y: -0.02, w: 0.039, z: top - 0.002, f: 0.058, b: 0.001, e: 2.4 }, { y: 0.02, w: 0.043, z: top - 0.002, f: 0.052, b: 0.001, e: 2.4 },
      { y: 0.07, w: 0.046, z: top - 0.002, f: 0.036, b: 0.001, e: 2.4 }, { y: 0.11, w: 0.049, z: top - 0.002, f: 0.027, b: 0.001, e: 2.4 }, { y: 0.14, w: 0.049, z: top - 0.002, f: 0.024, b: 0.001, e: 2.4 },
    ], { paint: shoe, around: 24, rows: 3, start: { cap: 0.012 }, end: { cap: 0.012 }, at: ALONG_Z })
    .ball(0, -0.02, -0.055, 0.011, 0.015, 0.005, TONE.red, { around: 10, rows: 6 }), kit.leather)
  const toeFloor = -d.toe, toeTop = toeFloor + 0.025
  both('toe', new Shape()
    .loft([
      round(85, -1, 0, 0, toeTop, 0.05), round(60, -1, 0, 0, toeTop, 0.051), round(30, -1, 0, 0, toeTop, 0.052),
      { y: 0, w: 0.052, z: (toeTop + toeFloor) / 2, f: 0.0125, e: 5 }, { y: 0.03, w: 0.05, z: (toeTop + toeFloor) / 2, f: 0.0125, e: 5 },
      { y: 0.052, w: 0.042, z: (toeTop + toeFloor) / 2 + 0.001, f: 0.0115, e: 5 }, { y: 0.066, w: 0.028, z: (toeTop + toeFloor) / 2 + 0.003, f: 0.0095, e: 4 },
    ], { paint: sole, around: 24, rows: 3, start: { cap: 0.002 }, end: { cap: 0.008 }, at: ALONG_Z })
    .loft([
      { y: -0.018, w: 0.047, z: toeTop - 0.002, f: 0.022, b: 0.001, e: 2.4 }, { y: 0, w: 0.049, z: toeTop - 0.002, f: 0.024, b: 0.001, e: 2.4 }, { y: 0.03, w: 0.047, z: toeTop - 0.002, f: 0.022, b: 0.001, e: 2.4 },
      { y: 0.052, w: 0.039, z: toeTop - 0.002, f: 0.017, b: 0.001, e: 2.4 }, { y: 0.064, w: 0.027, z: toeTop - 0.002, f: 0.011, b: 0.001, e: 2.4 },
    ], { paint: shoe, around: 24, rows: 3, start: { cap: 0.01 }, end: { cap: 0.008 }, at: ALONG_Z })
    .ball(0.047, 0.012, 0.012, 0.003, 0.006, 0.012, TONE.green, { around: 10, rows: 6 }), kit.leather)

  return { ribs }
}
