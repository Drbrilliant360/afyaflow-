/**
 * Movement clips. Each one is a loop of keyframes: joint rotations in degrees, a pelvis offset in
 * metres, and optional hand or foot targets that keep a limb planted (solved in pose.ts).
 *
 * Conventions for a left limb (the right side is the mirror image):
 *   arm   x < 0 lifts it forward, z > 0 lifts it out to the side
 *   fore  x < 0 bends the elbow        shin  x > 0 bends the knee
 *   leg   x < 0 lifts the thigh forward, z > 0 moves it out to the side
 *   foot  x > 0 points the toes down
 *   pelvis, spine, chest, neck, head: x > 0 bows forward, z < 0 leans to the figure's left, y > 0 turns left
 */
import type { ClipId } from './catalog'
import { DIM, type Joint } from './rig'

export type V3 = [number, number, number]
export type Limb = 'footL' | 'footR' | 'handL' | 'handR'
export type Ease = 'inOut' | 'linear' | 'in' | 'out'
export interface Target {
  /** Where the ankle or wrist goes. */
  p: V3
  /** Read `p` in world space (default) or relative to a joint that moves. */
  space?: 'world' | 'pelvis'
  /** Direction the knee or elbow points. */
  pole?: V3
  /** Feet only: toes-down angle and turn-out, in degrees. */
  pitch?: number
  yaw?: number
}
export type Pose = Partial<Record<Joint, V3>> & { pos?: V3; breath?: number; ik?: Partial<Record<Limb, Target>> }
export interface Key { t: number; pose: Pose; ease?: Ease }
export type PropKind = 'chair' | 'wall' | 'mat' | 'dumbbells'
export interface Clip {
  id: ClipId
  /** Seconds for one loop at normal tempo. */
  duration: number
  /** Every key starts from this pose and changes only what it names. */
  base: Pose
  /** The first key is at t = 0. The loop closes back onto it. */
  keys: Key[]
  props?: { kind: PropKind; z?: number }[]
  /** Default camera angle in degrees round the figure: 0 is face on, 90 is the figure's left side. */
  azimuth: number
  /** What the camera must keep in view: centre height, height and width in metres, and centre z. */
  frame: { y: number; h: number; w: number; z?: number }
  /** Radius of the round platform in metres. 0 hides it (the mat is the floor). */
  floor?: number
  /** The moment shown when the clip is not playing. */
  poster: number
}

// ---- helpers ---------------------------------------------------------------
const rad = (d: number) => (d * Math.PI) / 180
const sin = (d: number) => Math.sin(rad(d)), cos = (d: number) => Math.cos(rad(d))
const SIDE: Record<string, string> = { L: 'R', R: 'L' }
const flip = (k: string) => k.replace(/[LR]$/, (s) => SIDE[s])
const mirrorTarget = (t: Target): Target => ({ ...t, p: [-t.p[0], t.p[1], t.p[2]], pole: t.pole && [-t.pole[0], t.pole[1], t.pole[2]], yaw: t.yaw === undefined ? undefined : -t.yaw })

/** The same pose with left and right exchanged. */
export function mirror(pose: Pose): Pose {
  const out: Pose = {}
  for (const [k, v] of Object.entries(pose)) {
    if (k === 'pos') out.pos = [-(v as V3)[0], (v as V3)[1], (v as V3)[2]]
    else if (k === 'breath') out.breath = v as number
    else if (k === 'ik') out.ik = Object.fromEntries(Object.entries(v as NonNullable<Pose['ik']>).map(([limb, t]) => [flip(limb), mirrorTarget(t)]))
    else out[flip(k) as Joint] = [(v as V3)[0], -(v as V3)[1], -(v as V3)[2]]
  }
  return out
}
/** Both sides at once, written for the left. */
const both = (name: 'sh' | 'arm' | 'fore' | 'hand' | 'leg' | 'shin' | 'foot', v: V3): Pose => ({ [`${name}L`]: v, [`${name}R`]: [v[0], -v[1], -v[2]] })
const feet = (x: number, z = 0, yaw = 0, pole?: V3): Pose['ik'] => ({ footL: { p: [x, DIM.ankle, z], yaw, pole }, footR: mirrorTarget({ p: [x, DIM.ankle, z], yaw, pole }) })
/** One side, then the mirror image, as one loop of twice the length. */
const alternate = (half: Key[], length: number): Key[] => [...half, ...half.map((k) => ({ ...k, t: k.t + length, pose: mirror(k.pose) }))]
/** `n` evenly spaced keys of a continuous motion, from `from` up to (not including) `to`. */
const sample = (from: number, to: number, n: number, fn: (u: number) => Pose): Key[] =>
  Array.from({ length: n }, (_, i) => ({ t: from + ((to - from) * i) / n, pose: fn(i / n), ease: 'linear' as const }))
const smooth = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * u)

const REST: Pose = { ...both('arm', [0, 0, 7]), ...both('fore', [-8, 0, 0]) }
// Each frame leaves room below the feet for the near edge of the round platform.
const STANDING = { y: 0.82, h: 2.2, w: 1.95 }
const TALL = { y: 0.92, h: 2.4, w: 1.95 }

// Seated on a chair whose seat is 0.46 m high: thighs slope slightly so the feet rest flat.
const SEAT = 0.46, SIT_Y = SEAT + 0.07 + DIM.hipDrop - DIM.pelvisY, SIT_HIP = 84.5
const SEATED: Pose = {
  pos: [0, SIT_Y, 0],
  ...both('leg', [-SIT_HIP, 0, 4]), ...both('shin', [SIT_HIP, 0, 0]),
  ik: { handL: { p: [0.115, 0.6, 0.27], pole: [1, -0.2, -1] }, handR: { p: [-0.115, 0.6, 0.27], pole: [-1, -0.2, -1] } },
  ...both('hand', [-12, 0, 0]),
}
const SEATED_FRAME = { y: 0.6, h: 1.72, w: 2.1, z: 0.15 }, SEATED_FLOOR = 0.98

// Lying on the back with the head toward -z.
const LIE_Y = 0.118 - DIM.pelvisY, TORSO = DIM.spine + DIM.chest + DIM.shoulderY
const LYING_FRAME = { y: 0.3, h: 0.95, w: 2.05, z: 0.05 }, BRIDGE_FRAME = { y: 0.3, h: 0.95, w: 1.8, z: -0.12 }

// ---- clips -----------------------------------------------------------------
// Up toward the ears, back, down, and forward again. The arms hang from the shoulders and do not swing.
const shoulderRoll: Clip = {
  id: 'shoulder-roll', duration: 4.5, azimuth: 34, frame: STANDING, poster: 1.1,
  base: { ...REST, ik: feet(0.11) },
  keys: sample(0, 4.5, 28, (u) => {
    const up = 13 + 15 * sin(360 * u), back = -20 * cos(360 * u)
    return { ...both('sh', [0, back, up]), ...both('arm', [0, 0, 7 - up]), ...both('fore', [-8 - up * 0.5, 0, 0]), breath: 0.5 + 0.5 * sin(360 * u), chest: [-2 * sin(360 * u), 0, 0], neck: [1.5 * sin(360 * u), 0, 0] }
  }),
}

const reach: Pose = {
  pos: [-0.035, -0.004, 0], pelvis: [0, 0, -3], spine: [0, 0, -9], chest: [0, 0, -11], neck: [0, 0, -5],
  armR: [0, 0, -172], foreR: [-14, 0, 0], shR: [0, 0, -12], armL: [0, 0, 30], breath: 0.6,
}
const sideReach: Clip = {
  id: 'side-reach', duration: 11, azimuth: 0, frame: TALL, poster: 2.6,
  base: { ...REST, ik: feet(0.13) },
  keys: alternate([{ t: 0, pose: {} }, { t: 0.5, pose: {} }, { t: 2.6, pose: reach }, { t: 4.4, pose: { ...reach, breath: 0.2 } }], 5.5),
}

const hipPose = (a: number): Pose => ({
  pos: [0.065 * cos(a), -0.012, 0.055 * sin(a)],
  pelvis: [-3 * sin(a), 0, 4 * cos(a)], spine: [-5 * sin(a), 0, 5 * cos(a)], chest: [-1 * sin(a), 0, 1 * cos(a)],
})
const hipCircles: Clip = {
  id: 'hip-circles', duration: 12, azimuth: 28, frame: STANDING, poster: 0,
  base: {
    ik: {
      ...feet(0.15, 0, 6),
      handL: { p: [0.178, 0.075, 0.03], space: 'pelvis', pole: [1, 0.1, -0.7] }, handR: { p: [-0.178, 0.075, 0.03], space: 'pelvis', pole: [-1, 0.1, -0.7] },
    },
    ...both('hand', [0, 0, -35]),
  },
  // Two circles one way, easing in and out, then two the other way.
  keys: [...sample(0, 6, 40, (u) => hipPose(720 * smooth(u))), ...sample(6, 12, 40, (u) => hipPose(-720 * smooth(u)))],
}

const armsUp: Pose = { ...both('arm', [0, 0, 152]), ...both('fore', [-18, 0, 0]), ...both('sh', [0, 0, 8]), breath: 1, spine: [-2, 0, 0], chest: [-3, 0, 0], head: [-5, 0, 0] }
const breathe: Clip = {
  id: 'breathe', duration: 10, azimuth: 28, frame: TALL, poster: 4,
  base: { ...REST, ik: feet(0.11), breath: 0 },
  keys: [{ t: 0, pose: {} }, { t: 4, pose: armsUp }, { t: 4.8, pose: armsUp }, { t: 9.4, pose: {} }],
}

const kneeOut: Pose = { legL: [-SIT_HIP - 3, 0, 4], shinL: [6, 0, 0], footL: [-12, 0, 0] }
const kneeExtension: Clip = {
  id: 'knee-extension', duration: 12, azimuth: 62, frame: SEATED_FRAME, floor: SEATED_FLOOR, poster: 2.5, props: [{ kind: 'chair' }],
  base: SEATED,
  keys: alternate([{ t: 0, pose: {} }, { t: 1.6, pose: kneeOut }, { t: 3.6, pose: kneeOut }, { t: 5.6, pose: {} }], 6),
}

// The foot turns about the ball of the foot, so the ankle rises and moves forward as the heel lifts.
const BALL = 0.135
const onToes = (pitch: number, x: number, z: number): Target => ({ p: [x, DIM.ankle * cos(pitch) + BALL * sin(pitch), z + BALL + DIM.ankle * sin(pitch) - BALL * cos(pitch)], pitch })
const rise = (pitch: number): Pose => {
  const l = onToes(pitch, 0.1, 0), up = l.p[1] - DIM.ankle
  return {
    pos: [0, up, l.p[2]],
    ik: { footL: l, footR: mirrorTarget(l), handL: { p: [0.15, 0.965, 0.25], pole: [1, -0.6, -1] }, handR: { p: [-0.15, 0.965, 0.25], pole: [-1, -0.6, -1] } },
  }
}
const heelRaise: Clip = {
  id: 'heel-raise', duration: 7.6, azimuth: 76, frame: { ...STANDING, z: 0.28 }, floor: 0.95, poster: 2, props: [{ kind: 'chair', z: 0.47 }],
  base: { ...rise(0), spine: [3, 0, 0], ...both('hand', [-55, 0, 0]) },
  keys: [{ t: 0, pose: {} }, { t: 0.6, pose: {} }, { t: 2, pose: rise(38) }, { t: 3.2, pose: rise(38) }, { t: 6.6, pose: {} }],
}

const stride = (u: number) => {
  const hip = 21 * sin(360 * u) + 3
  const knee = 7 + 50 * Math.max(0, cos(360 * (u - 0.95))) ** 2
  // How far the ankle hangs below the hip with this hip and knee angle.
  return { hip, knee, drop: DIM.thigh * cos(hip) + DIM.shin * cos(hip - knee) }
}
const walk: Clip = {
  id: 'walk', duration: 2.2, azimuth: 62, frame: STANDING, poster: 0.55,
  base: {},
  keys: sample(0, 2.2, 32, (u) => {
    const l = stride(u), r = stride(u + 0.5), swing = sin(360 * u)
    return {
      // The lower foot carries the body, so it stays on the floor.
      pos: [0, Math.max(l.drop, r.drop) - DIM.thigh - DIM.shin, 0], pelvis: [2, -4 * swing, 0], spine: [1, 2 * swing, 0], chest: [0, 6 * swing, 0],
      legL: [-l.hip, 0, 0], shinL: [l.knee, 0, 0], footL: [(l.hip - l.knee) * 0.85, 0, 0],
      legR: [-r.hip, 0, 0], shinR: [r.knee, 0, 0], footR: [(r.hip - r.knee) * 0.85, 0, 0],
      armL: [17 * swing - 2, 0, 7], foreL: [-16 + 10 * swing, 0, 0], armR: [-17 * swing - 2, 0, -7], foreR: [-16 - 10 * swing, 0, 0],
    }
  }),
}

const FOOT_Z = 0.4
const sitFeet = feet(0.12, FOOT_Z, 5, [0, 0.4, 1])
const sitToStand: Clip = {
  id: 'sit-to-stand', duration: 9, azimuth: 62, frame: { y: 0.82, h: 2.16, w: 2.1, z: 0.2 }, floor: SEATED_FLOOR, poster: 3.6, props: [{ kind: 'chair' }],
  base: { pos: [0, SIT_Y, 0], ik: sitFeet, ...both('arm', [3, 0, -8]), ...both('fore', [-70, 0, 0]) },
  keys: [
    { t: 0, pose: {} }, { t: 0.8, pose: {} },
    { t: 1.9, pose: { pelvis: [24, 0, 0], spine: [10, 0, 0], neck: [-14, 0, 0], ...both('arm', [-58, 0, 6]), ...both('fore', [-30, 0, 0]) }, ease: 'in' },
    { t: 2.7, pose: { pos: [0, SIT_Y + 0.17, 0.2], pelvis: [30, 0, 0], spine: [10, 0, 0], neck: [-18, 0, 0], ...both('arm', [-66, 0, 6]), ...both('fore', [-24, 0, 0]) }, ease: 'linear' },
    { t: 3.7, pose: { pos: [0, 0, FOOT_Z - 0.02], ...REST }, ease: 'out' },
    { t: 5, pose: { pos: [0, 0, FOOT_Z - 0.02], ...REST } },
    { t: 6.2, pose: { pos: [0, SIT_Y + 0.2, 0.2], pelvis: [32, 0, 0], spine: [10, 0, 0], neck: [-18, 0, 0], ...both('arm', [-66, 0, 6]), ...both('fore', [-24, 0, 0]) }, ease: 'in' },
    { t: 7.4, pose: { pelvis: [22, 0, 0], spine: [8, 0, 0], neck: [-12, 0, 0], ...both('arm', [-50, 0, 6]), ...both('fore', [-36, 0, 0]) }, ease: 'out' },
    { t: 8.4, pose: {} },
  ],
}

// The body stays in one line and tips forward about the ankles.
const WALL = 0.56, WALL_FRAME = { y: 0.86, h: 2.2, w: 2.1, z: 0.15 }
const lean = (deg: number): Pose => {
  const r = DIM.pelvisY - DIM.ankle
  return { pos: [0, r * (cos(deg) - 1), r * sin(deg)], pelvis: [deg, 0, 0], neck: [-deg * 0.6, 0, 0] }
}
const onWall = (y: number): Pose['ik'] => ({ handL: { p: [0.2, y, WALL - 0.04], pole: [0.8, -1, -0.2] }, handR: { p: [-0.2, y, WALL - 0.04], pole: [-0.8, -1, -0.2] } })
const wallPushup: Clip = {
  id: 'wall-pushup', duration: 6.5, azimuth: 104, frame: WALL_FRAME, floor: 0.98, poster: 2.6, props: [{ kind: 'wall', z: WALL }],
  base: { ...lean(4), ik: { ...feet(0.11), ...onWall(1.3) }, ...both('hand', [-78, 0, 0]) },
  keys: [{ t: 0, pose: {} }, { t: 0.5, pose: {} }, { t: 2.8, pose: lean(15.5) }, { t: 3.4, pose: lean(15.5) }, { t: 5.6, pose: {} }],
}

const lifted: Pose = { legL: [-SIT_HIP - 5, 0, 4], shinL: [48, 0, 0] }
const circle = (u: number): Pose => ({ ...lifted, footL: [8 + 20 * sin(360 * u), 17 * cos(360 * u), 0] })
const ankleCircles: Clip = {
  id: 'ankle-circles', duration: 12, azimuth: 50, frame: SEATED_FRAME, floor: SEATED_FLOOR, poster: 2, props: [{ kind: 'chair' }],
  base: SEATED,
  keys: alternate([{ t: 0, pose: {} }, { t: 1.1, pose: circle(0) }, ...sample(1.1, 4.9, 24, (u) => circle(u * 2)).slice(1), { t: 4.9, pose: circle(0), ease: 'linear' }], 6),
}

const squatFeet = feet(0.17, 0, 12, [0.3, 0, 1])
const sitBack: Pose = { pos: [0, -0.25, -0.15], pelvis: [27, 0, 0], spine: [7, 0, 0], neck: [-22, 0, 0], breath: 0.7 }
const squat: Clip = {
  id: 'squat', duration: 6.5, azimuth: 50, frame: STANDING, poster: 2.8, props: [],
  base: { ...REST, ik: squatFeet },
  keys: [
    { t: 0, pose: {} }, { t: 0.5, pose: {} },
    { t: 2.8, pose: { ...sitBack, ...both('arm', [-118, 0, 4]), ...both('fore', [-10, 0, 0]) } },
    { t: 3.4, pose: { ...sitBack, ...both('arm', [-118, 0, 4]), ...both('fore', [-10, 0, 0]) } },
    { t: 5.6, pose: {} },
  ],
}
const carry: Pose = { ...both('arm', [0, 0, 11]), ...both('fore', [-6, 0, 0]) }
const squatDumbbell: Clip = {
  id: 'squat-dumbbell', duration: 6.5, azimuth: 50, frame: STANDING, poster: 2.8, props: [{ kind: 'dumbbells' }],
  base: { ...carry, ik: squatFeet },
  keys: [
    { t: 0, pose: {} }, { t: 0.5, pose: {} },
    { t: 2.8, pose: { ...sitBack, ...both('arm', [-34, 0, 15]) } }, { t: 3.4, pose: { ...sitBack, ...both('arm', [-34, 0, 15]) } },
    { t: 5.6, pose: {} },
  ],
}

// The shoulders stay on the mat while the hips lift: the trunk turns about the shoulder line.
const lifting = (deg: number): Pose => ({
  pos: [0, LIE_Y + TORSO * sin(deg), -TORSO * (1 - cos(deg))], pelvis: [-90 - deg, 0, 0], neck: [deg * 0.9, 0, 0],
  ...both('arm', [9 + deg, 0, 16]),
})
// With the feet this far from the hips, a 24 degree lift puts shoulders, hips and knees in one straight line.
const bridge: Clip = {
  id: 'bridge', duration: 8, azimuth: 82, frame: BRIDGE_FRAME, floor: 0, poster: 3.2, props: [{ kind: 'mat' }],
  base: { ...lifting(0), ...both('fore', [-4, 0, 0]), ik: feet(0.11, 0.44, 0, [0, 1, 0.15]) },
  keys: [{ t: 0, pose: {} }, { t: 0.6, pose: {} }, { t: 2.6, pose: lifting(24) }, { t: 4.8, pose: lifting(24) }, { t: 7.4, pose: {} }],
}

const stepBack: Pose = {
  pos: [0, -0.052, 0.04], pelvis: [7, 0, 0], spine: [3, 0, 0], neck: [-6, 0, 0],
  ik: { footL: { p: [0.1, DIM.ankle, 0.12] }, footR: { p: [-0.1, DIM.ankle, -0.275] }, ...onWall(1.28) },
}
const calfStretch: Clip = {
  id: 'calf-stretch', duration: 12, azimuth: 104, frame: WALL_FRAME, floor: 0.98, poster: 3, props: [{ kind: 'wall', z: WALL }],
  base: { pos: [0, 0, 0.03], pelvis: [2, 0, 0], ik: { ...feet(0.1, 0.02), ...onWall(1.28) }, ...both('hand', [-78, 0, 0]) },
  keys: alternate([
    { t: 0, pose: {} }, { t: 0.4, pose: {} },
    { t: 1.2, pose: { pos: [0.015, -0.02, 0.04], pelvis: [4, 0, 0], ik: { footL: { p: [0.1, DIM.ankle, 0.07] }, footR: { p: [-0.1, DIM.ankle + 0.05, -0.12], pitch: 14 }, ...onWall(1.28) } }, ease: 'in' },
    { t: 2.2, pose: stepBack, ease: 'out' }, { t: 4.6, pose: stepBack },
    { t: 5.3, pose: { pos: [0.015, -0.02, 0.04], pelvis: [4, 0, 0], ik: { footL: { p: [0.1, DIM.ankle, 0.07] }, footR: { p: [-0.1, DIM.ankle + 0.05, -0.12], pitch: 14 }, ...onWall(1.28) } }, ease: 'in' },
    { t: 5.9, pose: {}, ease: 'out' },
  ], 6),
}

const tilt: Pose = { neck: [0, 0, -15], head: [0, 0, -17], shR: [0, 0, 4] }
const neckStretch: Clip = {
  id: 'neck-stretch', duration: 12, azimuth: 0, frame: SEATED_FRAME, floor: SEATED_FLOOR, poster: 2.4, props: [{ kind: 'chair' }],
  base: SEATED,
  keys: alternate([{ t: 0, pose: {} }, { t: 0.4, pose: {} }, { t: 2.2, pose: tilt }, { t: 4.6, pose: tilt }, { t: 5.8, pose: {} }], 6),
}

const overhead: Pose = { ...both('arm', [-172, 0, 6]), ...both('fore', [-8, 0, 0]), ...both('sh', [0, 0, 10]), chest: [-3, 0, 0], head: [-6, 0, 0], breath: 1 }
const overheadReach: Clip = {
  id: 'overhead-reach', duration: 9, azimuth: 40, frame: TALL, poster: 3.4, props: [],
  base: { ...REST, ik: feet(0.11), breath: 0 },
  keys: [{ t: 0, pose: {} }, { t: 0.4, pose: {} }, { t: 3.4, pose: overhead }, { t: 5.4, pose: overhead }, { t: 8.6, pose: {} }],
}

const floorHands: NonNullable<Pose['ik']> = { handL: { p: [0.28, -0.06, -0.075], space: 'pelvis', pole: [1, 0.4, 0] }, handR: { p: [-0.28, -0.06, -0.075], space: 'pelvis', pole: [-1, 0.4, 0] } }
const hug: Pose = {
  legL: [-134, 0, 3], shinL: [138, 0, 0], footL: [10, 0, 0], pelvis: [-93, 0, 0], neck: [3, 0, 0],
  ik: { handL: { p: [0.16, 0.25, 0.35], space: 'pelvis', pole: [1, 0.3, 0.3] }, handR: { p: [0.04, 0.25, 0.35], space: 'pelvis', pole: [-1, 0.3, 0.3] } },
}
const kneeToChest: Clip = {
  id: 'knee-to-chest', duration: 13, azimuth: 70, frame: LYING_FRAME, floor: 0, poster: 3, props: [{ kind: 'mat' }],
  base: { pos: [0, LIE_Y, 0], pelvis: [-90, 0, 0], ...both('leg', [4, 0, 3]), ...both('foot', [14, 0, 0]), ik: floorHands },
  keys: alternate([{ t: 0, pose: {} }, { t: 0.4, pose: {} }, { t: 2.6, pose: hug }, { t: 5, pose: hug }, { t: 6.3, pose: {} }], 6.5),
}

const stand: Clip = {
  id: 'stand', duration: 7, azimuth: 28, frame: STANDING, poster: 0, props: [],
  base: { ...REST, ik: feet(0.11), breath: 0 },
  keys: [{ t: 0, pose: {} }, { t: 3, pose: { breath: 1, chest: [-2, 0, 0], ...both('sh', [0, 0, 3]) } }, { t: 3.5, pose: { breath: 1, chest: [-2, 0, 0], ...both('sh', [0, 0, 3]) } }, { t: 6.8, pose: {} }],
}

export const CLIPS: Record<ClipId, Clip> = {
  'shoulder-roll': shoulderRoll, 'side-reach': sideReach, 'hip-circles': hipCircles, breathe, 'knee-extension': kneeExtension, 'heel-raise': heelRaise, walk,
  'sit-to-stand': sitToStand, 'wall-pushup': wallPushup, 'ankle-circles': ankleCircles, squat, 'squat-dumbbell': squatDumbbell, bridge,
  'calf-stretch': calfStretch, 'neck-stretch': neckStretch, 'overhead-reach': overheadReach, 'knee-to-chest': kneeToChest, stand,
}
