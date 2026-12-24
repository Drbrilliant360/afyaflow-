/**
 * The body and its clothes: a black T-shirt, wide-leg jeans and white sneakers, with the arms, hands and neck
 * showing. Every piece rides on one joint; where two meet they overlap, so nothing opens when a joint bends.
 * A few pieces have a second form, for cloth that is pressed or pulled.
 */
import { Matrix4, Object3D, Quaternion, Vector3, type Mesh } from 'three'
import { hex, lerp, placed, shade, Shape, smooth, type Paint, type Ring } from './build'
import { TONE, type Kit } from './kit'

type Joints = Record<'pelvis' | 'spine' | 'chest' | 'neck' | 'shL' | 'shR' | 'armL' | 'armR' | 'foreL' | 'foreR' | 'handL' | 'handR' | 'legL' | 'legR' | 'shinL' | 'shinR' | 'footL' | 'footR' | 'toeL' | 'toeR', Object3D>
interface Size { ankle: number; ball: number; toe: number; shin: number; thigh: number; upper: number; fore: number; hipDrop: number }

/** Lays a loft along z instead of y: a ring's `y` is then how far forward it is, `f` and `b` its reach up and down from the height `z`. */
const ALONG_Z = new Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1)
/** Lays a loft along x: a ring's `y` is then how far out it is, `w` its reach front and back, `f` and `b` up and down. */
const ALONG_X = new Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1)
const DEG = 180 / Math.PI
const spot = new Vector3(), REST = new Quaternion()

/** Sets how far a piece is in its second form each time the figure is posed. */
function reshape(piece: Mesh, amount: () => number) {
  const settle = piece.updateMatrixWorld.bind(piece)
  piece.updateMatrixWorld = (force?: boolean) => { settle(force); piece.morphTargetInfluences![0] = amount() }
  return piece
}
/**
 * Loose cloth hangs wide on a leg that is upright and lies close on one that is level, where it is pressed between
 * the leg and the seat, the mat or a hand. A knee bent far pulls it close as well.
 */
function drape(piece: Mesh, knee: Object3D) {
  return reshape(piece, () => {
    const e = piece.matrixWorld.elements, slope = Math.acos(Math.min(1, Math.abs(e[5]) / Math.hypot(e[4], e[5], e[6]))) * DEG
    return Math.max(smooth(35, 75, slope), smooth(70, 115, 2 * Math.acos(Math.min(1, Math.abs(knee.quaternion.w))) * DEG))
  })
}
/** How far a thigh is lifted forward of the pelvis, in radians. */
function lifted(leg: Object3D) { spot.set(0, -1, 0).applyQuaternion(leg.quaternion); return Math.atan2(spot.z, -spot.y) }
/** A hinge across the hips that swings forward most of the way with whichever thigh is lifted higher: the thigh pushes the front of the shirt, it does not carry it. */
function swinging(pelvis: Object3D, y: number, legL: Object3D, legR: Object3D, share: number) {
  const node = new Object3D()
  node.position.set(0, y, 0)
  pelvis.add(node)
  const settle = node.updateMatrix.bind(node)
  node.updateMatrix = () => {
    // With one knee drawn far up and the other leg straight, the cloth lies between the two rather than following the higher one all the way.
    const l = lifted(legL), r = lifted(legR), lift = Math.max(0, Math.min(Math.max(l, r), Math.min(l, r) + 0.87))
    // A thigh lifted a little carries the cloth with it; lifted level, as in sitting, it has run in under the cloth.
    node.rotation.x = -lift * lerp(1, share, smooth(0.6, 1.5, lift))
    settle()
  }
  return node
}

/**
 * A hinge across the hips for the back of the shirt: when the trunk leans forward the cloth there still hangs down,
 * most of the way. A leg stretched out behind holds it back.
 */
function hanging(pelvis: Object3D, y: number, legL: Object3D, legR: Object3D, share: number) {
  const node = new Object3D()
  node.position.set(0, y, 0)
  pelvis.add(node)
  const settle = node.updateMatrix.bind(node)
  node.updateMatrix = () => {
    // The second row of the pelvis's turn is the upright of the world as the pelvis sees it.
    const e = pelvis.matrixWorld.elements, lean = Math.max(0, Math.min(0.9, -Math.atan2(e[9], e[5])))
    node.rotation.x = -Math.max(0, Math.min(share * lean, 0.14 + Math.min(lifted(legL), lifted(legR))))
    settle()
  }
  return node
}

export function dress(j: Joints, kit: Kit, d: Size, ribSize: readonly [number, number, number]): { ribs: Mesh } {
  const { skin, tee, shoe, sole } = TONE, HIP = { y: -d.hipDrop }
  const teeIn = shade(tee, 0.45), jeansIn = shade(TONE.jeans, 0.4)
  const both = (name: 'sh' | 'arm' | 'fore' | 'hand' | 'leg' | 'shin' | 'foot' | 'toe', shape: Shape, material: Parameters<Kit['mesh']>[2]) => {
    const g = kit.geometry(shape)
    return [kit.mesh(j[`${name}L`], g, material), kit.mesh(j[`${name}R`], g, material, { mirror: true })]
  }
  // Denim: worn a little paler down the front of the leg, deeper at the seams on either side.
  const denim = (_: Vector3, u: number) => shade(TONE.jeans, 1 + 0.1 * Math.max(0, Math.cos(u * Math.PI * 2)) ** 2 - 0.07 * Math.exp(-(((Math.abs(u - 0.5) - 0.25) / 0.03) ** 2)))

  // ---- trunk ----
  // The seat of the jeans. Its lowest point is where the body meets a chair. From the side it is round about the hips,
  // so that the shirt can swing over it front and back.
  kit.mesh(j.pelvis, kit.geometry(new Shape().loft([
    { y: -0.096, w: 0.118, f: 0.07, b: 0.07 }, { y: -0.05, w: 0.146, f: 0.092, b: 0.09 }, { y: 0.01, w: 0.138, f: 0.094, b: 0.09 }, { y: 0.07, w: 0.132, f: 0.092, b: 0.09 },
  ], { paint: TONE.jeans, around: 24, start: { cap: 0.028 }, end: { cap: 0.02 } })), kit.cloth)

  // The T-shirt hangs in overlapping pieces: over the hips, round the waist and across the chest. A hand set on the
  // hip presses the loose cloth in at the waist: the pieces there have a narrower form for that.
  const onHip = () => {
    let near = 1
    for (const hand of [j.handL, j.handR]) { j.pelvis.worldToLocal(hand.getWorldPosition(spot)); near = Math.min(near, Math.hypot(Math.abs(spot.x) - 0.187, spot.y - 0.066, spot.z)) }
    return 1 - smooth(0.04, 0.11, near)
  }
  // Over the hips a short band is one piece with the pelvis. Below it the cloth hangs in two flaps hinged across the hips:
  // the front swings forward when a thigh lifts, and the back hangs down when the trunk leans forward.
  const hem = (y: number, pressed = false) => { const t = (y + 0.1) / 0.14; return { w: lerp(0.177, 0.168, t) - (pressed ? 0.022 * smooth(-0.02, 0.04, y) : 0), f: lerp(0.116, 0.112, t), b: 0.103 } }
  // Where one piece runs in under the next (`under`), it takes the light as if it went straight on, so no line shows across the shirt.
  reshape(kit.mesh(j.pelvis, kit.geometry(new Shape().loft([
    { y: -0.04, w: 0.1725, f: 0.106, b: 0.1012, e: 2.15, tip: 0.01, dip: 0.02 }, { y: 0.02, w: 0.166, f: 0.108, b: 0.099, e: 2.15 }, { y: 0.07, w: 0.162, f: 0.11, b: 0.101, e: 2.15 }, { y: 0.12, w: 0.155, f: 0.104, b: 0.098, under: true },
  ], {
    paint: tee, around: 28, start: { lip: 0.005, depth: 0.02, inside: teeIn }, end: { cap: 0.02 },
    other: [{ y: -0.04, w: 0.167, f: 0.106, b: 0.1012, e: 2.15, tip: 0.01, dip: 0.02 }, { y: 0.02, w: 0.147, f: 0.108, b: 0.099, e: 2.15 }, { y: 0.07, w: 0.142, f: 0.11, b: 0.101, e: 2.15 }, { y: 0.12, w: 0.14, f: 0.104, b: 0.098, under: true }],
  })), kit.cloth), onHip)
  // Rows down the outside of a flap, round its edge and back up the inside: height, how far it is drawn in, and whether it is the inside.
  // The front flap reaches up under the band; the back one starts at the hinge, so that nothing of it swings out behind when it hangs forward.
  const edge = [[-0.1, 0, 0], [-0.102, 0.4, 0], [-0.1, 1, 1], [-0.06, 1, 1]]
  const frontRows = [[0.07, 0.12, 0], [0.04, 0.05, 0], [0.01, 0.006, 0], [-0.03, 0, 0], ...edge, [-0.02, 1.2, 1], [0.03, 2.4, 1]]
  const backRows = [[-0.022, 0.1, 0], [-0.034, 0.03, 0], [-0.05, 0, 0], [-0.075, 0, 0], ...edge, [-0.045, 1.4, 1], [-0.03, 3, 1]]
  // `straight` gives the flap without its tucks, which is how it takes the light.
  const flap = (rows: number[][], from: number, to: number, pressed: boolean, straight = false) => (u: number, v: number, out: Vector3) => {
    const row = Math.round(v * (rows.length - 1)), [y, inset, inside] = rows[row], o = hem(Math.min(y, 0.04), pressed), g = lerp(from, to, u) / DEG
    // Both ends of the arc turn in under the other flap at the sides, and the top turns in under the band.
    const tuck = straight ? 0 : 0.05 * (1 - smooth(0, 0.1, u)) + 0.05 * smooth(0.9, 1, u), sin = Math.sin(g), cos = Math.cos(g), deep = cos >= 0 ? o.f : o.b
    const k = 1 - tuck - (inside ? (inset * 0.005 * Math.sin(Math.PI * u) ** 0.4) / deep : straight && row < rows.findIndex((r) => !r[1]) ? 0 : inset)
    out.set(o.w * k * Math.sign(sin) * Math.abs(sin) ** (2 / 2.15), y - HIP.y, deep * k * Math.sign(cos) * Math.abs(cos) ** (2 / 2.15))
  }
  const flapMesh = (hinge: Object3D, rows: number[][], from: number, to: number) => reshape(kit.mesh(hinge, kit.geometry(new Shape().surface(28, rows.length - 1, flap(rows, from, to, false), {
    paint: (_, __, v) => (rows[Math.round(v * (rows.length - 1))][2] ? teeIn : tee), flip: true, other: flap(rows, from, to, true), lit: flap(rows, from, to, false, true), otherLit: flap(rows, from, to, true, true),
  })), kit.cloth), onHip)
  flapMesh(swinging(j.pelvis, HIP.y, j.legL, j.legR, 0.8), frontRows, -98, 98)
  flapMesh(hanging(j.pelvis, HIP.y, j.legL, j.legR, 0.75), backRows, 82, 278)
  reshape(kit.mesh(j.spine, kit.geometry(new Shape().loft([
    { y: -0.06, w: 0.157, f: 0.104, b: 0.096, e: 2.15, under: true }, { y: 0.03, w: 0.162, f: 0.11, b: 0.1, e: 2.15 }, { y: 0.12, w: 0.162, f: 0.11, b: 0.1, e: 2.15 }, { y: 0.19, w: 0.156, f: 0.104, b: 0.098, under: true },
  ], {
    paint: tee, around: 28, start: { cap: 0.02 }, end: { cap: 0.02 },
    other: [{ y: -0.06, w: 0.14, f: 0.104, b: 0.096, e: 2.15, under: true }, { y: 0.03, w: 0.142, f: 0.11, b: 0.1, e: 2.15 }, { y: 0.12, w: 0.152, f: 0.11, b: 0.1, e: 2.15 }, { y: 0.19, w: 0.156, f: 0.104, b: 0.098, under: true }],
  })), kit.cloth), onHip)

  // The chest is the piece that swells with each breath, so it is made to the measure the breath scales. It runs in
  // under the pieces above and below it, so that it swells without a step. A small white leaf sits on the left of it.
  const RIB_Y = 0.062, measure = placed(0, -RIB_Y / ribSize[1], 0, [0, 0, 0], [1 / ribSize[0], 1 / ribSize[1], 1 / ribSize[2]])
  const leaf = measure.clone().multiply(placed(0.074, 0.108, 0.1035, [-14, 19, -32]))
  // A full breath (see pose.ts) makes the piece this much larger each way and moves it this far forward. Its top edge
  // is under the yoke, which does not move: the second form holds that edge where it is, so that it does not come out.
  const BREATH = { x: 0.035, y: 0.015, z: 0.13, forward: 0.012 }
  const held = (r: Ring): Ring => ({ ...r, y: RIB_Y + (r.y - RIB_Y) / (1 + BREATH.y), w: r.w / (1 + BREATH.x), z: ((r.z ?? 0) - BREATH.forward) / (1 + BREATH.z), f: r.f / (1 + BREATH.z), b: (r.b ?? r.f) / (1 + BREATH.z) })
  const chest: Ring[] = [
    { y: -0.13, w: 0.14, f: 0.072, b: 0.09, e: 2.15, under: true }, { y: -0.04, w: 0.156, f: 0.1, b: 0.099, e: 2.15, under: true }, { y: 0.04, w: 0.163, f: 0.112, b: 0.102, e: 2.15 }, { y: 0.09, w: 0.165, f: 0.114, b: 0.102, e: 2.15 }, { y: 0.15, w: 0.154, f: 0.094, b: 0.086, under: true },
  ]
  const ribs = reshape(kit.mesh(j.chest, kit.geometry(new Shape()
    .loft(chest, { paint: tee, around: 28, start: { cap: 0.02 }, end: { cap: 0.03 }, at: measure, other: chest.map((r, k) => (k === chest.length - 1 ? held(r) : r)) })
    .surface(8, 2, (u, v, out) => out.set((v - 0.5) * 0.017 * Math.sin(Math.PI * u) ** 0.75 * (1 - 0.35 * u), (u - 0.5) * 0.034, 0), { paint: hex(0xe9e6e0), at: leaf, flip: true })), kit.cloth),
    () => { const grown = ribs.scale.z / ribSize[2] - 1; return (grown * (1 + BREATH.z)) / (BREATH.z * (1 + grown)) })
  ribs.position.y = RIB_Y
  ribs.scale.set(...ribSize)
  // The top of the shirt does not move with the breath: it slopes from the neck out to the shoulders and ends in a crew neck.
  kit.mesh(j.chest, kit.geometry(new Shape()
    .loft([
      { y: 0.09, w: 0.16, f: 0.098, b: 0.098, e: 2.15, under: true }, { y: 0.15, w: 0.165, f: 0.103, b: 0.089, e: 2.15 }, { y: 0.19, w: 0.158, f: 0.09, b: 0.073 }, { y: 0.215, w: 0.12, f: 0.074, b: 0.06 }, { y: 0.234, w: 0.072, f: 0.064, b: 0.05 },
    ], { paint: tee, around: 28, start: { cap: 0.02 }, end: { cap: 0.006 } })
    .hoop(0.064, 0.056, 0.007, shade(tee, 1.3), { at: placed(0, 0.236, 0.007, [10, 0, 0]) })), kit.cloth)
  kit.mesh(j.chest, kit.geometry(new Shape().ball(0, 0.226, 0.006, 0.058, 0.02, 0.052, skin)), kit.skin)
  kit.mesh(j.neck, kit.geometry(new Shape().loft([
    { y: -0.05, w: 0.052, f: 0.052, b: 0.05 }, { y: 0.02, w: 0.045, f: 0.046, b: 0.048 }, { y: 0.095, w: 0.043, f: 0.044, b: 0.05 },
  ], { paint: skin, end: { cap: 0.01 } })), kit.skin)

  // ---- arms ----
  // The shoulder of the shirt lies along the collarbone and rises with a shrug. Its outer end sits over the top of the sleeve.
  // Between it and the neck a second piece rises half as far, so that a shrug lifts the whole slope of the shoulder.
  const slope = kit.geometry(new Shape().loft([
    { y: -0.01, w: 0.054, z: 0.012, f: 0.033, b: 0.045 }, { y: 0.05, w: 0.066, z: 0.008, f: 0.031, b: 0.05 }, { y: 0.11, w: 0.066, z: 0.001, f: 0.028, b: 0.045 },
  ], { paint: tee, around: 18, start: { cap: 0.01 }, end: { cap: 0.03 }, at: ALONG_X }))
  for (const [sh, mirror] of [[j.shL, false], [j.shR, true]] as const) {
    const half = new Object3D()
    half.position.copy(sh.position)
    j.chest.add(half)
    const settle = half.updateMatrix.bind(half)
    half.updateMatrix = () => { half.quaternion.slerpQuaternions(REST, sh.quaternion, 0.5); settle() }
    kit.mesh(half, slope, kit.cloth, { mirror })
  }
  both('sh', new Shape().loft([
    { y: 0, w: 0.058, z: 0.014, f: 0.034, b: 0.05 }, { y: 0.06, w: 0.07, z: 0.009, f: 0.032, b: 0.055 }, { y: 0.12, w: 0.07, z: 0.002, f: 0.03, b: 0.05 }, { y: 0.17, w: 0.064, z: -0.006, f: 0.028, b: 0.042 },
  ], { paint: tee, around: 20, start: { cap: 0.01 }, end: { cap: 0.035 }, at: ALONG_X }), kit.cloth)
  // A loose sleeve to the middle of the upper arm, open at the end, with the arm coming out of its shadow.
  both('arm', new Shape().loft([
    { y: 0, w: 0.052, f: 0.058, b: 0.058 }, { y: -0.07, w: 0.06, f: 0.064, x: 0.003 }, { y: -0.145, w: 0.067, f: 0.069, x: 0.006 },
  ], { paint: tee, around: 22, start: { cap: 0.02 }, end: { lip: 0.006, depth: 0.03, inside: teeIn } }), kit.cloth)
  both('arm', new Shape().loft([
    { y: -0.06, w: 0.045, f: 0.047 }, { y: -0.12, w: 0.047, f: 0.05 }, { y: -0.2, w: 0.042, f: 0.044 }, { y: -d.upper, w: 0.038, f: 0.04 },
  ], { paint: skin, start: { cap: 0.02 }, end: { cap: 0.038 } }), kit.skin)
  both('fore', new Shape().loft([
    { y: 0, w: 0.038, f: 0.04 }, { y: -0.06, w: 0.04, f: 0.042 }, { y: -0.14, w: 0.035, f: 0.036 }, { y: -0.21, w: 0.027, f: 0.03 }, { y: -d.fore, w: 0.025, f: 0.029 },
  ], { paint: skin, start: { cap: 0.038 }, end: { cap: 0.02 } }), kit.skin)
  // A slim gold watch on the left wrist, its face on the back of the wrist.
  kit.mesh(j.foreL, kit.geometry(new Shape()
    .hoop(0.0285, 0.0322, 0.0022, TONE.gold, { around: 24, sides: 6, ry: 0.0055, at: placed(0, -0.218, 0) })
    .ball(0.0298, -0.218, 0, 0.0034, 0.0115, 0.0115, TONE.gold, { around: 14, rows: 8 })
    .ball(0.0312, -0.218, 0, 0.0026, 0.0085, 0.0085, hex(0xf1ead9), { around: 12, rows: 6 })), kit.metal, { shadow: false })
  // A hand with the fingers together and the thumb apart. Its palm is flat where it rests on a chair back, a wall or the mat.
  // When something is put in the hand (the studio hangs a dumbbell there), it closes into a fist round it.
  const palm: Paint = (_, u) => skin.clone().lerp(TONE.palm, smooth(0.3, 0.12, Math.min(u, 1 - u)))
  const mine = new Set<Object3D>()
  both('hand', new Shape()
    .loft([
      { y: 0, w: 0.027, f: 0.031, b: 0.017 }, { y: -0.03, w: 0.038, f: 0.027, b: 0.015 }, { y: -0.065, w: 0.043, f: 0.024, b: 0.014, e: 2.4 },
      { y: -0.1, w: 0.04, f: 0.021, b: 0.012, e: 2.6 }, { y: -0.132, w: 0.034, f: 0.017, b: 0.01, e: 2.6 },
    ], {
      paint: palm, start: { cap: 0.012 }, end: { cap: 0.016 }, at: placed(0, 0, 0, [0, -90, 0]),
      other: [{ y: 0, w: 0.027, f: 0.031, b: 0.018 }, { y: -0.03, w: 0.037, f: 0.031, b: 0.025 }, { y: -0.062, w: 0.041, f: 0.035, b: 0.031, e: 2.4 }, { y: -0.088, w: 0.039, f: 0.032, b: 0.03, e: 2.4 }, { y: -0.103, w: 0.032, f: 0.024, b: 0.023, e: 2.3 }],
    })
    .loft([{ y: 0, w: 0.012, f: 0.011 }, { y: -0.03, w: 0.011, f: 0.0105 }, { y: -0.052, w: 0.009, f: 0.009 }], { paint: skin, around: 12, rows: 3, start: { cap: 0.011 }, end: { cap: 0.01 }, at: placed(-0.008, -0.026, 0.034, [-28, 0, 8]) }), kit.skin)
    .forEach((hand) => { mine.add(hand); reshape(hand, () => (hand.parent!.children.some((held) => held.visible && !mine.has(held)) ? 1 : 0)) })

  // ---- legs ----
  // Wide-leg jeans. Standing, each leg is a broad column; lying, seated or bent far it settles onto the thigh and shin.
  const thigh: Ring[] = [{ y: 0, w: 0.056, f: 0.08, b: 0.07 }, { y: -0.08, w: 0.058, f: 0.083, b: 0.073 }, { y: -0.17, w: 0.078, f: 0.09, b: 0.086, x: 0.006 }, { y: -0.34, w: 0.086, f: 0.086, b: 0.08, x: 0.006 }, { y: -d.thigh, w: 0.086, f: 0.086, b: 0.08, x: 0.006 }]
  const thighClose: Ring[] = [{ y: 0, w: 0.066, f: 0.088, b: 0.084 }, { y: -0.08, w: 0.07, f: 0.083, b: 0.0792 }, { y: -0.17, w: 0.074, f: 0.078, b: 0.0737 }, { y: -0.34, w: 0.072, f: 0.07, b: 0.0634 }, { y: -d.thigh, w: 0.074, f: 0.072, b: 0.066 }]
  both('leg', new Shape().loft(thigh, { paint: denim, around: 24, other: thighClose, start: { cap: 0.06 }, end: { cap: 0.075 } }), kit.cloth).forEach((piece, k) => drape(piece, k ? j.shinR : j.shinL))
  const shin: Ring[] = [{ y: 0, w: 0.086, f: 0.086, b: 0.08, x: 0.006 }, { y: -0.08, w: 0.086, f: 0.086, b: 0.08, x: 0.006 }, { y: -0.2, w: 0.089, f: 0.092, b: 0.08, x: 0.006 }, { y: -0.32, w: 0.092, f: 0.1, b: 0.08, x: 0.006 }, { y: -0.44, w: 0.096, f: 0.112, b: 0.078, x: 0.006, tip: 0.012 }]
  const shinClose: Ring[] = [{ y: 0, w: 0.074, f: 0.072, b: 0.066 }, { y: -0.08, w: 0.066, f: 0.061, b: 0.06 }, { y: -0.2, w: 0.064, f: 0.058, b: 0.059 }, { y: -0.32, w: 0.074, f: 0.066, b: 0.061 }, { y: -0.44, w: 0.086, f: 0.09, b: 0.066, tip: 0.012 }]
  // The hem is turned up and stitched: a deeper band of blue round the bottom of each leg.
  const cuff: Paint = (p, u) => shade(denim(p, u), p.y < -0.418 ? 0.86 : 1)
  both('shin', new Shape().loft(shin, { paint: cuff, around: 24, other: shinClose, start: { cap: 0.075 }, end: { lip: 0.007, depth: 0.05, inside: jeansIn } }), kit.cloth).forEach((piece, k) => drape(piece, k ? j.shinR : j.shinL))
  both('shin', new Shape().loft([{ y: -0.3, w: 0.036, f: 0.04 }, { y: -d.shin, w: 0.034, f: 0.038 }], { paint: skin, around: 12, rows: 2 }), kit.skin)

  // ---- sneakers ----
  // The sole lies on the floor from heel to ball; in front of that the toe has its own piece, and each ends in a
  // round about the toe joint so that the shoe can bend there with no gap and nothing dipping under the floor.
  // The heel is cut back a little at the bottom, as a sneaker's is: lying down, the shoe rests on the mat by it.
  const floor = -d.ankle, hinge = floor + d.toe, top = floor + 0.025, mid = (top + floor) / 2
  const round = (deg: number, sign: 1 | -1, from: number, hingeY: number, topY: number, w: number): Ring => {
    const g = deg / DEG, low = hingeY - d.toe * Math.cos(g)
    return { y: from + sign * d.toe * Math.sin(g), w, z: (topY + low) / 2, f: (topY - low) / 2, e: 5 }
  }
  const laces = new Shape()
  for (const [z, y, w] of [[0.045, -0.0075, 0.02], [0.066, -0.014, 0.022], [0.087, -0.0195, 0.024], [0.108, -0.024, 0.025]]) laces.ball(0, y, z, w, 0.0026, 0.004, hex(0xc9c5bf), { around: 10, rows: 6 })
  both('foot', new Shape()
    .loft([
      { y: -0.045, w: 0.031, z: mid + 0.00125, f: 0.01125, e: 5 }, { y: -0.02, w: 0.041, z: mid + 0.00025, f: 0.01225, e: 5 }, { y: 0.01, w: 0.044, z: mid, f: 0.0125, e: 5 }, { y: 0.04, w: 0.046, z: mid, f: 0.0125, e: 5 },
      { y: 0.09, w: 0.05, z: mid, f: 0.0125, e: 5 }, { y: d.ball, w: 0.052, z: mid, f: 0.0125, e: 5 },
      round(30, 1, d.ball, hinge, top, 0.052), round(60, 1, d.ball, hinge, top, 0.051), round(85, 1, d.ball, hinge, top, 0.05),
    ], { paint: sole, around: 18, rows: 2, start: { cap: 0.006 }, end: { cap: 0.002 }, at: ALONG_Z })
    .loft([
      { y: -0.046, w: 0.029, z: top - 0.002, f: 0.05, b: 0.001, e: 2.4 }, { y: -0.02, w: 0.039, z: top - 0.002, f: 0.058, b: 0.001, e: 2.4 }, { y: 0.02, w: 0.043, z: top - 0.002, f: 0.052, b: 0.001, e: 2.4 },
      { y: 0.07, w: 0.046, z: top - 0.002, f: 0.036, b: 0.001, e: 2.4 }, { y: 0.11, w: 0.049, z: top - 0.002, f: 0.027, b: 0.001, e: 2.4 }, { y: 0.14, w: 0.049, z: top - 0.002, f: 0.024, b: 0.001, e: 2.4 },
    ], { paint: shoe, around: 18, rows: 2, start: { cap: 0.012 }, end: { cap: 0.012 }, at: ALONG_Z })
    // A red tab at the heel.
    .ball(0, -0.02, -0.055, 0.011, 0.015, 0.005, TONE.red, { around: 10, rows: 6 }), kit.leather)
  for (const lace of both('foot', laces, kit.leather)) lace.castShadow = false
  const toeFloor = -d.toe, toeTop = toeFloor + 0.025, toeMid = (toeTop + toeFloor) / 2
  both('toe', new Shape()
    .loft([
      round(85, -1, 0, 0, toeTop, 0.05), round(60, -1, 0, 0, toeTop, 0.051), round(30, -1, 0, 0, toeTop, 0.052),
      { y: 0, w: 0.052, z: toeMid, f: 0.0125, e: 5 }, { y: 0.03, w: 0.05, z: toeMid, f: 0.0125, e: 5 },
      { y: 0.052, w: 0.042, z: toeMid + 0.001, f: 0.0115, e: 5 }, { y: 0.066, w: 0.028, z: toeMid + 0.003, f: 0.0095, e: 4 },
    ], { paint: sole, around: 18, rows: 2, start: { cap: 0.002 }, end: { cap: 0.008 }, at: ALONG_Z })
    .loft([
      { y: -0.018, w: 0.047, z: toeTop - 0.002, f: 0.022, b: 0.001, e: 2.4 }, { y: 0, w: 0.049, z: toeTop - 0.002, f: 0.024, b: 0.001, e: 2.4 }, { y: 0.03, w: 0.047, z: toeTop - 0.002, f: 0.022, b: 0.001, e: 2.4 },
      { y: 0.052, w: 0.039, z: toeTop - 0.002, f: 0.017, b: 0.001, e: 2.4 }, { y: 0.064, w: 0.027, z: toeTop - 0.002, f: 0.011, b: 0.001, e: 2.4 },
    ], { paint: shoe, around: 18, rows: 2, start: { cap: 0.01 }, end: { cap: 0.008 }, at: ALONG_Z })
    // A green flash on the outside of the toe.
    .ball(0.047, 0.012, 0.012, 0.003, 0.006, 0.012, TONE.green, { around: 10, rows: 6 }), kit.leather)

  return { ribs }
}
